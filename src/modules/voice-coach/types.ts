/**
 * Shared types for the Chesslyte Voice Coach (Milestone 11).
 *
 * The Voice Coach is one shared narration system used by every learning
 * module. Components describe what is happening (context + text), and the
 * provider decides whether to narrate it through the dedicated AI speech
 * endpoint or the browser speech fallback.
 */

export type NarrationContext = "study" | "solving" | "practising" | "reviewing";

export const NARRATION_CONTEXT_LABELS: Record<NarrationContext, string> = {
  study: "Studying",
  solving: "Solving",
  practising: "Practising",
  reviewing: "Reviewing",
};

export const VOICE_SPEEDS = [0.75, 1, 1.25, 1.5] as const;

export type VoiceSpeed = (typeof VOICE_SPEEDS)[number];

export interface VoiceSpeedOption {
  value: VoiceSpeed;
  label: string;
}

export const VOICE_SPEED_OPTIONS: readonly VoiceSpeedOption[] = [
  { value: 0.75, label: "0.75×" },
  { value: 1, label: "1.0×" },
  { value: 1.25, label: "1.25×" },
  { value: 1.5, label: "1.5×" },
] as const;

export function normalizeVoiceSpeed(value: unknown): VoiceSpeed {
  const parsed =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim() !== ""
        ? Number(value)
        : Number.NaN;
  if (!Number.isFinite(parsed)) return 1;
  let closest: VoiceSpeed = VOICE_SPEEDS[0];
  let distance = Math.abs(parsed - closest);
  for (const speed of VOICE_SPEEDS) {
    const nextDistance = Math.abs(parsed - speed);
    if (nextDistance < distance) {
      closest = speed;
      distance = nextDistance;
    }
  }
  return closest;
}

export interface VoiceOption {
  id: string;
  label: string;
  description: string;
}

export interface VoiceSettings {
  enabled: boolean;
  voiceId: string;
  speed: VoiceSpeed;
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  enabled: false,
  voiceId: "",
  speed: 1,
};

/**
 * Client-safe provider description. Credentials and upstream request details
 * never leave the server.
 */
export interface VoiceProviderConfig {
  configured: boolean;
  globallyEnabled: boolean;
  provider: "opencode" | "openai-compatible";
  providerLabel: string;
  model: string | null;
  defaultVoiceId: string | null;
  voices: VoiceOption[];
  fallbackToBrowser: boolean;
  maxChars: number;
}

export interface VoiceUsageSummary {
  requestsToday: number;
  failedToday: number;
  charactersToday: number;
  requestsTotal: number;
  cachedClips: number;
}

export interface VoiceStatusData extends VoiceProviderConfig {
  settings: VoiceSettings;
  usage: VoiceUsageSummary;
}

export type VoiceErrorCode =
  | "not_configured"
  | "disabled"
  | "invalid_request"
  | "rate_limited"
  | "timeout"
  | "upstream"
  | "provider_forbidden"
  | "quota_exceeded"
  | "invalid_response"
  | "unknown";

export type VoiceSynthesisErrorResponse = {
  error: string;
  code: VoiceErrorCode;
};

export interface VoiceEngineStatus {
  phase: "idle" | "loading" | "playing" | "paused";
  engine: "ai" | "browser" | null;
  context: NarrationContext | null;
  error: string | null;
}

export const DEFAULT_VOICE_PROVIDER_CONFIG: VoiceProviderConfig = {
  configured: false,
  globallyEnabled: true,
  provider: "openai-compatible",
  providerLabel: "AI speech",
  model: null,
  defaultVoiceId: null,
  voices: [],
  fallbackToBrowser: true,
  maxChars: 800,
};

export function resolveVoiceId(
  config: Pick<VoiceProviderConfig, "voices" | "defaultVoiceId">,
  requested: string | null | undefined,
): string | null {
  if (requested && config.voices.some((voice) => voice.id === requested)) {
    return requested;
  }
  if (
    config.defaultVoiceId &&
    config.voices.some((voice) => voice.id === config.defaultVoiceId)
  ) {
    return config.defaultVoiceId;
  }
  return config.voices[0]?.id ?? config.defaultVoiceId ?? null;
}
