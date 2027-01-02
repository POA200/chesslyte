import "server-only";
import type { VoiceErrorCode } from "@/modules/voice-coach/types";
import { resolveVoiceId } from "@/modules/voice-coach/types";
import {
  textToSpeechText,
  truncateForSpeech,
} from "@/modules/voice-coach/notation";
import {
  buildVoiceCacheKey,
  findCachedVoiceClip,
  pruneVoiceAudioCache,
  storeVoiceClip,
} from "./cache";
import { getVoiceConfig } from "./config";
import { checkVoiceRateLimit, recordVoiceUsageEvent } from "./rate-limit";
import { getVoiceSettingsForUser } from "./settings";
import { createTtsProvider, TtsProviderError } from "./tts-provider";

export interface SynthesizeVoiceInput {
  userId: string;
  text: string;
  voiceId?: string | null;
}

export interface SynthesizeVoiceData {
  audio: Uint8Array;
  mimeType: string;
  voice: string;
  cached: boolean;
  provider: string;
  format: string;
}

export type SynthesizeVoiceOutcome =
  | { ok: true; data: SynthesizeVoiceData }
  | {
      ok: false;
      error: string;
      code: VoiceErrorCode;
      status: number;
      retryAfterSeconds?: number;
    };

function statusForVoiceError(code: VoiceErrorCode): number {
  switch (code) {
    case "not_configured":
      return 503;
    case "rate_limited":
      return 429;
    case "invalid_request":
      return 400;
    case "quota_exceeded":
      return 402;
    case "provider_forbidden":
      return 403;
    case "timeout":
      return 504;
    case "invalid_response":
    case "upstream":
    default:
      return 502;
  }
}

/**
 * Synthesises narration through the dedicated AI speech provider with a
 * database-backed audio cache and per-user rate/cost limits. The returned
 * audio bytes are the provider's format (MP3 by default).
 */
export async function synthesizeVoice(
  input: SynthesizeVoiceInput,
): Promise<SynthesizeVoiceOutcome> {
  const result = getVoiceConfig();
  const config = result.config;
  if (!config) {
    return {
      ok: false,
      code: "not_configured",
      status: 503,
      error: result.globallyEnabled
        ? "AI voice narration is not configured on this server."
        : "AI voice narration is disabled on this server.",
    };
  }

  let settingsVoice = "";
  try {
    const settings = await getVoiceSettingsForUser(input.userId);
    settingsVoice = settings.voiceId;
  } catch (error) {
    console.error("Failed to load voice settings:", error);
  }

  const voice =
    resolveVoiceId(
      { voices: result.voices, defaultVoiceId: result.defaultVoice },
      input.voiceId || settingsVoice,
    ) ?? config.defaultVoice;

  const spoken = truncateForSpeech(
    textToSpeechText(input.text.replace(/\s+/g, " ").trim()),
    config.maxChars,
  );
  if (!spoken) {
    return {
      ok: false,
      code: "invalid_request",
      status: 400,
      error: "Narration text is empty.",
    };
  }

  const cacheKey = buildVoiceCacheKey({
    model: config.model,
    voice,
    format: config.format,
    instructions: config.instructions,
    text: spoken,
  });

  const cached = await findCachedVoiceClip(cacheKey);
  if (cached) {
    return {
      ok: true,
      data: {
        audio: cached.audio,
        mimeType: cached.mimeType,
        voice: cached.voice,
        cached: true,
        provider: config.provider,
        format: cached.format,
      },
    };
  }

  const rate = await checkVoiceRateLimit(input.userId);
  if (!rate.allowed) {
    return {
      ok: false,
      code: "rate_limited",
      status: 429,
      error:
        rate.reason === "characters"
          ? "Daily voice narration character limit reached. Try again tomorrow."
          : "Voice narration rate limit reached. Try again shortly.",
      retryAfterSeconds: rate.retryAfterSeconds,
    };
  }

  const provider = createTtsProvider(config);
  try {
    const response = await provider.synthesize({ text: spoken, voice });
    await storeVoiceClip({
      cacheKey,
      provider: config.provider,
      model: config.model,
      voice,
      format: response.format,
      mimeType: response.mimeType,
      characterCount: spoken.length,
      audio: response.audio,
    });
    void pruneVoiceAudioCache(result.cacheMaxClips);
    await recordVoiceUsageEvent({
      userId: input.userId,
      characterCount: spoken.length,
      success: true,
    });
    return {
      ok: true,
      data: {
        audio: response.audio,
        mimeType: response.mimeType,
        voice,
        cached: false,
        provider: config.provider,
        format: response.format,
      },
    };
  } catch (error) {
    const code: VoiceErrorCode =
      error instanceof TtsProviderError ? error.code : "unknown";
    const message =
      error instanceof TtsProviderError
        ? error.message
        : "The voice provider is currently unavailable.";
    await recordVoiceUsageEvent({
      userId: input.userId,
      characterCount: spoken.length,
      success: false,
      errorCode: code,
    });
    return {
      ok: false,
      code,
      status: statusForVoiceError(code),
      error: message,
    };
  }
}
