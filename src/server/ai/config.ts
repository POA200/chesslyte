import "server-only";

export const DEFAULT_OPENCODE_BASE_URL = "https://opencode.ai/inference";
export const DEFAULT_OPENCODE_MODEL = "gpt-5.4-mini";
export const AI_MAX_OUTPUT_TOKENS = 1_000;
export const AI_MAX_RECENT_MESSAGES = 10;
export const AI_HISTORY_MAX_CHARS = 8_000;
export const AI_HISTORY_MESSAGE_MAX_CHARS = 4_000;

export interface AiConfig {
  provider: "opencode";
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
}

export interface AiConfigResult {
  configured: boolean;
  globallyEnabled: boolean;
  provider: "opencode";
  model: string;
  baseUrl: string;
  timeoutMs: number;
  config: AiConfig | null;
}

function boundedInt(value: string | undefined, fallback: number, min: number, max: number): number {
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

/**
 * Reads the OpenCode API configuration from server-only environment variables.
 * Credentials are never returned to client code. AI features are opt-in: they
 * stay disabled unless `AI_ASSISTANT_ENABLED` is explicitly set to "true".
 */
export function getAiConfig(): AiConfigResult {
  const apiKey = (process.env.OPENCODE_API_KEY ?? "").trim();
  const model = (process.env.OPENCODE_MODEL ?? "").trim() || DEFAULT_OPENCODE_MODEL;
  const baseUrl = normalizeBaseUrl(process.env.OPENCODE_BASE_URL);
  const timeoutMs = boundedInt(process.env.OPENCODE_TIMEOUT_MS, 30_000, 3_000, 120_000);
  const globallyEnabled =
    (process.env.AI_ASSISTANT_ENABLED ?? "").trim().toLowerCase() === "true";
  const configured = globallyEnabled && apiKey.length > 0;
  return {
    configured,
    globallyEnabled,
    provider: "opencode",
    model,
    baseUrl,
    timeoutMs,
    config: configured
      ? { provider: "opencode", apiKey, baseUrl, model, timeoutMs }
      : null,
  };
}

export function getAiModelName(): string {
  return getAiConfig().model;
}
