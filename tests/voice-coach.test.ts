import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  userSettingsFindUnique: vi.fn(),
  userSettingsUpsert: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/db/client", () => ({
  prisma: {
    userSettings: {
      findUnique: mocks.userSettingsFindUnique,
      upsert: mocks.userSettingsUpsert,
    },
  },
}));

import {
  DEFAULT_VOICE_TTS_MODEL,
  DEFAULT_VOICE_TTS_VOICE,
  getPublicVoiceConfig,
  getVoiceConfig,
} from "@/server/voice/config";
import { speechEndpoint, createTtsProvider, TtsProviderError } from "@/server/voice/tts-provider";
import { buildVoiceCacheKey } from "@/server/voice/cache";
import {
  updateVoiceSettingsForUser,
  getVoiceSettingsForUser,
} from "@/server/voice/settings";
import {
  voiceSettingsUpdateSchema,
  voiceSpeechRequestSchema,
} from "@/server/validation/voice";

const VOICE_ENV_KEYS = [
  "VOICE_TTS_ENABLED",
  "VOICE_TTS_API_KEY",
  "OPENCODE_API_KEY",
  "VOICE_TTS_BASE_URL",
  "OPENCODE_BASE_URL",
  "VOICE_TTS_MODEL",
  "VOICE_TTS_VOICE",
  "VOICE_TTS_VOICES",
  "VOICE_TTS_FORMAT",
  "VOICE_TTS_INSTRUCTIONS",
  "VOICE_TTS_PROVIDER_LABEL",
  "VOICE_TTS_TIMEOUT_MS",
  "VOICE_TTS_CACHE_MAX_CLIPS",
  "VOICE_BROWSER_FALLBACK",
  "VOICE_MAX_CHARS",
  "VOICE_RATE_LIMIT_PER_MINUTE",
  "VOICE_RATE_LIMIT_PER_DAY",
  "VOICE_DAILY_CHAR_LIMIT",
];

const originalEnv: Record<string, string | undefined> = {};
for (const key of VOICE_ENV_KEYS) originalEnv[key] = process.env[key];

function resetEnv() {
  for (const key of VOICE_ENV_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
  for (const key of VOICE_ENV_KEYS) delete process.env[key];
}

afterEach(() => {
  resetEnv();
  for (const key of VOICE_ENV_KEYS) {
    if (originalEnv[key] !== undefined) process.env[key] = originalEnv[key];
  }
  vi.restoreAllMocks();
});

describe("voice configuration", () => {
  it("is unconfigured without a key but still exposes voices and fallback", () => {
    resetEnv();
    const config = getVoiceConfig();
    expect(config.configured).toBe(false);
    expect(config.config).toBeNull();
    expect(config.model).toBe(DEFAULT_VOICE_TTS_MODEL);
    expect(config.defaultVoice).toBe(DEFAULT_VOICE_TTS_VOICE);
    expect(config.voices.some((voice) => voice.id === "eve")).toBe(true);
    expect(config.fallbackToBrowser).toBe(true);
    const publicConfig = getPublicVoiceConfig(config);
    expect(publicConfig.configured).toBe(false);
    expect("apiKey" in publicConfig).toBe(false);
    expect(JSON.stringify(publicConfig)).not.toContain("apiKey");
  });

  it("uses OpenCode credentials and hides secrets from the public config", () => {
    resetEnv();
    process.env.OPENCODE_API_KEY = "oc_sk_test_voice";
    const config = getVoiceConfig();
    expect(config.configured).toBe(true);
    expect(config.provider).toBe("opencode");
    expect(config.providerLabel).toBe("OpenCode Speech");
    expect(config.config?.apiKey).toBe("oc_sk_test_voice");
    const publicConfig = getPublicVoiceConfig(config);
    expect(publicConfig.configured).toBe(true);
    expect(JSON.stringify(publicConfig)).not.toContain("oc_sk_test_voice");
  });

  it("honours the global disable switch and custom voice options", () => {
    resetEnv();
    process.env.OPENCODE_API_KEY = "oc_sk_test_voice";
    process.env.VOICE_TTS_ENABLED = "false";
    expect(getVoiceConfig().configured).toBe(false);
    expect(getVoiceConfig().globallyEnabled).toBe(false);

    delete process.env.VOICE_TTS_ENABLED;
    process.env.VOICE_TTS_MODEL = "kokoro-82m";
    process.env.VOICE_TTS_VOICE = "af_heart";
    process.env.VOICE_TTS_VOICES = "af_heart:Heart:Warm voice,am_michael:Michael:Calm voice";
    const custom = getVoiceConfig();
    expect(custom.model).toBe("kokoro-82m");
    expect(custom.defaultVoice).toBe("af_heart");
    expect(custom.voices).toHaveLength(2);
    expect(custom.voices[1]).toMatchObject({
      id: "am_michael",
      label: "Michael",
      description: "Calm voice",
    });
  });

  it("bounds tuning values and supports JSON voice lists", () => {
    resetEnv();
    process.env.OPENCODE_API_KEY = "oc_sk_test_voice";
    process.env.VOICE_TTS_VOICES = JSON.stringify([
      { id: "voice-a", label: "Voice A", description: "First" },
      { id: "voice-b" },
    ]);
    process.env.VOICE_TTS_VOICE = "voice-b";
    process.env.VOICE_MAX_CHARS = "999999";
    process.env.VOICE_TTS_TIMEOUT_MS = "1";
    process.env.VOICE_RATE_LIMIT_PER_MINUTE = "0";
    process.env.VOICE_BROWSER_FALLBACK = "false";
    const config = getVoiceConfig();
    expect(config.voices.map((voice) => voice.id)).toEqual(["voice-a", "voice-b"]);
    expect(config.defaultVoice).toBe("voice-b");
    expect(config.maxChars).toBe(2000);
    expect(config.rateLimitPerMinute).toBe(1);
    expect(config.fallbackToBrowser).toBe(false);
    expect(config.config?.timeoutMs).toBe(3000);
  });
});

describe("TTS provider", () => {
  it("builds provider-specific speech endpoints", () => {
    expect(speechEndpoint("https://opencode.ai/inference")).toBe(
      "https://opencode.ai/inference/openai/v1/audio/speech",
    );
    expect(speechEndpoint("https://opencode.ai/inference/openai/v1/")).toBe(
      "https://opencode.ai/inference/openai/v1/audio/speech",
    );
    expect(speechEndpoint("https://api.openai.com/v1")).toBe(
      "https://api.openai.com/v1/audio/speech",
    );
  });

  it("sends model, voice, text, format, and coach instructions", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { "content-type": "audio/mpeg" },
      }),
    );
    const provider = createTtsProvider(
      {
        apiKey: "oc_sk_test_voice",
        baseUrl: "https://opencode.ai/inference",
        model: "grok-voice-tts-1.0",
        format: "mp3",
        defaultVoice: "eve",
        instructions: "Speak like a calm chess coach.",
        timeoutMs: 5000,
        maxChars: 900,
        provider: "opencode",
      },
      fetchMock as unknown as typeof fetch,
    );
    const result = await provider.synthesize({
      text: "Knight to F3.",
      voice: "eve",
    });
    expect(Array.from(result.audio)).toEqual([1, 2, 3, 4]);
    expect(result.mimeType).toBe("audio/mpeg");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://opencode.ai/inference/openai/v1/audio/speech");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer oc_sk_test_voice",
    );
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      model: "grok-voice-tts-1.0",
      input: "Knight to F3.",
      voice: "eve",
      response_format: "mp3",
      instructions: "Speak like a calm chess coach.",
    });
  });

  it("maps provider failures to typed voice errors", async () => {
    const makeProvider = (status: number) =>
      createTtsProvider(
        {
          apiKey: "key",
          baseUrl: "https://opencode.ai/inference",
          model: "grok-voice-tts-1.0",
          format: "mp3",
          defaultVoice: "eve",
          instructions: "",
          timeoutMs: 5000,
          maxChars: 900,
          provider: "opencode",
        },
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({ error: { message: "Model access is disabled" } }),
            { status, headers: { "content-type": "application/json" } },
          ),
        ) as unknown as typeof fetch,
      );

    await expect(
      makeProvider(403).synthesize({ text: "Hello", voice: "eve" }),
    ).rejects.toMatchObject({ code: "provider_forbidden" });
    await expect(
      makeProvider(402).synthesize({ text: "Hello", voice: "eve" }),
    ).rejects.toMatchObject({ code: "quota_exceeded" });
    await expect(
      makeProvider(429).synthesize({ text: "Hello", voice: "eve" }),
    ).rejects.toBeInstanceOf(TtsProviderError);

    const emptyProvider = createTtsProvider(
      {
        apiKey: "key",
        baseUrl: "https://opencode.ai/inference",
        model: "grok-voice-tts-1.0",
        format: "mp3",
        defaultVoice: "eve",
        instructions: "",
        timeoutMs: 5000,
        maxChars: 900,
        provider: "opencode",
      },
      vi.fn().mockResolvedValue(new Response(new Uint8Array())) as unknown as typeof fetch,
    );
    await expect(
      emptyProvider.synthesize({ text: "Hello", voice: "eve" }),
    ).rejects.toMatchObject({ code: "invalid_response" });
  });
});

describe("voice cache key", () => {
  it("changes when voice, model, instructions, or text change", () => {
    const base = {
      model: "grok-voice-tts-1.0",
      voice: "eve",
      format: "mp3",
      instructions: "Coach tone",
      text: "Knight to F3.",
    };
    const key = buildVoiceCacheKey(base);
    expect(key).toHaveLength(64);
    expect(buildVoiceCacheKey({ ...base })).toBe(key);
    expect(buildVoiceCacheKey({ ...base, voice: "ara" })).not.toBe(key);
    expect(buildVoiceCacheKey({ ...base, model: "kokoro-82m" })).not.toBe(key);
    expect(buildVoiceCacheKey({ ...base, text: "Bishop to C4." })).not.toBe(key);
    expect(buildVoiceCacheKey({ ...base, instructions: "Other" })).not.toBe(key);
  });
});

describe("voice settings validation and persistence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("accepts supported partial settings and rejects unsupported speeds", () => {
    expect(
      voiceSettingsUpdateSchema.safeParse({ enabled: true }).success,
    ).toBe(true);
    expect(
      voiceSettingsUpdateSchema.safeParse({
        enabled: false,
        voiceId: "Helpful Woman",
        speed: 1.25,
      }).success,
    ).toBe(true);
    expect(
      voiceSettingsUpdateSchema.safeParse({ speed: 2 }).success,
    ).toBe(false);
    expect(voiceSettingsUpdateSchema.safeParse({}).success).toBe(false);
    expect(
      voiceSettingsUpdateSchema.safeParse({ voiceId: "bad;voice" }).success,
    ).toBe(false);
    expect(
      voiceSpeechRequestSchema.safeParse({ text: "  " }).success,
    ).toBe(false);
    expect(
      voiceSpeechRequestSchema.safeParse({ text: "Knight to F3." }).success,
    ).toBe(true);
  });

  it("returns defaults when the user has no settings row", async () => {
    mocks.userSettingsFindUnique.mockResolvedValue(null);
    await expect(getVoiceSettingsForUser("user-1")).resolves.toEqual({
      enabled: false,
      voiceId: "",
      speed: 1,
    });
  });

  it("normalizes stored settings and upserts updates", async () => {
    mocks.userSettingsFindUnique.mockResolvedValue({
      voiceEnabled: true,
      voiceId: "ara",
      voiceSpeed: 1.24,
    });
    await expect(getVoiceSettingsForUser("user-1")).resolves.toEqual({
      enabled: true,
      voiceId: "ara",
      speed: 1.25,
    });

    mocks.userSettingsFindUnique.mockResolvedValue({
      voiceEnabled: true,
      voiceId: "ara",
      voiceSpeed: 1,
    });
    mocks.userSettingsUpsert.mockResolvedValue({
      voiceEnabled: false,
      voiceId: "eve",
      voiceSpeed: 1.5,
    });
    await expect(
      updateVoiceSettingsForUser("user-1", {
        enabled: false,
        voiceId: "eve",
        speed: 1.5,
      }),
    ).resolves.toEqual({ enabled: false, voiceId: "eve", speed: 1.5 });
    expect(mocks.userSettingsUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1" },
        update: { voiceEnabled: false, voiceId: "eve", voiceSpeed: 1.5 },
      }),
    );
  });
});
