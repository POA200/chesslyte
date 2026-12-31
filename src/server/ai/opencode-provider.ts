import "server-only";
import type { AiErrorCode } from "@/modules/ai-assistant/types";
import type { AiConfig } from "./config";

export interface ProviderMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ProviderChatRequest {
  messages: ProviderMessage[];
  model: string;
  sessionId: string;
  maxTokens: number;
  temperature?: number;
  timeoutMs: number;
}

export interface ProviderChatResponse {
  content: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  finishReason: string | null;
}

export interface AiProvider {
  readonly name: string;
  chat(request: ProviderChatRequest): Promise<ProviderChatResponse>;
}

export class AiProviderError extends Error {
  readonly code: AiErrorCode;
  readonly status?: number;

  constructor(code: AiErrorCode, message: string, status?: number) {
    super(message);
    this.name = "AiProviderError";
    this.code = code;
    this.status = status;
  }
}

function chatCompletionsUrl(baseUrl: string): string {
  const normalized = baseUrl.replace(/\/+$/, "");
  if (normalized.endsWith("/openai/v1")) return `${normalized}/chat/completions`;
  return `${normalized}/openai/v1/chat/completions`;
}

function mapStatusToError(status: number): AiProviderError {
  if (status === 429) {
    return new AiProviderError(
      "rate_limited",
      "The AI provider is rate limiting requests right now. Please try again shortly.",
      status,
    );
  }
  if (status === 408 || status === 504 || status === 524) {
    return new AiProviderError("timeout", "The AI provider timed out.", status);
  }
  if (status === 400 || status === 422) {
    return new AiProviderError(
      "invalid_request",
      "The AI provider rejected this request.",
      status,
    );
  }
  if (status === 401 || status === 403) {
    return new AiProviderError(
      "upstream",
      "The AI provider credentials were rejected. Check the server configuration.",
      status,
    );
  }
  if (status === 404) {
    return new AiProviderError(
      "upstream",
      "The configured AI model or endpoint was not found.",
      status,
    );
  }
  return new AiProviderError(
    "upstream",
    "The AI provider is currently unavailable.",
    status,
  );
}

function extractMessageContent(message: unknown): string | null {
  if (!message || typeof message !== "object") return null;
  const content = (message as { content?: unknown }).content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    const parts: string[] = [];
    for (const part of content) {
      if (typeof part === "string") parts.push(part);
      else if (part && typeof part === "object") {
        const text = (part as { text?: unknown }).text;
        if (typeof text === "string") parts.push(text);
      }
    }
    return parts.join("");
  }
  return null;
}

function readTokenCount(usage: unknown, key: string): number {
  if (!usage || typeof usage !== "object") return 0;
  const value = (usage as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.round(value))
    : 0;
}

export function createOpenCodeProvider(
  config: AiConfig,
  fetchImpl: typeof fetch = fetch,
): AiProvider {
  return {
    name: "opencode",
    async chat(request) {
      if (!config.apiKey) {
        throw new AiProviderError(
          "not_configured",
          "The AI assistant is not configured on this server.",
        );
      }
      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, request.timeoutMs);

      try {
        const response = await fetchImpl(chatCompletionsUrl(config.baseUrl), {
          method: "POST",
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            "Content-Type": "application/json",
            "x-opencode-session": request.sessionId,
          },
          body: JSON.stringify({
            model: request.model,
            messages: request.messages,
            stream: false,
            max_tokens: request.maxTokens,
            ...(request.temperature !== undefined
              ? { temperature: request.temperature }
              : {}),
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          let detail = "";
          try {
            detail = (await response.text()).slice(0, 400);
          } catch {
            detail = "";
          }
          console.error(
            `OpenCode API request failed with ${response.status}: ${detail.replace(/\s+/g, " ")}`,
          );
          throw mapStatusToError(response.status);
        }

        const payload = (await response.json().catch(() => null)) as
          | {
              model?: unknown;
              choices?: Array<{
                message?: unknown;
                finish_reason?: unknown;
              }>;
              usage?: unknown;
            }
          | null;
        const content = extractMessageContent(payload?.choices?.[0]?.message);
        if (!content || !content.trim()) {
          throw new AiProviderError(
            "invalid_response",
            "The AI provider returned an empty response.",
          );
        }
        return {
          content: content.trim(),
          model:
            typeof payload?.model === "string" && payload.model
              ? payload.model
              : request.model,
          inputTokens: readTokenCount(payload?.usage, "prompt_tokens"),
          outputTokens: readTokenCount(payload?.usage, "completion_tokens"),
          finishReason:
            typeof payload?.choices?.[0]?.finish_reason === "string"
              ? payload.choices[0].finish_reason
              : null,
        };
      } catch (error) {
        if (error instanceof AiProviderError) throw error;
        if (timedOut || controller.signal.aborted) {
          throw new AiProviderError(
            "timeout",
            "The AI provider took too long to respond.",
          );
        }
        console.error("OpenCode API request failed:", error);
        throw new AiProviderError(
          "upstream",
          "The AI provider is currently unavailable.",
        );
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
