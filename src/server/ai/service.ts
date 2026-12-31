import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import {
  AI_CONTEXT_MAX_CHARS,
  AI_MESSAGE_MAX_CHARS,
  contextCharLength,
  limitContextSize,
  normalizeExplanationStyle,
  sanitizeAiContext,
  trimContextForTask,
} from "@/modules/ai-assistant/context";
import { sanitizeAssistantContent } from "@/modules/ai-assistant/claims";
import {
  buildSystemPrompt,
  defaultUserPromptForTask,
} from "@/modules/ai-assistant/prompts";
import {
  AI_TASK_LABELS,
  type AiContext,
  type AiConversationKind,
  type AiConversationMessage,
  type AiErrorCode,
  type AiExplanationStyle,
  type AiTask,
  type AiUsageInfo,
} from "@/modules/ai-assistant/types";
import {
  getAiConfig,
  AI_HISTORY_MAX_CHARS,
  AI_HISTORY_MESSAGE_MAX_CHARS,
  AI_MAX_OUTPUT_TOKENS,
  AI_MAX_RECENT_MESSAGES,
} from "./config";
import { getCoachPlan } from "./coach";
import { AiProviderError, type ProviderMessage } from "./opencode-provider";
import { getAiProvider } from "./provider";
import { checkAiRateLimit } from "./rate-limit";
import { getUserAiContext } from "./user-context";
import { getAiSettingsForUser } from "./settings";
import { prisma } from "@/server/db/client";

const TRAINING_QUESTION = /\bwhat should i (work on|study|train)\b/i;

export interface RunAssistantRequest {
  userId: string;
  conversationId?: string | null;
  task: AiTask;
  message: string;
  context?: unknown;
  /** Server-verified context that cannot be spoofed by the client. */
  serverContext?: AiContext;
  style?: AiExplanationStyle;
  titleHint?: string;
  maxTokens?: number;
}

export interface AssistantSuccessData {
  conversationId: string;
  title: string;
  reply: AiConversationMessage;
  contextNotes: string[];
  engineDataUsed: boolean;
  usage: AiUsageInfo;
}

export type AssistantOutcome =
  | { ok: true; data: AssistantSuccessData }
  | {
      ok: false;
      code: AiErrorCode;
      error: string;
      conversationId?: string;
    };

function userFacingError(code: AiErrorCode): string {
  switch (code) {
    case "not_configured":
      return "The AI assistant is not configured on this server. All chess features continue to work normally.";
    case "disabled":
      return "AI assistance is turned off in your settings.";
    case "rate_limited":
      return "You have reached the AI request limit. Please try again later.";
    case "timeout":
      return "The AI provider took too long to respond. Please try again.";
    case "invalid_request":
      return "The AI provider rejected this request. Try rephrasing it.";
    case "invalid_response":
      return "The AI provider returned an unusable response. Please try again.";
    case "upstream":
      return "The AI provider is unavailable right now. Chess features continue to work normally.";
    case "engine_unavailable":
      return "Stockfish analysis is unavailable on the server right now.";
    case "not_found":
      return "That conversation could not be found.";
    default:
      return "The AI assistant is temporarily unavailable. Please try again.";
  }
}

function conversationKindFor(task: AiTask): AiConversationKind {
  if (task === "review-game") return "REVIEW";
  if (task === "training-recommendation") return "COACH";
  if (task === "chat") return "GENERAL";
  return "CONTEXTUAL";
}

function usageKindFor(task: AiTask): "CHAT" | "REVIEW" | "COACH" {
  if (task === "review-game") return "REVIEW";
  if (task === "training-recommendation") return "COACH";
  return "CHAT";
}

function titleFor(task: AiTask, message: string, titleHint?: string): string {
  if (titleHint?.trim()) return titleHint.trim().slice(0, 120);
  if (task === "review-game") return "Game review";
  if (task === "training-recommendation") return "Training plan";
  if (task !== "chat") return AI_TASK_LABELS[task];
  const compact = message.replace(/\s+/g, " ").trim();
  return (compact.slice(0, 70) || "New conversation").slice(0, 120);
}

function cleanJson(context: AiContext): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(context)) as Prisma.InputJsonValue;
}

function messageDto(message: {
  id: string;
  role: string;
  content: string;
  model: string | null;
  createdAt: Date;
}): AiConversationMessage {
  return {
    id: message.id,
    role: message.role === "USER" ? "USER" : "ASSISTANT",
    content: message.content,
    model: message.model,
    createdAt: message.createdAt.toISOString(),
  };
}

export async function runAssistantRequest(
  input: RunAssistantRequest,
): Promise<AssistantOutcome> {
  const settings = await getAiSettingsForUser(input.userId);
  if (!settings.enabled) {
    return { ok: false, code: "disabled", error: userFacingError("disabled") };
  }
  const privacySettings = await prisma.userSettings.findUnique({
    where: { userId: input.userId },
    select: { aiHistoryEnabled: true },
  });
  const historyEnabled = privacySettings?.aiHistoryEnabled !== false;

  let task = input.task;
  if (task === "chat" && TRAINING_QUESTION.test(input.message)) {
    task = "training-recommendation";
  }

  const rawMessage = input.message.trim();
  const message = rawMessage || defaultUserPromptForTask(task);
  if (!message || message.length > AI_MESSAGE_MAX_CHARS) {
    return {
      ok: false,
      code: "invalid_request",
      error: `Messages must be between 1 and ${AI_MESSAGE_MAX_CHARS} characters.`,
    };
  }

  const config = getAiConfig();
  if (!config.config) {
    return {
      ok: false,
      code: "not_configured",
      error: userFacingError("not_configured"),
    };
  }

  const style: AiExplanationStyle =
    input.style ?? settings.explanationStyle ?? "BEGINNER";
  const normalizedStyle = normalizeExplanationStyle(style);

  const rateLimit = await checkAiRateLimit(input.userId);
  if (!rateLimit.allowed) {
    return {
      ok: false,
      code: "rate_limited",
      error:
        rateLimit.reason === "minute"
          ? "You have reached the AI request limit for this minute. Please wait a moment."
          : "You have reached the daily AI request limit. Please try again tomorrow.",
    };
  }

  const contextNotes: string[] = [];
  let clientContext: AiContext = {};
  if (task !== "review-game" && input.context !== undefined) {
    const sanitized = sanitizeAiContext(input.context);
    clientContext = sanitized.context;
    contextNotes.push(...sanitized.notes);
  }

  let serverContext: AiContext = { ...(input.serverContext ?? {}) };
  if (task === "training-recommendation") {
    const plan = await getCoachPlan(input.userId);
    serverContext = {
      ...serverContext,
      recommendations: plan,
      userLevel: plan.level,
    };
  }
  const userContext = await getUserAiContext(input.userId, task);

  let combined: AiContext = { ...clientContext, ...serverContext, ...userContext };
  if (task === "review-game") {
    combined = { ...serverContext };
  }
  combined = trimContextForTask(combined, task);
  combined = limitContextSize(combined, AI_CONTEXT_MAX_CHARS);
  if (contextCharLength(combined) > AI_CONTEXT_MAX_CHARS) {
    combined = {};
  }

  let conversation: {
    id: string;
    title: string;
    providerSessionId: string;
    explanationStyle: "BEGINNER" | "ADVANCED";
  } | null = null;
  let createdNew = false;

  if (!historyEnabled) {
    conversation = {
      id: `ephemeral-${randomUUID()}`,
      title: titleFor(task, message, input.titleHint),
      providerSessionId: `ses_${randomUUID().replace(/-/g, "")}`,
      explanationStyle: normalizedStyle,
    };
    createdNew = true;
  } else if (input.conversationId) {
    const existing = await prisma.aiConversation.findFirst({
      where: { id: input.conversationId, userId: input.userId },
      select: {
        id: true,
        title: true,
        providerSessionId: true,
        explanationStyle: true,
      },
    });
    if (!existing) {
      return {
        ok: false,
        code: "not_found",
        error: "That conversation could not be found.",
      };
    }
    conversation = existing;
  } else {
    const created = await prisma.aiConversation.create({
      data: {
        userId: input.userId,
        title: titleFor(task, message, input.titleHint),
        kind: conversationKindFor(task),
        explanationStyle: normalizedStyle,
        providerSessionId: `ses_${randomUUID().replace(/-/g, "")}`,
      },
      select: {
        id: true,
        title: true,
        providerSessionId: true,
        explanationStyle: true,
      },
    });
    conversation = created;
    createdNew = true;
  }

  const previousMessages = historyEnabled
    ? await prisma.aiMessage.findMany({
        where: {
          conversationId: conversation.id,
          role: { in: ["USER", "ASSISTANT"] },
        },
        orderBy: { createdAt: "desc" },
        take: AI_MAX_RECENT_MESSAGES,
        select: { role: true, content: true },
      })
    : [];
  const history: ProviderMessage[] = [];
  let historyChars = 0;
  for (const row of previousMessages) {
    const content =
      row.content.length > AI_HISTORY_MESSAGE_MAX_CHARS
        ? `${row.content.slice(0, AI_HISTORY_MESSAGE_MAX_CHARS)}…`
        : row.content;
    if (historyChars + content.length > AI_HISTORY_MAX_CHARS) break;
    history.unshift({
      role: row.role === "ASSISTANT" ? "assistant" : "user",
      content,
    });
    historyChars += content.length;
  }

  const systemPrompt = buildSystemPrompt({
    style: normalizedStyle,
    task,
    context: combined,
  });
  const messages: ProviderMessage[] = [
    { role: "system", content: systemPrompt },
    ...history,
    { role: "user", content: message },
  ];

  const startedAt = Date.now();
  try {
    const provider = getAiProvider();
    const response = await provider.chat({
      messages,
      model: config.model,
      sessionId: conversation.providerSessionId,
      maxTokens: input.maxTokens ?? AI_MAX_OUTPUT_TOKENS,
      temperature: 0.25,
      timeoutMs: config.timeoutMs,
    });
    const latencyMs = Date.now() - startedAt;
    const sanitized = sanitizeAssistantContent(response.content, combined);
    const finalContent = sanitized.content.slice(0, 12_000);

    const saved = historyEnabled
      ? await prisma.$transaction(async (tx) => {
          await tx.aiMessage.create({
            data: {
              conversationId: conversation.id,
              role: "USER",
              content: message,
              contextJson: cleanJson(combined),
            },
          });
          const assistantMessage = await tx.aiMessage.create({
            data: {
              conversationId: conversation.id,
              role: "ASSISTANT",
              content: finalContent,
              model: response.model,
              inputTokens: response.inputTokens,
              outputTokens: response.outputTokens,
            },
          });
          await tx.aiConversation.update({
            where: { id: conversation.id },
            data: { updatedAt: new Date(), explanationStyle: normalizedStyle },
          });
          await tx.aiUsageEvent.create({
            data: {
              userId: input.userId,
              kind: usageKindFor(task),
              model: response.model,
              success: true,
              inputTokens: response.inputTokens,
              outputTokens: response.outputTokens,
              latencyMs,
            },
          });
          return assistantMessage;
        })
      : await prisma.$transaction(async (tx) => {
          await tx.aiUsageEvent.create({
            data: {
              userId: input.userId,
              kind: usageKindFor(task),
              model: response.model,
              success: true,
              inputTokens: response.inputTokens,
              outputTokens: response.outputTokens,
              latencyMs,
            },
          });
          return {
            id: randomUUID(),
            role: "ASSISTANT",
            content: finalContent,
            model: response.model,
            createdAt: new Date(),
          };
        });

    return {
      ok: true,
      data: {
        conversationId: historyEnabled ? conversation.id : "",
        title: conversation.title,
        reply: messageDto(saved),
        contextNotes: [...contextNotes, ...sanitized.notes],
        engineDataUsed: Boolean(
          combined.engine?.source === "stockfish" || combined.review,
        ),
        usage: {
          inputTokens: response.inputTokens,
          outputTokens: response.outputTokens,
          model: response.model,
          latencyMs,
        },
      },
    };
  } catch (error) {
    const latencyMs = Date.now() - startedAt;
    const providerError =
      error instanceof AiProviderError
        ? error
        : new AiProviderError(
            "unknown",
            error instanceof Error ? error.message : "Unknown AI error",
          );
    console.error(
      `AI request failed (${providerError.code}${providerError.status ? ` ${providerError.status}` : ""}):`,
      providerError.message,
    );
    try {
      await prisma.aiUsageEvent.create({
        data: {
          userId: input.userId,
          kind: usageKindFor(task),
          model: config.model,
          success: false,
          latencyMs,
          errorCode: providerError.code,
        },
      });
    } catch (usageError) {
      console.error("Failed to record AI usage failure:", usageError);
    }
    if (createdNew && historyEnabled) {
      await prisma.aiConversation
        .delete({ where: { id: conversation.id } })
        .catch(() => undefined);
    }
    return {
      ok: false,
      code: providerError.code,
      error: userFacingError(providerError.code),
      ...(createdNew ? {} : { conversationId: conversation.id }),
    };
  }
}
