import "server-only";
import type { AiExplanationStyle as PrismaAiStyle } from "@/generated/prisma/client";
import type {
  AiExplanationStyle,
  AiSettingsData,
  AiStatusData,
  AiUsageSummary,
} from "@/modules/ai-assistant/types";
import { prisma } from "@/server/db/client";
import { getAiConfig } from "./config";

export const DEFAULT_AI_SETTINGS: AiSettingsData = {
  enabled: false,
  explanationStyle: "BEGINNER",
  showFloatingAssistant: false,
};

function mapStyle(style: PrismaAiStyle | undefined): AiExplanationStyle {
  return style === "ADVANCED" ? "ADVANCED" : "BEGINNER";
}

export async function getAiSettingsForUser(
  userId: string,
): Promise<AiSettingsData> {
  const row = await prisma.aiSettings.findUnique({
    where: { userId },
    select: { enabled: true, explanationStyle: true, showFloatingAssistant: true },
  });
  if (!row) return { ...DEFAULT_AI_SETTINGS };
  return {
    enabled: row.enabled,
    explanationStyle: mapStyle(row.explanationStyle),
    showFloatingAssistant: row.showFloatingAssistant,
  };
}

export async function updateAiSettingsForUser(
  userId: string,
  input: AiSettingsData,
): Promise<AiSettingsData> {
  const row = await prisma.aiSettings.upsert({
    where: { userId },
    create: {
      userId,
      enabled: input.enabled,
      explanationStyle: input.explanationStyle,
      showFloatingAssistant: input.showFloatingAssistant,
    },
    update: {
      enabled: input.enabled,
      explanationStyle: input.explanationStyle,
      showFloatingAssistant: input.showFloatingAssistant,
    },
    select: { enabled: true, explanationStyle: true, showFloatingAssistant: true },
  });
  return {
    enabled: row.enabled,
    explanationStyle: mapStyle(row.explanationStyle),
    showFloatingAssistant: row.showFloatingAssistant,
  };
}

export async function getAiStatusForUser(userId: string): Promise<AiStatusData> {
  const [settings, config] = await Promise.all([
    getAiSettingsForUser(userId),
    Promise.resolve(getAiConfig()),
  ]);
  return {
    configured: config.configured,
    provider: config.provider,
    model: config.configured ? config.model : null,
    baseUrl: null,
    settings,
  };
}

export async function getAiUsageSummary(userId: string): Promise<AiUsageSummary> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const [todayRows, total] = await Promise.all([
    prisma.aiUsageEvent.findMany({
      where: { userId, createdAt: { gte: startOfDay } },
      select: { success: true, inputTokens: true, outputTokens: true },
    }),
    prisma.aiUsageEvent.count({ where: { userId } }),
  ]);
  let failedToday = 0;
  let inputTokensToday = 0;
  let outputTokensToday = 0;
  for (const row of todayRows) {
    if (!row.success) failedToday += 1;
    inputTokensToday += row.inputTokens;
    outputTokensToday += row.outputTokens;
  }
  return {
    requestsToday: todayRows.length,
    failedToday,
    inputTokensToday,
    outputTokensToday,
    requestsTotal: total,
  };
}
