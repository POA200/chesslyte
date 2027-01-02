import "server-only";
import type { VoiceUsageSummary } from "@/modules/voice-coach/types";
import { prisma } from "@/server/db/client";
import { getVoiceConfig } from "./config";
import { countCachedVoiceClips } from "./cache";

export interface VoiceRateLimitDecision {
  allowed: boolean;
  reason?: "minute" | "day" | "characters";
  limitPerMinute: number;
  limitPerDay: number;
  dailyCharacterLimit: number;
  usedMinute: number;
  usedDay: number;
  usedCharactersToday: number;
  retryAfterSeconds?: number;
}

export interface VoiceRateLimitOptions {
  limitPerMinute?: number;
  limitPerDay?: number;
  dailyCharacterLimit?: number;
}

export async function checkVoiceRateLimit(
  userId: string,
  now: Date = new Date(),
  options: VoiceRateLimitOptions = {},
): Promise<VoiceRateLimitDecision> {
  const config = getVoiceConfig();
  const limitPerMinute =
    options.limitPerMinute ?? config.rateLimitPerMinute;
  const limitPerDay = options.limitPerDay ?? config.rateLimitPerDay;
  const dailyCharacterLimit =
    options.dailyCharacterLimit ?? config.dailyCharacterLimit;
  const minuteAgo = new Date(now.getTime() - 60_000);
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const [usedMinute, usedDay, characterAggregate] = await Promise.all([
    prisma.voiceUsageEvent.count({
      where: { userId, createdAt: { gte: minuteAgo } },
    }),
    prisma.voiceUsageEvent.count({
      where: { userId, createdAt: { gte: dayAgo } },
    }),
    prisma.voiceUsageEvent.aggregate({
      where: { userId, createdAt: { gte: dayAgo }, success: true },
      _sum: { characterCount: true },
    }),
  ]);
  const usedCharactersToday = characterAggregate._sum.characterCount ?? 0;
  if (usedMinute >= limitPerMinute) {
    return {
      allowed: false,
      reason: "minute",
      limitPerMinute,
      limitPerDay,
      dailyCharacterLimit,
      usedMinute,
      usedDay,
      usedCharactersToday,
      retryAfterSeconds: 60,
    };
  }
  if (usedDay >= limitPerDay) {
    return {
      allowed: false,
      reason: "day",
      limitPerMinute,
      limitPerDay,
      dailyCharacterLimit,
      usedMinute,
      usedDay,
      usedCharactersToday,
      retryAfterSeconds: 3600,
    };
  }
  if (usedCharactersToday >= dailyCharacterLimit) {
    return {
      allowed: false,
      reason: "characters",
      limitPerMinute,
      limitPerDay,
      dailyCharacterLimit,
      usedMinute,
      usedDay,
      usedCharactersToday,
      retryAfterSeconds: 3600,
    };
  }
  return {
    allowed: true,
    limitPerMinute,
    limitPerDay,
    dailyCharacterLimit,
    usedMinute,
    usedDay,
    usedCharactersToday,
  };
}

export interface RecordVoiceUsageInput {
  userId: string;
  characterCount: number;
  success: boolean;
  cached?: boolean;
  errorCode?: string | null;
}

export async function recordVoiceUsageEvent(
  input: RecordVoiceUsageInput,
): Promise<void> {
  try {
    await prisma.voiceUsageEvent.create({
      data: {
        userId: input.userId,
        characterCount: Math.max(0, Math.round(input.characterCount)),
        success: input.success,
        cached: input.cached ?? false,
        errorCode: input.errorCode?.slice(0, 60) ?? null,
      },
    });
  } catch (error) {
    console.error("Failed to record voice usage:", error);
  }
}

export async function getVoiceUsageSummary(
  userId: string,
): Promise<VoiceUsageSummary> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  try {
    const [todayRows, total, cachedClips] = await Promise.all([
      prisma.voiceUsageEvent.findMany({
        where: { userId, createdAt: { gte: startOfDay } },
        select: { success: true, characterCount: true },
      }),
      prisma.voiceUsageEvent.count({ where: { userId } }),
      countCachedVoiceClips(),
    ]);
    let failedToday = 0;
    let charactersToday = 0;
    for (const row of todayRows) {
      if (!row.success) failedToday += 1;
      charactersToday += row.characterCount;
    }
    return {
      requestsToday: todayRows.length,
      failedToday,
      charactersToday,
      requestsTotal: total,
      cachedClips,
    };
  } catch (error) {
    console.error("Failed to load voice usage summary:", error);
    return {
      requestsToday: 0,
      failedToday: 0,
      charactersToday: 0,
      requestsTotal: 0,
      cachedClips: 0,
    };
  }
}
