import "server-only";
import {
  ActivityModule,
  LessonStatus,
  TrainingModule,
} from "@/generated/prisma/client";
import {
  ACTIVITY_MODULE_LABELS,
  ACTIVITY_RESULT_LABELS,
  ACTIVITY_TYPE_LABELS,
  type ActivityModuleName,
  type ActivityResultName,
  type ActivityTypeName,
} from "@/modules/progress/types";
import { prisma } from "@/server/db/client";
import { ensureAchievementCatalog } from "@/server/progress/achievements";
import { getAcademyDashboardSummary } from "@/server/db/queries/academy";
import { getProgressOverview, type ProgressOverview } from "@/server/db/queries/progress";
import {
  getLeaderboardPositionSummary,
  type LeaderboardPositionSummary,
} from "@/server/leaderboards/queries";

export interface DashboardAchievementItem {
  slug: string;
  name: string;
  description: string;
  category: string;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface DashboardActivityItem {
  id: string;
  type: ActivityTypeName;
  module: ActivityModuleName;
  result: ActivityResultName;
  typeLabel: string;
  moduleLabel: string;
  resultLabel: string;
  sourceLabel: string | null;
  xpAwarded: number;
  durationSeconds: number | null;
  occurredAt: string;
}

export interface DashboardLessonItem {
  title: string;
  slug: string;
  module: TrainingModule;
  track: "middlegame" | "endgame";
  status: LessonStatus;
  mastery: number;
  href: string;
  updatedAt: string;
}

export interface LearningCompletionItem {
  module: TrainingModule;
  label: string;
  completed: number;
  total: number;
  percent: number;
}

export interface DashboardData {
  overview: ProgressOverview;
  academy: Awaited<ReturnType<typeof getAcademyDashboardSummary>>;
  leaderboard: LeaderboardPositionSummary;
  achievements: {
    unlockedCount: number;
    totalCount: number;
    recent: DashboardAchievementItem[];
  };
  recentActivity: DashboardActivityItem[];
  recentLessons: DashboardLessonItem[];
  learningCompletion: LearningCompletionItem[];
  trainingDistribution: Array<{ module: ActivityModuleName; label: string; count: number }>;
  puzzleAccuracy: {
    attempts: number;
    solvedAttempts: number;
    accuracy: number;
  };
  weeklyXp: number;
}

const MODULE_LABEL_OVERRIDES: Partial<Record<TrainingModule, string>> = {
  MIDDLEGAME: "Middlegame",
  ENDGAME: "Endgames",
  CHECKMATE_PATTERNS: "Checkmate patterns",
  CHESS_STYLES: "Chess styles",
  OPENINGS: "Openings",
  OPENING_TRAPS: "Opening traps",
  PRACTICE: "Practice",
};

function toActivityItem(row: {
  id: string;
  type: ActivityTypeName;
  module: ActivityModuleName;
  result: ActivityResultName;
  sourceLabel: string | null;
  xpAwarded: number;
  durationSeconds: number | null;
  occurredAt: Date;
}): DashboardActivityItem {
  return {
    id: row.id,
    type: row.type,
    module: row.module,
    result: row.result,
    typeLabel: ACTIVITY_TYPE_LABELS[row.type] ?? row.type,
    moduleLabel: ACTIVITY_MODULE_LABELS[row.module] ?? row.module,
    resultLabel: ACTIVITY_RESULT_LABELS[row.result] ?? row.result,
    sourceLabel: row.sourceLabel,
    xpAwarded: row.xpAwarded,
    durationSeconds: row.durationSeconds,
    occurredAt: row.occurredAt.toISOString(),
  };
}

export async function getDashboardData(userId: string): Promise<DashboardData> {
  await ensureAchievementCatalog();
  const [
    overview,
    academy,
    leaderboard,
    activeAchievements,
    unlockedAchievements,
    recentActivityRows,
    recentLessonRows,
    attemptTotals,
    completedAttemptCount,
    trainingGroups,
    lessonTotals,
    completedLessonRows,
  ] = await Promise.all([
    getProgressOverview(userId),
    getAcademyDashboardSummary(userId),
    getLeaderboardPositionSummary(userId),
    prisma.achievement.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        category: true,
      },
    }),
    prisma.userAchievement.findMany({
      where: { userId },
      select: { achievementId: true, unlockedAt: true },
    }),
    prisma.activityEvent.findMany({
      where: { userId },
      orderBy: { occurredAt: "desc" },
      take: 8,
      select: {
        id: true,
        type: true,
        module: true,
        result: true,
        sourceLabel: true,
        xpAwarded: true,
        durationSeconds: true,
        occurredAt: true,
      },
    }),
    prisma.lessonProgress.findMany({
      where: { userId },
      orderBy: { lastPracticedAt: "desc" },
      take: 5,
      select: {
        status: true,
        mastery: true,
        updatedAt: true,
        lesson: {
          select: { title: true, slug: true, module: true },
        },
      },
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
  ]);

  const unlockedMap = new Map(
    unlockedAchievements.map((row) => [row.achievementId, row.unlockedAt]),
  );
  const achievements: DashboardAchievementItem[] = activeAchievements.map((row) => ({
    slug: row.slug,
    name: row.name,
    description: row.description,
    category: row.category,
    unlocked: unlockedMap.has(row.id),
    unlockedAt: unlockedMap.get(row.id)?.toISOString() ?? null,
  }));
  const recentUnlocked = achievements
    .filter((item) => item.unlocked)
    .sort((a, b) => (b.unlockedAt ?? "").localeCompare(a.unlockedAt ?? ""));

  const completedByModule = new Map<TrainingModule, number>();
  for (const row of completedLessonRows) {
    const moduleKey = row.lesson.module;
    completedByModule.set(moduleKey, (completedByModule.get(moduleKey) ?? 0) + 1);
  }
  const learningCompletion: LearningCompletionItem[] = lessonTotals
    .map((row) => {
      const total = row._count._all;
      const completed = completedByModule.get(row.module) ?? 0;
      return {
        module: row.module,
        label: MODULE_LABEL_OVERRIDES[row.module] ?? row.module,
        completed,
        total,
        percent: total > 0 ? Math.round((completed / total) * 100) : 0,
      };
    })
    .sort((a, b) => b.percent - a.percent);

  const recentLessons: DashboardLessonItem[] = recentLessonRows
    .filter(
      (row) =>
        row.lesson.module === TrainingModule.MIDDLEGAME ||
        row.lesson.module === TrainingModule.ENDGAME,
    )
    .map((row) => {
      const track =
        row.lesson.module === TrainingModule.MIDDLEGAME ? "middlegame" : "endgame";
      return {
        title: row.lesson.title,
        slug: row.lesson.slug,
        module: row.lesson.module,
        track,
        status: row.status,
        mastery: row.mastery,
        href: `/learn/${track === "middlegame" ? "middlegame" : "endgames"}/${row.lesson.slug}`,
        updatedAt: row.updatedAt.toISOString(),
      };
    });

  const distributionMap = new Map<ActivityModule, number>();
  for (const group of trainingGroups) {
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
    overview,
    academy,
    leaderboard,
    achievements: {
      unlockedCount: unlockedAchievements.length,
      totalCount: activeAchievements.length,
      recent: recentUnlocked.slice(0, 4),
    },
    recentActivity: recentActivityRows.map(toActivityItem),
    recentLessons,
    learningCompletion,
    trainingDistribution,
    puzzleAccuracy: {
      attempts: attemptTotals,
      solvedAttempts: completedAttemptCount,
      accuracy:
        attemptTotals > 0
          ? Math.round((completedAttemptCount / attemptTotals) * 100)
          : 0,
    },
    weeklyXp: leaderboard.weeklyXp,
  };
}
