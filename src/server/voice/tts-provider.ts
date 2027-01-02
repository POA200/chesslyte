import "server-only";
import type { VoiceErrorCode } from "@/modules/voice-coach/types";
import {
  VOICE_FORMAT_MIME_TYPES,
  type VoiceTtsConfig,
} from "./config";

export interface TtsSynthesisRequest {
  text: string;
  voice: string;
}

export interface TtsSynthesisResponse {
  audio: Uint8Array;
  mimeType: string;
  format: string;
}

export class TtsProviderError extends Error {
  readonly code: VoiceErrorCode;
  readonly status?: number;

  constructor(code: VoiceErrorCode, message: string, status?: number) {
    super(message);
    this.name = "TtsProviderError";
    this.code = code;
    this.status = status;
  }
}

export function speechEndpoint(baseUrl: string): string {
  const normalized = baseUrl.replace(/\/+$/, "");
  if (normalized.endsWith("/openai/v1")) {
    return `${normalized}/audio/speech`;
  }
  if (normalized.endsWith("/v1")) {
    return `${normalized}/audio/speech`;
  }
  return `${normalized}/openai/v1/audio/speech`;
}

function mapStatusToError(status: number): TtsProviderError {
  if (status === 429) {
    return new TtsProviderError(
      "rate_limited",
      "The voice provider is rate limiting requests right now. Please try again shortly.",
      status,
    );
  }
  if (status === 408 || status === 504 || status === 524) {
    return new TtsProviderError(
      "timeout",
      "The voice provider timed out while generating narration.",
      status,
    );
  }
  if (status === 400 || status === 422) {
    return new TtsProviderError(
      "invalid_request",
      "The voice provider rejected the narration request.",
      status,
    );
  }
  if (status === 402) {
    return new TtsProviderError(
      "quota_exceeded",
      "The voice provider account has insufficient balance for narration.",
      status,
    );
  }
  if (status === 401 || status === 403) {
    return new TtsProviderError(
      "provider_forbidden",
      status === 403
        ? "The voice provider rejected access to the configured speech model. Check model access in the provider console."
        : "The voice provider credentials were rejected. Check the server configuration.",
      status,
    );
  }
  if (status === 404) {
    return new TtsProviderError(
      "upstream",
      "The configured speech model or voice was not found.",
      status,
    );
  }
  return new TtsProviderError(
    "upstream",
    "The voice provider is currently unavailable.",
    status,
  );
}

function extractProviderMessage(body: string): string {
  try {
    const parsed = JSON.parse(body) as {
      error?: { message?: unknown };
    };
    if (typeof parsed.error?.message === "string") {
      return parsed.error.message.slice(0, 200);
    }
  } catch {
    // Ignore non-JSON responses.
  }
  return body.slice(0, 200);
}

export interface TtsProvider {
  readonly name: string;
  synthesize(request: TtsSynthesisRequest): Promise<TtsSynthesisResponse>;
}

/**
 * Creates an OpenAI-compatible speech provider. OpenCode's inference gateway
 * exposes `/openai/v1/audio/speech`; direct OpenAI-compatible endpoints ending
 * in `/v1` also work without changes.
 */
export function createTtsProvider(
  config: VoiceTtsConfig,
  fetchImpl: typeof fetch = fetch,
): TtsProvider {
  return {
    name: config.provider,
    async synthesize(request) {
      if (!config.apiKey) {
        throw new TtsProviderError(
          "not_configured",
          "The voice provider is not configured on this server.",
        );
      }
      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, config.timeoutMs);

      try {
        const payload: Record<string, unknown> = {
          model: config.model,
          input: request.text,
          voice: request.voice,
          response_format: config.format,
        };
        if (config.instructions) {
          payload.instructions = config.instructions;
        }
        const response = await fetchImpl(speechEndpoint(config.baseUrl), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        if (!response.ok) {
          let detail = "";
          try {
            detail = await response.text();
          } catch {
            detail = "";
          }
          console.error(
            `Voice provider request failed with ${response.status}: ${extractProviderMessage(detail).replace(/\s+/g, " ")}`,
          );
          throw mapStatusToError(response.status);
        }

        const buffer = new Uint8Array(await response.arrayBuffer());
        if (buffer.byteLength === 0) {
          throw new TtsProviderError(
            "invalid_response",
            "The voice provider returned empty audio.",
          );
        }
        const mimeType =
          response.headers.get("content-type")?.split(";")[0]?.trim() ||
          VOICE_FORMAT_MIME_TYPES[config.format];
        return {
          audio: buffer,
          mimeType,
          format: config.format,
        };
      } catch (error) {
        if (error instanceof TtsProviderError) throw error;
        if (timedOut || controller.signal.aborted) {
          throw new TtsProviderError(
            "timeout",
            "The voice provider took too long to respond.",
          );
        }
        console.error("Voice provider request failed:", error);
        throw new TtsProviderError(
          "upstream",
          "The voice provider is currently unavailable.",
        );
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
