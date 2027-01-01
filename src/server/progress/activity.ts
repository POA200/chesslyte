import "server-only";
import {
  ActivityModule,
  ActivityResult,
  ActivityType,
  NotificationType,
  type Prisma,
} from "@/generated/prisma/client";
import {
  calculateStreakStats,
  type StreakStats,
} from "@/modules/progress/streak";
import {
  dateKeyToDateOnly,
  dateOnlyToKey,
  normalizeTimeZone,
  toLocalDateKey,
} from "@/modules/progress/timezone";
import {
  defaultDurationSecondsForActivity,
  xpAmountForActivity,
  xpMultiplierFor,
} from "@/modules/progress/xp";
import type {
  ActivityModuleName,
  ActivityResultName,
  ActivityTypeName,
} from "@/modules/progress/types";
import { prisma } from "@/server/db/client";
import { createNotificationInTx } from "@/server/notifications/service";
import {
  evaluateAndUnlockAchievements,
  type UnlockedAchievement,
} from "./achievements";

export const PROGRESS_TX_OPTIONS = {
  maxWait: 15_000,
  timeout: 45_000,
} as const;

export interface RecordActivityInput {
  userId: string;
  type: ActivityType;
  module?: ActivityModule;
  result: ActivityResult;
  occurredAt?: Date;
  /** Override the reference clock for deterministic boundary tests only. */
  referenceNow?: Date;
  durationSeconds?: number | null;
  sourceId?: string | null;
  sourceLabel?: string | null;
  eventKey?: string | null;
  /**
   * XP deduplication key. `{date}` is replaced with the user's local calendar
   * day key (computed with their configured timezone).
   */
  xpKey?: string | null;
  xpEligible?: boolean;
  qualified?: boolean;
  metadata?: Prisma.InputJsonValue;
}

export interface RecordActivityResult {
  duplicate: boolean;
  eventId: string | null;
  xpAwarded: number;
  qualified: boolean;
  streak: StreakStats;
  unlockedAchievements: UnlockedAchievement[];
}

function deriveModule(type: ActivityType): ActivityModule {
  switch (type) {
    case ActivityType.PUZZLE:
    case ActivityType.PUZZLE_RUSH:
    case ActivityType.PUZZLE_SURVIVAL:
      return ActivityModule.PUZZLES;
    case ActivityType.OPENING_PRACTICE:
      return ActivityModule.OPENINGS;
    case ActivityType.OPENING_TRAP:
      return ActivityModule.OPENING_TRAPS;
    case ActivityType.MIDDLEGAME_LESSON:
      return ActivityModule.MIDDLEGAME;
    case ActivityType.ENDGAME_LESSON:
      return ActivityModule.ENDGAME;
    case ActivityType.CHECKMATE_EXERCISE:
      return ActivityModule.CHECKMATE_PATTERNS;
    case ActivityType.STYLE_EXERCISE:
    case ActivityType.STYLE_ASSESSMENT:
      return ActivityModule.CHESS_STYLES;
    case ActivityType.MULTIPLAYER_GAME:
      return ActivityModule.MULTIPLAYER;
    case ActivityType.GAME_ANALYSIS:
      return ActivityModule.ANALYSIS;
  }
}

function defaultQualified(
  type: ActivityType,
  result: ActivityResult,
): boolean {
  if (type === ActivityType.MULTIPLAYER_GAME) return true;
  return result === ActivityResult.SUCCESS;
}

function clampDuration(value: number | null | undefined, fallback: number): number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.min(86_400, Math.round(value)));
}

async function lockUser(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  if (typeof tx.$queryRaw !== "function") return;
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
}

/**
 * Returns the UTC-midnight date row that represents `date` in the user's
 * configured timezone. Falls back to UTC when settings cannot be read (for
 * example in lightweight unit-test transactions).
 */
export async function resolveActivityDate(
  tx: Prisma.TransactionClient,
  userId: string,
  date: Date,
): Promise<Date> {
  const findSettings = tx.userSettings?.findUnique;
  if (typeof findSettings !== "function") {
    return dateKeyToDateOnly(toLocalDateKey(date, "UTC"));
  }
  const settings = await findSettings({
    where: { userId },
    select: { timezone: true },
  });
  return dateKeyToDateOnly(
    toLocalDateKey(date, normalizeTimeZone(settings?.timezone)),
  );
}

async function syncStreakHistory(
  tx: Prisma.TransactionClient,
  userId: string,
  stats: StreakStats,
): Promise<void> {
  const existing = await tx.streakHistory.findMany({
    where: { userId },
    select: { id: true, startDate: true },
  });
  const wantedStarts = new Set(
    stats.ranges.map((range) => range.startDate),
  );
  for (const range of stats.ranges) {
    const startDate = dateKeyToDateOnly(range.startDate);
    const endDate = range.active ? null : dateKeyToDateOnly(range.endDate);
    await tx.streakHistory.upsert({
      where: { userId_startDate: { userId, startDate } },
      create: { userId, startDate, endDate, length: range.length },
      update: { endDate, length: range.length },
    });
  }
  const staleIds = existing
    .filter((row) => !wantedStarts.has(dateOnlyToKey(row.startDate)))
    .map((row) => row.id);
  if (staleIds.length > 0) {
    await tx.streakHistory.deleteMany({ where: { id: { in: staleIds } } });
  }
}

export async function recordActivityInTx(
  tx: Prisma.TransactionClient,
  input: RecordActivityInput,
): Promise<RecordActivityResult> {
  const occurredAt = input.occurredAt ?? new Date();
  const referenceNow = input.referenceNow ?? new Date();
  const userId = input.userId;

  // Serialize all activity mutations for a user so concurrent submissions can
  // never double-award XP or corrupt streak counters.
  await lockUser(tx, userId);

  if (!tx.userSettings || !tx.activityEvent || !tx.userStatistics) {
    return {
      duplicate: false,
      eventId: null,
      xpAwarded: 0,
      qualified: false,
      streak: { current: 0, longest: 0, ranges: [] },
      unlockedAchievements: [],
    };
  }

  const settings = await tx.userSettings.findUnique({
    where: { userId },
    select: { timezone: true, dailyGoalMinutes: true },
  });
  const timeZone = normalizeTimeZone(settings?.timezone);
  const dailyGoalMinutes = settings?.dailyGoalMinutes ?? 15;
  const dayKey = toLocalDateKey(occurredAt, timeZone);
  const todayKey = toLocalDateKey(referenceNow, timeZone);
  const localDate = dateKeyToDateOnly(dayKey);

  const eventKey = input.eventKey
    ? input.eventKey.replaceAll("{date}", dayKey).slice(0, 160)
    : null;
  if (eventKey) {
    const duplicate = await tx.activityEvent.findUnique({
      where: { userId_eventKey: { userId, eventKey } },
      select: { id: true, qualified: true, xpAwarded: true },
    });
    if (duplicate) {
      const current = await tx.userStatistics.findUnique({
        where: { userId },
        select: { currentStreak: true, longestStreak: true },
      });
      const ranges = await tx.streakHistory.findMany({
        where: { userId },
        orderBy: { startDate: "asc" },
        select: { startDate: true, endDate: true, length: true },
      });
      return {
        duplicate: true,
        eventId: duplicate.id,
        xpAwarded: 0,
        qualified: duplicate.qualified,
        streak: {
          current: current?.currentStreak ?? 0,
          longest: current?.longestStreak ?? 0,
          ranges: ranges.map((row) => ({
            startDate: dateOnlyToKey(row.startDate),
            endDate: dateOnlyToKey(row.endDate ?? row.startDate),
            length: row.length,
            active: row.endDate === null,
          })),
        },
        unlockedAchievements: [],
      };
    }
  }

  const activityModule = input.module ?? deriveModule(input.type);
  const qualified = input.qualified ?? defaultQualified(input.type, input.result);
  const durationSeconds = clampDuration(
    input.durationSeconds,
    defaultDurationSecondsForActivity(input.type),
  );
  const baseXp =
    input.xpEligible === false
      ? 0
      : Math.max(
          0,
          Math.round(
            xpAmountForActivity(input.type, activityModule, input.result) *
              xpMultiplierFor({ userId, type: input.type, dayKey }),
          ),
        );
  let xpKey: string | null = input.xpKey
    ? input.xpKey.replaceAll("{date}", dayKey).slice(0, 160)
    : null;
  let xpAwarded = baseXp;
  if (xpKey) {
    const used = await tx.activityEvent.findUnique({
      where: { userId_xpKey: { userId, xpKey } },
      select: { id: true },
    });
    if (used) {
      xpAwarded = 0;
      xpKey = null;
    }
  }

  let event;
  try {
    event = await tx.activityEvent.create({
      data: {
        userId,
        type: input.type,
        module: activityModule,
        result: input.result,
        occurredAt,
        localDate,
        durationSeconds,
        sourceId: input.sourceId?.slice(0, 80) ?? null,
        sourceLabel: input.sourceLabel?.slice(0, 160) ?? null,
        xpAwarded,
        qualified,
        eventKey,
        xpKey,
        metadata: input.metadata,
      },
      select: { id: true },
    });
  } catch (error) {
    if (
      eventKey &&
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      const existing = await tx.activityEvent.findUnique({
        where: { userId_eventKey: { userId, eventKey } },
        select: { id: true, qualified: true },
      });
      if (existing) {
        const current = await tx.userStatistics.findUnique({
          where: { userId },
          select: { currentStreak: true, longestStreak: true },
        });
        return {
          duplicate: true,
          eventId: existing.id,
          xpAwarded: 0,
          qualified: existing.qualified,
          streak: {
            current: current?.currentStreak ?? 0,
            longest: current?.longestStreak ?? 0,
            ranges: [],
          },
          unlockedAchievements: [],
        };
      }
    }
    throw error;
  }

  const minutes = qualified
    ? Math.max(1, Math.round(durationSeconds / 60))
    : 0;

  let priorDailyMinutes = 0;
  if (qualified) {
    const priorDaily = await tx.dailyActivity.findUnique({
      where: { userId_date: { userId, date: localDate } },
      select: { minutesStudied: true },
    });
    priorDailyMinutes = priorDaily?.minutesStudied ?? 0;
  }

  await tx.userStatistics.upsert({
    where: { userId },
    create: {
      userId,
      totalXp: xpAwarded,
      minutesStudied: minutes,
    },
    update: {
      ...(xpAwarded > 0 ? { totalXp: { increment: xpAwarded } } : {}),
      ...(minutes > 0 ? { minutesStudied: { increment: minutes } } : {}),
    },
  });

  await tx.dailyActivity.upsert({
    where: { userId_date: { userId, date: localDate } },
    create: {
      userId,
      date: localDate,
      xpEarned: xpAwarded,
      minutesStudied: minutes,
      qualified,
      activityCount: 1,
      ...(input.type === ActivityType.MULTIPLAYER_GAME && qualified
        ? { gamesPlayed: 1 }
        : {}),
    },
    update: {
      activityCount: { increment: 1 },
      ...(xpAwarded > 0 ? { xpEarned: { increment: xpAwarded } } : {}),
      ...(qualified ? { minutesStudied: { increment: minutes }, qualified: true } : {}),
      ...(input.type === ActivityType.MULTIPLAYER_GAME && qualified
        ? { gamesPlayed: { increment: 1 } }
        : {}),
    },
  });

  if (
    qualified &&
    dailyGoalMinutes > 0 &&
    priorDailyMinutes < dailyGoalMinutes &&
    priorDailyMinutes + minutes >= dailyGoalMinutes
  ) {
    await createNotificationInTx(tx, {
      userId,
      type: NotificationType.TRAINING_MILESTONE,
      title: "Daily training goal reached",
      body: `You reached your ${dailyGoalMinutes}-minute daily training goal. Great work — keep the momentum going.`,
      href: "/progress",
      metadata: { goalMinutes: dailyGoalMinutes },
    });
  }

  const qualifiedDates = await tx.activityEvent.findMany({
    where: { userId, qualified: true },
    distinct: ["localDate"],
    orderBy: { localDate: "asc" },
    select: { localDate: true },
  });
  const dayKeys = qualifiedDates.map((row) => dateOnlyToKey(row.localDate));
  const streak = calculateStreakStats(dayKeys, todayKey);

  await tx.userStatistics.update({
    where: { userId },
    data: {
      currentStreak: streak.current,
      longestStreak: streak.longest,
      ...(streak.longest > 0
        ? {
            lastActivityDate: dateKeyToDateOnly(
              dayKeys[dayKeys.length - 1] ?? dayKey,
            ),
          }
        : {}),
    },
  });
  await syncStreakHistory(tx, userId, streak);

  // Daily activity for missing historical days should still be qualified if
  // an event was recorded directly for that day (normal flow already upserted).
  const unlockedAchievements = qualified
    ? await evaluateAndUnlockAchievements(tx, userId, dayKey)
    : [];

  return {
    duplicate: false,
    eventId: event.id,
    xpAwarded,
    qualified,
    streak,
    unlockedAchievements,
  };
}

export async function recordActivity(
  input: RecordActivityInput,
): Promise<RecordActivityResult> {
  return prisma.$transaction(
    (tx) => recordActivityInTx(tx, input),
    PROGRESS_TX_OPTIONS,
  );
}

/** Server-side helper used by tests and diagnostics. */
export function activityDayKey(now: Date, timeZone: string): string {
  return toLocalDateKey(now, timeZone);
}

export type {
  ActivityModuleName,
  ActivityResultName,
  ActivityTypeName,
};
