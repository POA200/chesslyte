import "server-only";
import { prisma } from "@/server/db/client";
import { calculateStreakStats } from "@/modules/progress/streak";
import {
  addDaysToKey,
  dateKeyToDateOnly,
  dateOnlyToKey,
  normalizeTimeZone,
  toLocalDateKey,
} from "@/modules/progress/timezone";

export interface DailyActivityPoint {
  dateKey: string;
  minutes: number;
  xp: number;
  activities: number;
  qualified: boolean;
}

export interface ProgressOverview {
  totalXp: number;
  currentStreak: number;
  longestStreak: number;
  puzzlesSolved: number;
  puzzlesAttempted: number;
  lessonsCompleted: number;
  gamesPlayed: number;
  gamesWon: number;
  puzzleRating: number;
  minutesToday: number;
  minutesThisWeek: number;
  dailyGoalMinutes: number;
  timeZone: string;
  todayKey: string;
  weeklyActivity: DailyActivityPoint[];
}

export async function getProgressOverview(
  userId: string,
  now: Date = new Date(),
): Promise<ProgressOverview> {
  const [statistics, settings] = await Promise.all([
    prisma.userStatistics.findUnique({ where: { userId } }),
    prisma.userSettings.findUnique({ where: { userId } }),
  ]);
  const timeZone = normalizeTimeZone(settings?.timezone);
  const todayKey = toLocalDateKey(now, timeZone);
  const weekKeys = Array.from({ length: 7 }, (_, index) =>
    addDaysToKey(todayKey, index - 6),
  );
  const weekStartKey = weekKeys[0]!;
  const startDate = dateKeyToDateOnly(weekStartKey);
  const endDate = dateKeyToDateOnly(todayKey);

  const [weekActivity, qualifiedEvents] = await Promise.all([
    prisma.dailyActivity.findMany({
      where: { userId, date: { gte: startDate, lte: endDate } },
      select: {
        date: true,
        minutesStudied: true,
        xpEarned: true,
        activityCount: true,
        qualified: true,
      },
    }),
    prisma.activityEvent.findMany({
      where: {
        userId,
        qualified: true,
        occurredAt: { gte: new Date(now.getTime() - 370 * 86_400_000) },
      },
      distinct: ["localDate"],
      orderBy: { localDate: "asc" },
      select: { localDate: true },
    }),
  ]);

  const activityByKey = new Map(
    weekActivity.map((row) => [dateOnlyToKey(row.date), row]),
  );
  const weeklyActivity: DailyActivityPoint[] = weekKeys.map((dateKey) => {
    const row = activityByKey.get(dateKey);
    return {
      dateKey,
      minutes: row?.minutesStudied ?? 0,
      xp: row?.xpEarned ?? 0,
      activities: row?.activityCount ?? 0,
      qualified: row?.qualified ?? false,
    };
  });
  const todayActivity = activityByKey.get(todayKey);

  let streakKeys = qualifiedEvents.map((row) => dateOnlyToKey(row.localDate));
  if (streakKeys.length === 0) {
    // Backwards compatibility for accounts whose pre-M09 daily activity was
    // recorded before the centralized activity log existed.
    const legacyRows = await prisma.dailyActivity.findMany({
      where: {
        userId,
        date: { gte: new Date(now.getTime() - 370 * 86_400_000) },
        OR: [
          { minutesStudied: { gt: 0 } },
          { lessonsCompleted: { gt: 0 } },
          { puzzlesAttempted: { gt: 0 } },
          { gamesPlayed: { gt: 0 } },
        ],
      },
      orderBy: { date: "asc" },
      select: { date: true },
    });
    streakKeys = legacyRows.map((row) => dateOnlyToKey(row.date));
  }
  const streakStats = calculateStreakStats(streakKeys, todayKey);
  const hasLoggedQualifiedEvents = qualifiedEvents.length > 0;

  return {
    totalXp: statistics?.totalXp ?? 0,
    currentStreak: hasLoggedQualifiedEvents
      ? streakStats.current
      : (statistics?.currentStreak ?? 0),
    longestStreak: Math.max(
      statistics?.longestStreak ?? 0,
      streakStats.longest,
    ),
    puzzlesSolved: statistics?.puzzlesSolved ?? 0,
    puzzlesAttempted: statistics?.puzzlesAttempted ?? 0,
    lessonsCompleted: statistics?.lessonsCompleted ?? 0,
    gamesPlayed: statistics?.gamesPlayed ?? 0,
    gamesWon: statistics?.gamesWon ?? 0,
    puzzleRating: statistics?.puzzleRating ?? 1200,
    minutesToday: todayActivity?.minutesStudied ?? 0,
    minutesThisWeek: weekActivity.reduce(
      (total, activity) => total + activity.minutesStudied,
      0,
    ),
    dailyGoalMinutes: settings?.dailyGoalMinutes ?? 15,
    timeZone,
    todayKey,
    weeklyActivity,
  };
}
