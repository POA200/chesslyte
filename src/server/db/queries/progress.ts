import "server-only";
import { prisma } from "@/server/db/client";
import {
  calculateCurrentStreak,
  toUtcDateKey,
} from "@/modules/progress/streak";

export interface ProgressOverview {
  totalXp: number;
  currentStreak: number;
  puzzlesSolved: number;
  puzzlesAttempted: number;
  lessonsCompleted: number;
  gamesPlayed: number;
  minutesToday: number;
  minutesThisWeek: number;
  dailyGoalMinutes: number;
}

export async function getProgressOverview(
  userId: string,
): Promise<ProgressOverview> {
  const now = new Date();
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const weekStart = new Date(today);
  weekStart.setUTCDate(weekStart.getUTCDate() - 6);
  const streakWindowStart = new Date(today);
  streakWindowStart.setUTCDate(streakWindowStart.getUTCDate() - 365);

  const [statistics, settings, weekActivity, activeDays] = await Promise.all([
    prisma.userStatistics.findUnique({ where: { userId } }),
    prisma.userSettings.findUnique({ where: { userId } }),
    prisma.dailyActivity.findMany({
      where: { userId, date: { gte: weekStart, lte: today } },
      select: { date: true, minutesStudied: true },
    }),
    prisma.dailyActivity.findMany({
      where: {
        userId,
        date: { gte: streakWindowStart, lte: today },
        OR: [
          { minutesStudied: { gt: 0 } },
          { lessonsCompleted: { gt: 0 } },
          { puzzlesAttempted: { gt: 0 } },
          { gamesPlayed: { gt: 0 } },
        ],
      },
      select: { date: true },
    }),
  ]);

  const todayKey = toUtcDateKey(today);
  const minutesToday = weekActivity
    .filter((activity) => toUtcDateKey(activity.date) === todayKey)
    .reduce((total, activity) => total + activity.minutesStudied, 0);

  return {
    totalXp: statistics?.totalXp ?? 0,
    currentStreak: calculateCurrentStreak(
      activeDays.map((activity) => toUtcDateKey(activity.date)),
      now,
    ),
    puzzlesSolved: statistics?.puzzlesSolved ?? 0,
    puzzlesAttempted: statistics?.puzzlesAttempted ?? 0,
    lessonsCompleted: statistics?.lessonsCompleted ?? 0,
    gamesPlayed: statistics?.gamesPlayed ?? 0,
    minutesToday,
    minutesThisWeek: weekActivity.reduce(
      (total, activity) => total + activity.minutesStudied,
      0,
    ),
    dailyGoalMinutes: settings?.dailyGoalMinutes ?? 15,
  };
}
