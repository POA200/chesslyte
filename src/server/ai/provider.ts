import "server-only";
import { getAiConfig } from "./config";
import {
  AiProviderError,
  createOpenCodeProvider,
  type AiProvider,
} from "./opencode-provider";

export function getAiProvider(): AiProvider {
  const result = getAiConfig();
  if (!result.config) {
    throw new AiProviderError(
      "not_configured",
      result.globallyEnabled
        ? "The AI assistant is not configured on this server."
        : "The AI assistant is disabled on this server.",
    );
  }
  return createOpenCodeProvider(result.config);
}

export function createProviderFromConfig(config: {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
}): AiProvider {
  return createOpenCodeProvider({
    provider: "opencode",
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    model: config.model,
    timeoutMs: config.timeoutMs,
  });
}
