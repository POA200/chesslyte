import "server-only";
import type {
  AiConversationDetail,
  AiConversationKind,
  AiConversationMessage,
  AiConversationSummary,
  AiExplanationStyle,
} from "@/modules/ai-assistant/types";
import { prisma } from "@/server/db/client";

function mapKind(kind: string): AiConversationKind {
  if (kind === "REVIEW" || kind === "COACH" || kind === "CONTEXTUAL") return kind;
  return "GENERAL";
}

function mapStyle(style: string): AiExplanationStyle {
  return style === "ADVANCED" ? "ADVANCED" : "BEGINNER";
}

async function isAiHistoryEnabled(userId: string): Promise<boolean> {
  const settings = await prisma.userSettings.findUnique({
    where: { userId },
    select: { aiHistoryEnabled: true },
  });
  return settings?.aiHistoryEnabled !== false;
}

export async function listAiConversations(
  userId: string,
  take = 30,
): Promise<AiConversationSummary[]> {
  if (!(await isAiHistoryEnabled(userId))) return [];
  const rows = await prisma.aiConversation.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take,
    select: {
      id: true,
      title: true,
      kind: true,
      explanationStyle: true,
      updatedAt: true,
      _count: { select: { messages: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    kind: mapKind(row.kind),
    explanationStyle: mapStyle(row.explanationStyle),
    updatedAt: row.updatedAt.toISOString(),
    messageCount: row._count.messages,
  }));
}

export async function getAiConversationDetail(
  userId: string,
  conversationId: string,
): Promise<AiConversationDetail | null> {
  if (!(await isAiHistoryEnabled(userId))) return null;
  const row = await prisma.aiConversation.findFirst({
    where: { id: conversationId, userId },
    select: {
      id: true,
      title: true,
      kind: true,
      explanationStyle: true,
      updatedAt: true,
      messages: {
        where: { role: { in: ["USER", "ASSISTANT"] } },
        orderBy: { createdAt: "asc" },
        take: 100,
        select: {
          id: true,
          role: true,
          content: true,
          model: true,
          createdAt: true,
        },
      },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    kind: mapKind(row.kind),
    explanationStyle: mapStyle(row.explanationStyle),
    updatedAt: row.updatedAt.toISOString(),
    messages: row.messages
      .filter((message) => message.role === "USER" || message.role === "ASSISTANT")
      .map((message) => ({
        id: message.id,
        role: message.role as AiConversationMessage["role"],
        content: message.content,
        model: message.model,
        createdAt: message.createdAt.toISOString(),
      })),
  };
}

export async function deleteAiConversation(
  userId: string,
  conversationId: string,
): Promise<boolean> {
  const result = await prisma.aiConversation.deleteMany({
    where: { id: conversationId, userId },
  });
  return result.count > 0;
}
