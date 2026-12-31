"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { buildReviewUserPrompt } from "@/modules/ai-assistant/prompts";
import type {
  AiContext,
  AiConversationDetail,
  AiConversationSummary,
  AiErrorCode,
  AiExplanationStyle,
  AiGameReviewContext,
  AiSettingsData,
  AiTask,
  AiUsageInfo,
} from "@/modules/ai-assistant/types";
import { getSessionUser } from "@/server/auth/session";
import { analyzeCompletedGameForReview } from "@/server/ai/review";
import { runAssistantRequest } from "@/server/ai/service";
import {
  deleteAiConversation,
  getAiConversationDetail,
  listAiConversations,
} from "@/server/ai/conversations";
import {
  getAiSettingsForUser,
  updateAiSettingsForUser,
} from "@/server/ai/settings";

type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string; code?: AiErrorCode };

const uuidSchema = z.string().trim().uuid("Invalid identifier.");
const styleSchema = z.enum(["BEGINNER", "ADVANCED"]).optional();
const taskSchema = z.enum([
  "chat",
  "explain-position",
  "explain-move",
  "explain-variation",
  "explain-opening",
  "explain-tactic",
  "explain-endgame",
  "training-recommendation",
]);

function firstIssue(error: z.ZodError, fallback: string): string {
  return error.issues[0]?.message ?? fallback;
}

export interface AskAssistantActionInput {
  conversationId?: string;
  task: AiTask;
  message: string;
  context?: unknown;
  style?: AiExplanationStyle;
}

export interface AskAssistantActionData {
  conversationId: string;
  title: string;
  reply: AiConversationDetail["messages"][number];
  contextNotes: string[];
  engineDataUsed: boolean;
  usage: AiUsageInfo;
}

export async function askAssistantAction(
  input: AskAssistantActionInput,
): Promise<ActionResult<AskAssistantActionData>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to use the assistant." };
  const parsed = z
    .object({
      conversationId: uuidSchema.optional(),
      task: taskSchema,
      message: z.string().max(2_000, "Message is too long.").optional(),
      style: styleSchema,
      context: z.unknown().optional(),
    })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid assistant request.") };
  }
  if (parsed.data.context !== undefined) {
    try {
      const contextSize = JSON.stringify(parsed.data.context).length;
      if (contextSize > 30_000) {
        return { ok: false, error: "Attached context is too large." };
      }
    } catch {
      return { ok: false, error: "Attached context is invalid." };
    }
  }
  const outcome = await runAssistantRequest({
    userId: user.id,
    conversationId: parsed.data.conversationId,
    task: parsed.data.task,
    message: parsed.data.message ?? "",
    context: parsed.data.context,
    style: parsed.data.style,
  });
  if (!outcome.ok) {
    return { ok: false, error: outcome.error, code: outcome.code };
  }
  revalidatePath("/assistant");
  return { ok: true, data: outcome.data };
}

export async function listAiConversationsAction(): Promise<
  ActionResult<AiConversationSummary[]>
> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const data = await listAiConversations(user.id);
  return { ok: true, data };
}

export async function getAiConversationAction(input: {
  conversationId: string;
}): Promise<ActionResult<AiConversationDetail>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z
    .object({ conversationId: uuidSchema })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid conversation.") };
  }
  const detail = await getAiConversationDetail(user.id, parsed.data.conversationId);
  if (!detail) return { ok: false, error: "Conversation not found.", code: "not_found" };
  return { ok: true, data: detail };
}

export async function deleteAiConversationAction(input: {
  conversationId: string;
}): Promise<ActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z
    .object({ conversationId: uuidSchema })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid conversation.") };
  }
  const deleted = await deleteAiConversation(user.id, parsed.data.conversationId);
  if (!deleted) return { ok: false, error: "Conversation not found." };
  revalidatePath("/assistant");
  return { ok: true };
}

export async function updateAiSettingsAction(input: {
  enabled: boolean;
  explanationStyle: AiExplanationStyle;
  showFloatingAssistant: boolean;
}): Promise<ActionResult<AiSettingsData>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z
    .object({
      enabled: z.boolean(),
      explanationStyle: z.enum(["BEGINNER", "ADVANCED"]),
      showFloatingAssistant: z.boolean(),
    })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid AI settings.") };
  }
  const settings = await updateAiSettingsForUser(user.id, parsed.data);
  revalidatePath("/assistant");
  revalidatePath("/settings/ai");
  revalidatePath("/");
  return { ok: true, data: settings };
}

export interface GameReviewActionData {
  conversationId: string;
  title: string;
  reply: AiConversationDetail["messages"][number];
  engine: AiGameReviewContext;
  engineDataUsed: boolean;
  openingName: string | null;
  whiteName: string;
  blackName: string;
  resultText: string;
  timeControlLabel: string;
  contextNotes: string[];
  usage: AiUsageInfo;
}

export interface GameReviewActionFailure {
  ok: false;
  error: string;
  code: AiErrorCode;
  engine?: AiGameReviewContext;
  openingName?: string | null;
  whiteName?: string;
  blackName?: string;
  resultText?: string;
  timeControlLabel?: string;
}

export async function reviewGameAction(input: {
  gameId: string;
  style?: AiExplanationStyle;
  depth?: number;
}): Promise<{ ok: true; data: GameReviewActionData } | GameReviewActionFailure> {
  const user = await getSessionUser();
  if (!user) {
    return { ok: false, code: "disabled", error: "Please sign in to review games." };
  }
  const parsed = z
    .object({
      gameId: uuidSchema,
      style: styleSchema,
      depth: z.number().int().min(6).max(14).optional(),
    })
    .safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "invalid_request",
      error: firstIssue(parsed.error, "Invalid review request."),
    };
  }
  const settings = await getAiSettingsForUser(user.id);
  if (!settings.enabled) {
    return {
      ok: false,
      code: "disabled",
      error: "AI assistance is turned off in your settings.",
    };
  }

  const analysis = await analyzeCompletedGameForReview({
    gameId: parsed.data.gameId,
    userId: user.id,
    depth: parsed.data.depth,
  });
  if (!analysis.ok) {
    return {
      ok: false,
      code: analysis.code === "engine_unavailable" ? "engine_unavailable" : "not_found",
      error: analysis.error,
    };
  }
  const { data } = analysis;
  const serverContext: AiContext = {
    review: data.reviewContext,
    pgn: data.pgn,
    ...(data.openingName ? { openingName: data.openingName } : {}),
  };
  const outcome = await runAssistantRequest({
    userId: user.id,
    task: "review-game",
    message: buildReviewUserPrompt({
      whiteName: data.whiteName,
      blackName: data.blackName,
      result: data.resultText,
    }),
    style: parsed.data.style,
    titleHint: `Game review: ${data.whiteName} vs ${data.blackName}`,
    serverContext,
  });
  if (!outcome.ok) {
    return {
      ok: false,
      code: outcome.code,
      error: outcome.error,
      engine: data.reviewContext,
      openingName: data.openingName,
      whiteName: data.whiteName,
      blackName: data.blackName,
      resultText: data.resultText,
      timeControlLabel: data.timeControlLabel,
    };
  }
  revalidatePath("/assistant");
  revalidatePath("/assistant/review");
  return {
    ok: true,
    data: {
      conversationId: outcome.data.conversationId,
      title: outcome.data.title,
      reply: outcome.data.reply,
      engine: data.reviewContext,
      engineDataUsed: outcome.data.engineDataUsed,
      openingName: data.openingName,
      whiteName: data.whiteName,
      blackName: data.blackName,
      resultText: data.resultText,
      timeControlLabel: data.timeControlLabel,
      contextNotes: outcome.data.contextNotes,
      usage: outcome.data.usage,
    },
  };
}
