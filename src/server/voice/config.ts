import "server-only";
import { DEFAULT_OPENCODE_BASE_URL } from "@/server/ai/config";
import type {
  VoiceOption,
  VoiceProviderConfig,
} from "@/modules/voice-coach/types";

export const DEFAULT_VOICE_TTS_MODEL = "grok-voice-tts-1.0";
export const DEFAULT_VOICE_TTS_VOICE = "eve";
export const DEFAULT_VOICE_TTS_FORMAT = "mp3";
export const DEFAULT_VOICE_MAX_CHARS = 900;
export const DEFAULT_VOICE_RATE_LIMIT_PER_MINUTE = 60;
export const DEFAULT_VOICE_RATE_LIMIT_PER_DAY = 600;
export const DEFAULT_VOICE_DAILY_CHAR_LIMIT = 60_000;
export const DEFAULT_VOICE_CACHE_MAX_CLIPS = 1_000;

export const VOICE_COACH_DELIVERY_INSTRUCTIONS =
  "You are the Chesslyte voice coach, a calm and encouraging chess instructor. " +
  "Speak naturally with clear articulation and measured pacing. Use correct chess terminology, " +
  "explain ideas concisely, and never read raw chess notation symbol by symbol.";

export type VoiceAudioFormat = "mp3" | "wav" | "opus" | "aac" | "flac";

const AUDIO_FORMATS: readonly VoiceAudioFormat[] = [
  "mp3",
  "wav",
  "opus",
  "aac",
  "flac",
];

export const VOICE_FORMAT_MIME_TYPES: Record<VoiceAudioFormat, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  opus: "audio/ogg",
  aac: "audio/aac",
  flac: "audio/flac",
};

export interface VoiceTtsConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  format: VoiceAudioFormat;
  defaultVoice: string;
  instructions: string;
  timeoutMs: number;
  maxChars: number;
  provider: "opencode" | "openai-compatible";
}

export interface VoiceConfigResult {
  globallyEnabled: boolean;
  configured: boolean;
  provider: "opencode" | "openai-compatible";
  providerLabel: string;
  model: string;
  defaultVoice: string;
  voices: VoiceOption[];
  fallbackToBrowser: boolean;
  maxChars: number;
  rateLimitPerMinute: number;
  rateLimitPerDay: number;
  dailyCharacterLimit: number;
  cacheMaxClips: number;
  config: VoiceTtsConfig | null;
}

const GROK_VOICES: VoiceOption[] = [
  { id: "eve", label: "Eve", description: "Warm, clear and encouraging — the default coach voice." },
  { id: "ara", label: "Ara", description: "Bright and energetic, good for brisk lessons." },
  { id: "rex", label: "Rex", description: "Confident and direct, clear on tactics." },
  { id: "sal", label: "Sal", description: "Calm and even, easy to follow for long studies." },
  { id: "leo", label: "Leo", description: "Deep and authoritative, a classic instructor tone." },
  { id: "una", label: "Una", description: "Expressive and patient, good for beginner guidance." },
];

const KOKORO_VOICES: VoiceOption[] = [
  { id: "af_heart", label: "Heart", description: "Warm, friendly female voice." },
  { id: "af_bella", label: "Bella", description: "Clear and expressive female voice." },
  { id: "af_nicole", label: "Nicole", description: "Soft, measured female voice." },
  { id: "am_michael", label: "Michael", description: "Calm, steady male voice." },
  { id: "am_adam", label: "Adam", description: "Neutral, clear male voice." },
  { id: "bm_george", label: "George", description: "British male coach voice." },
];

const GEMINI_VOICES: VoiceOption[] = [
  { id: "Kore", label: "Kore", description: "Firm and clear, a steady coaching voice." },
  { id: "Puck", label: "Puck", description: "Bright and energetic." },
  { id: "Charon", label: "Charon", description: "Informative and measured." },
  { id: "Fenrir", label: "Fenrir", description: "Deep and confident." },
  { id: "Aoede", label: "Aoede", description: "Warm and expressive." },
];

const MODEL_VOICES: Record<string, VoiceOption[]> = {
  "grok-voice-tts-1.0": GROK_VOICES,
  "kokoro-82m": KOKORO_VOICES,
  "gemini-3.8-flash-tts": GEMINI_VOICES,
  "gemini-3.8-flash-lite-tts": GEMINI_VOICES,
  "voxtral-tts-3": [
    {
      id: "en_paul_neutral",
      label: "Paul",
      description: "Neutral male voice documented by the provider.",
    },
  ],
  "sonic-3": [
    {
      id: "Helpful Woman",
      label: "Helpful Woman",
      description: "Clear, friendly narrator voice documented by the provider.",
    },
  ],
};

function boundedInt(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function normalizeBaseUrl(value: string | undefined): string {
  const raw = (value || DEFAULT_OPENCODE_BASE_URL).trim();
  if (!raw) return DEFAULT_OPENCODE_BASE_URL;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return DEFAULT_OPENCODE_BASE_URL;
    }
    return raw.replace(/\/+$/, "");
  } catch {
    return DEFAULT_OPENCODE_BASE_URL;
  }
}

function normalizeFormat(value: string | undefined): VoiceAudioFormat {
  const format = (value ?? "").trim().toLowerCase();
  return (AUDIO_FORMATS as readonly string[]).includes(format)
    ? (format as VoiceAudioFormat)
    : DEFAULT_VOICE_TTS_FORMAT;
}

function sanitizeVoiceOptions(
  entries: Array<{ id: string; label?: string; description?: string }>,
): VoiceOption[] {
  const seen = new Set<string>();
  const result: VoiceOption[] = [];
  for (const entry of entries) {
    const id = entry.id.trim().slice(0, 80);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push({
      id,
      label: (entry.label?.trim() || id).slice(0, 60),
      description: (
        entry.description?.trim() ||
        "Provider voice for Chesslyte narration."
      ).slice(0, 160),
    });
  }
  return result;
}

function parseVoiceEnv(value: string | undefined): VoiceOption[] {
  const raw = (value ?? "").trim();
  if (!raw) return [];
  const attempts: Array<{ id: string; label?: string; description?: string }> = [];
  if (raw.startsWith("[")) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === "object") {
            const record = item as Record<string, unknown>;
            if (typeof record.id === "string") {
              attempts.push({
                id: record.id,
                label: typeof record.label === "string" ? record.label : undefined,
                description:
                  typeof record.description === "string"
                    ? record.description
                    : undefined,
              });
            }
          }
        }
      }
      if (attempts.length > 0) return sanitizeVoiceOptions(attempts);
    } catch {
      // Fall through to comma-separated parsing.
    }
  }
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [id, label, ...descriptionParts] = trimmed.split(":");
    attempts.push({
      id: id?.trim() ?? "",
      label: label?.trim() || undefined,
      description: descriptionParts.join(":").trim() || undefined,
    });
  }
  return sanitizeVoiceOptions(attempts);
}

function presetVoicesForModel(model: string): VoiceOption[] {
  const preset = MODEL_VOICES[model];
  if (!preset) return [];
  return preset.map((voice) => ({ ...voice }));
}

function buildVoiceOptions(
  model: string,
  requestedDefault: string | undefined,
): { voices: VoiceOption[]; defaultVoice: string } {
  const configuredEnv = parseVoiceEnv(process.env.VOICE_TTS_VOICES);
  const base =
    configuredEnv.length > 0
      ? configuredEnv
      : presetVoicesForModel(model);
  const requested = (requestedDefault ?? "").trim().slice(0, 80);
  const fallbackDefault =
    requested ||
    (model === DEFAULT_VOICE_TTS_MODEL ? DEFAULT_VOICE_TTS_VOICE : base[0]?.id ?? DEFAULT_VOICE_TTS_VOICE);
  let voices = base;
  if (voices.length === 0) {
    voices = [
      {
        id: fallbackDefault,
        label: "Default coach voice",
        description: "Configured voice for the dedicated speech provider.",
      },
    ];
  }
  const defaultVoice = voices.some((voice) => voice.id === fallbackDefault)
    ? fallbackDefault
    : voices[0].id;
  return { voices, defaultVoice };
}

function providerFromBaseUrl(
  baseUrl: string,
): "opencode" | "openai-compatible" {
  try {
    const host = new URL(baseUrl).hostname;
    return host === "opencode.ai" || host.endsWith(".opencode.ai")
      ? "opencode"
      : "openai-compatible";
  } catch {
    return "openai-compatible";
  }
}

/**
 * Reads server-only text-to-speech configuration. The dedicated AI voice
 * provider is preferred; browser speech synthesis remains available as a
 * graceful fallback when credentials or model access are unavailable.
 */
export function getVoiceConfig(): VoiceConfigResult {
  const globallyEnabled =
    (process.env.VOICE_TTS_ENABLED ?? "true").trim().toLowerCase() !== "false";
  const apiKey = (
    process.env.VOICE_TTS_API_KEY ||
    process.env.OPENCODE_API_KEY ||
    ""
  ).trim();
  const baseUrl = normalizeBaseUrl(
    process.env.VOICE_TTS_BASE_URL ||
      process.env.OPENCODE_BASE_URL ||
      DEFAULT_OPENCODE_BASE_URL,
  );
  const provider = providerFromBaseUrl(baseUrl);
  const providerLabel =
    (process.env.VOICE_TTS_PROVIDER_LABEL ?? "").trim() ||
    (provider === "opencode" ? "OpenCode Speech" : "AI speech");
  const model =
    (process.env.VOICE_TTS_MODEL ?? "").trim() || DEFAULT_VOICE_TTS_MODEL;
  const format = normalizeFormat(process.env.VOICE_TTS_FORMAT);
  const { voices, defaultVoice } = buildVoiceOptions(
    model,
    process.env.VOICE_TTS_VOICE,
  );
  const instructions =
    (process.env.VOICE_TTS_INSTRUCTIONS ?? "").trim() ||
    VOICE_COACH_DELIVERY_INSTRUCTIONS;
  const timeoutMs = boundedInt(
    process.env.VOICE_TTS_TIMEOUT_MS,
    20_000,
    3_000,
    60_000,
  );
  const maxChars = boundedInt(
    process.env.VOICE_MAX_CHARS,
    DEFAULT_VOICE_MAX_CHARS,
    200,
    2_000,
  );
  const fallbackToBrowser =
    (process.env.VOICE_BROWSER_FALLBACK ?? "true").trim().toLowerCase() !==
    "false";
  const configured = globallyEnabled && apiKey.length > 0;

  return {
    globallyEnabled,
    configured,
    provider,
    providerLabel,
    model,
    defaultVoice,
    voices,
    fallbackToBrowser,
    maxChars,
    rateLimitPerMinute: boundedInt(
      process.env.VOICE_RATE_LIMIT_PER_MINUTE,
      DEFAULT_VOICE_RATE_LIMIT_PER_MINUTE,
      1,
      10_000,
    ),
    rateLimitPerDay: boundedInt(
      process.env.VOICE_RATE_LIMIT_PER_DAY,
      DEFAULT_VOICE_RATE_LIMIT_PER_DAY,
      1,
      100_000,
    ),
    dailyCharacterLimit: boundedInt(
      process.env.VOICE_DAILY_CHAR_LIMIT,
      DEFAULT_VOICE_DAILY_CHAR_LIMIT,
      500,
      10_000_000,
    ),
    cacheMaxClips: boundedInt(
      process.env.VOICE_TTS_CACHE_MAX_CLIPS,
      DEFAULT_VOICE_CACHE_MAX_CLIPS,
      10,
      100_000,
    ),
    config: configured
      ? {
          apiKey,
          baseUrl,
          model,
          format,
          defaultVoice,
          instructions,
          timeoutMs,
          maxChars,
          provider,
        }
      : null,
  };
}

/** Client-safe slice of the voice configuration (never includes credentials). */
export function getPublicVoiceConfig(
  result: VoiceConfigResult = getVoiceConfig(),
): VoiceProviderConfig {
  return {
    configured: result.configured,
    globallyEnabled: result.globallyEnabled,
    provider: result.provider,
    providerLabel: result.providerLabel,
    model: result.configured ? result.model : result.model || null,
    defaultVoiceId: result.defaultVoice,
    voices: result.voices.map((voice) => ({ ...voice })),
    fallbackToBrowser: result.fallbackToBrowser,
    maxChars: result.maxChars,
  };
}
