import "server-only";
import { prisma } from "@/server/db/client";

function envLimit(key: string, fallback: number): number {
  const value = process.env[key];
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(1, Math.min(10_000, parsed));
}

export interface RateLimitDecision {
  allowed: boolean;
  reason?: "minute" | "day";
  limitPerMinute: number;
  limitPerDay: number;
  usedMinute: number;
  usedDay: number;
  retryAfterSeconds?: number;
}

export async function checkAiRateLimit(
  userId: string,
  now: Date = new Date(),
): Promise<RateLimitDecision> {
  const limitPerMinute = envLimit("AI_RATE_LIMIT_PER_MINUTE", 12);
  const limitPerDay = envLimit("AI_RATE_LIMIT_PER_DAY", 120);
  const minuteAgo = new Date(now.getTime() - 60_000);
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const [usedMinute, usedDay] = await Promise.all([
    prisma.aiUsageEvent.count({
      where: { userId, createdAt: { gte: minuteAgo } },
    }),
    prisma.aiUsageEvent.count({
      where: { userId, createdAt: { gte: dayAgo } },
    }),
  ]);
  if (usedMinute >= limitPerMinute) {
    return {
      allowed: false,
      reason: "minute",
      limitPerMinute,
      limitPerDay,
      usedMinute,
      usedDay,
      retryAfterSeconds: 60,
    };
  }
  if (usedDay >= limitPerDay) {
    return {
      allowed: false,
      reason: "day",
      limitPerMinute,
      limitPerDay,
      usedMinute,
      usedDay,
      retryAfterSeconds: 3600,
    };
  }
  return {
    allowed: true,
    limitPerMinute,
    limitPerDay,
    usedMinute,
    usedDay,
  };
}
