import "server-only";
import {
  ActivityResult,
  ActivityType,
  LessonStatus,
  TrainingModule,
  type ActivityModule,
} from "@/generated/prisma/client";
import {
  ACTIVITY_MODULE_LABELS,
  isManualLessonEvent,
  type ActivityModuleName,
} from "@/modules/progress/types";
import {
  addDaysToKey,
  dateKeyToDateOnly,
  dateOnlyToKey,
  normalizeTimeZone,
  toLocalDateKey,
} from "@/modules/progress/timezone";
import { prisma } from "@/server/db/client";
import { ensureAchievementCatalog } from "@/server/progress/achievements";
import type { DailyActivityPoint } from "@/server/db/queries/progress";

export interface PuzzleRatingPoint {
  rating: number;
  recordedAt: string;
}

export interface TrainingStatisticsData {
  timeZone: string;
  todayKey: string;
  totalXp: number;
  currentStreak: number;
  longestStreak: number;
  minutesStudied: number;
  puzzleRating: number;
  puzzlePeakRating: number;
  puzzlesSolved: number;
  puzzlesAttempted: number;
  gamesWon: number;
  gamesPlayed: number;
  dailyActivity: DailyActivityPoint[];
  ratingHistory: PuzzleRatingPoint[];
  puzzleAccuracy: { attempts: number; solvedAttempts: number; accuracy: number };
  trainingDistribution: Array<{ module: ActivityModuleName; label: string; count: number }>;
  learningCompletion: Array<{
    module: TrainingModule;
    label: string;
    completed: number;
    total: number;
    percent: number;
  }>;
  achievements: { unlocked: number; total: number };
  moduleHighlights: Array<{ label: string; value: string; href: string }>;
}

const MODULE_LABELS: Partial<Record<TrainingModule, string>> = {
  MIDDLEGAME: "Middlegame",
  ENDGAME: "Endgames",
  CHECKMATE_PATTERNS: "Checkmate patterns",
  CHESS_STYLES: "Chess styles",
};

export async function getTrainingStatisticsData(
  userId: string,
  now: Date = new Date(),
): Promise<TrainingStatisticsData> {
  await ensureAchievementCatalog();
  const [settings, stats] = await Promise.all([
    prisma.userSettings.findUnique({
      where: { userId },
      select: { timezone: true },
    }),
    prisma.userStatistics.findUnique({ where: { userId } }),
  ]);
  const timeZone = normalizeTimeZone(settings?.timezone);
  const todayKey = toLocalDateKey(now, timeZone);
  const startKey = addDaysToKey(todayKey, -29);
  const startDate = dateKeyToDateOnly(startKey);
  const endDate = dateKeyToDateOnly(todayKey);

  const [
    dailyRows,
    ratingRows,
    attemptCount,
    solvedAttemptCount,
    distributionGroups,
    lessonTotals,
    completedLessons,
    achievementTotal,
    achievementUnlocked,
    openingLines,
    trapCompletions,
    checkmateSolvedRows,
    assessments,
  ] = await Promise.all([
    prisma.dailyActivity.findMany({
      where: { userId, date: { gte: startDate, lte: endDate } },
      orderBy: { date: "asc" },
      select: {
        date: true,
        minutesStudied: true,
        xpEarned: true,
        activityCount: true,
        qualified: true,
      },
    }),
    prisma.puzzleRatingHistory.findMany({
      where: { userId },
      orderBy: { recordedAt: "asc" },
      take: 200,
      select: { rating: true, recordedAt: true },
    }),
    prisma.puzzleAttempt.count({ where: { userId } }),
    prisma.puzzleAttempt.count({ where: { userId, solved: true } }),
    prisma.activityEvent.groupBy({
      by: ["module"],
      where: { userId },
      _count: { _all: true },
    }),
    prisma.trainingLesson.groupBy({
      by: ["module"],
      where: {
        isPublished: true,
        module: {
          in: [
            TrainingModule.MIDDLEGAME,
            TrainingModule.ENDGAME,
            TrainingModule.CHECKMATE_PATTERNS,
            TrainingModule.CHESS_STYLES,
          ],
        },
      },
      _count: { _all: true },
    }),
    prisma.lessonProgress.findMany({
      where: { userId, status: LessonStatus.COMPLETED },
      select: { lesson: { select: { module: true } } },
    }),
    prisma.achievement.count({ where: { isActive: true } }),
    prisma.userAchievement.count({ where: { userId } }),
    prisma.openingPracticeProgress.count({
      where: { userId, correct: { gt: 0 } },
    }),
    prisma.trapProgress.count({
      where: {
        userId,
        OR: [
          { learnCompleted: true },
          { practiceCompleted: true },
          { defenseCompleted: true },
        ],
      },
    }),
    prisma.activityEvent.findMany({
      where: {
        userId,
        type: ActivityType.CHECKMATE_EXERCISE,
        result: ActivityResult.SUCCESS,
        qualified: true,
      },
      distinct: ["sourceId"],
      select: { sourceId: true, eventKey: true },
    }),
    prisma.styleAssessmentSession.count({
      where: { userId, completedAt: { not: null } },
    }),
  ]);

  const rowsByKey = new Map(dailyRows.map((row) => [dateOnlyToKey(row.date), row]));
  const dailyActivity: DailyActivityPoint[] = [];
  for (let offset = 29; offset >= 0; offset -= 1) {
    const dateKey = addDaysToKey(todayKey, -offset);
    const row = rowsByKey.get(dateKey);
    dailyActivity.push({
      dateKey,
      minutes: row?.minutesStudied ?? 0,
      xp: row?.xpEarned ?? 0,
      activities: row?.activityCount ?? 0,
      qualified: row?.qualified ?? false,
    });
  }

  const completedByModule = new Map<TrainingModule, number>();
  for (const row of completedLessons) {
    completedByModule.set(
      row.lesson.module,
      (completedByModule.get(row.lesson.module) ?? 0) + 1,
    );
  }
  const learningCompletion = lessonTotals
    .map((row) => {
      const total = row._count._all;
      const completed = completedByModule.get(row.module) ?? 0;
      return {
        module: row.module,
        label: MODULE_LABELS[row.module] ?? row.module,
        completed,
        total,
        percent: total > 0 ? Math.round((completed / total) * 100) : 0,
      };
    })
    .sort((a, b) => b.percent - a.percent);

  const distributionMap = new Map<ActivityModule, number>();
  for (const group of distributionGroups) {
    distributionMap.set(group.module, group._count._all);
  }
  const trainingDistribution = [...distributionMap.entries()]
    .map(([module, count]) => ({
      module: module as ActivityModuleName,
      label: ACTIVITY_MODULE_LABELS[module as ActivityModuleName] ?? module,
      count,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    timeZone,
    todayKey,
    totalXp: stats?.totalXp ?? 0,
    currentStreak: stats?.currentStreak ?? 0,
    longestStreak: stats?.longestStreak ?? 0,
    minutesStudied: stats?.minutesStudied ?? 0,
    puzzleRating: stats?.puzzleRating ?? 1200,
    puzzlePeakRating: stats?.puzzlePeakRating ?? 1200,
    puzzlesSolved: stats?.puzzlesSolved ?? 0,
    puzzlesAttempted: stats?.puzzlesAttempted ?? 0,
    gamesWon: stats?.gamesWon ?? 0,
    gamesPlayed: stats?.gamesPlayed ?? 0,
    dailyActivity,
    ratingHistory: ratingRows.map((row) => ({
      rating: row.rating,
      recordedAt: row.recordedAt.toISOString(),
    })),
    puzzleAccuracy: {
      attempts: attemptCount,
      solvedAttempts: solvedAttemptCount,
      accuracy:
        attemptCount > 0
          ? Math.round((solvedAttemptCount / attemptCount) * 100)
          : 0,
    },
    trainingDistribution,
    learningCompletion,
    achievements: { unlocked: achievementUnlocked, total: achievementTotal },
    moduleHighlights: [
      {
        label: "Opening lines practised",
        value: openingLines.toLocaleString(),
        href: "/learn/openings/practice",
      },
      {
        label: "Traps completed",
        value: trapCompletions.toLocaleString(),
        href: "/learn/traps",
      },
      {
        label: "Checkmate exercises solved",
        value: checkmateSolvedRows
          .filter((row) => row.sourceId && !isManualLessonEvent(row))
          .length.toLocaleString(),
        href: "/learn/checkmate-patterns/practice",
      },
      {
        label: "Style assessments completed",
        value: assessments.toLocaleString(),
        href: "/learn/chess-styles/assessment",
      },
    ],
  };
}
