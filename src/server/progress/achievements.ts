import "server-only";
import {
  ActivityResult,
  ActivityType,
  NotificationType,
  TrainingModule,
  type Prisma,
} from "@/generated/prisma/client";
import { achievements as ACHIEVEMENT_CATALOG } from "@/data/achievements";
import { isManualLessonEvent } from "@/modules/progress/types";
import { createNotificationInTx } from "@/server/notifications/service";
import { prisma } from "@/server/db/client";

type DbClient = Prisma.TransactionClient;

export interface UnlockedAchievement {
  slug: string;
  name: string;
  description: string;
  xpReward: number;
}

async function ensureAchievementDefinitions(tx: DbClient): Promise<void> {
  await tx.achievement.createMany({
    data: ACHIEVEMENT_CATALOG.map((item) => ({
      slug: item.slug,
      name: item.name,
      description: item.description,
      category: item.category,
      icon: item.icon,
      xpReward: item.xpReward,
      sortOrder: item.sortOrder,
      isActive: true,
    })),
    skipDuplicates: true,
  });
  const existing = await tx.achievement.findMany({
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      category: true,
      icon: true,
      xpReward: true,
      sortOrder: true,
      isActive: true,
    },
  });
  const bySlug = new Map(existing.map((row) => [row.slug, row]));
  for (const item of ACHIEVEMENT_CATALOG) {
    const row = bySlug.get(item.slug);
    if (!row) continue;
    const changed =
      row.name !== item.name ||
      row.description !== item.description ||
      row.category !== item.category ||
      row.icon !== item.icon ||
      row.xpReward !== item.xpReward ||
      row.sortOrder !== item.sortOrder ||
      !row.isActive;
    if (!changed) continue;
    await tx.achievement.update({
      where: { id: row.id },
      data: {
        name: item.name,
        description: item.description,
        category: item.category,
        icon: item.icon,
        xpReward: item.xpReward,
        sortOrder: item.sortOrder,
        isActive: true,
      },
    });
  }
  await tx.achievement.updateMany({
    where: {
      isActive: true,
      slug: { notIn: ACHIEVEMENT_CATALOG.map((item) => item.slug) },
    },
    data: { isActive: false },
  });
}

let catalogSyncPromise: Promise<void> | null = null;
let catalogSyncedAt = 0;
const CATALOG_SYNC_TTL_MS = 5 * 60 * 1000;

/**
 * Ensures the active achievement catalog in the database matches the code
 * catalog. Cached briefly so read-only pages do not issue sync queries on every
 * request while still repairing legacy rows after deployments.
 */
export async function ensureAchievementCatalog(): Promise<void> {
  const now = Date.now();
  if (catalogSyncedAt > 0 && now - catalogSyncedAt < CATALOG_SYNC_TTL_MS) {
    return;
  }
  if (!catalogSyncPromise) {
    catalogSyncPromise = (async () => {
      await ensureAchievementDefinitions(prisma as unknown as DbClient);
      catalogSyncedAt = Date.now();
    })().finally(() => {
      catalogSyncPromise = null;
    });
  }
  try {
    await catalogSyncPromise;
  } catch (error) {
    console.error("Failed to sync achievement catalog:", error);
  }
}

interface AchievementContext {
  puzzlesSolved: number;
  lessonsCompleted: number;
  longestStreak: number;
  gamesWon: number;
  endgameLessonsCompleted: number;
  learnedOpenings: number;
  checkmateExercisesSolved: number;
}

function conditionMet(slug: string, context: AchievementContext): boolean {
  switch (slug) {
    case "first-steps":
      return context.lessonsCompleted >= 1;
    case "first-puzzle":
      return context.puzzlesSolved >= 1;
    case "puzzles-10":
      return context.puzzlesSolved >= 10;
    case "puzzles-100":
      return context.puzzlesSolved >= 100;
    case "tactical-thinker":
      return context.puzzlesSolved >= 25;
    case "seven-day-streak":
      return context.longestStreak >= 7;
    case "thirty-day-streak":
      return context.longestStreak >= 30;
    case "opening-explorer":
      return context.learnedOpenings >= 1;
    case "endgame-specialist":
      return context.endgameLessonsCompleted >= 5;
    case "checkmate-hunter":
      return context.checkmateExercisesSolved >= 10;
    case "consistent-learner":
      return context.lessonsCompleted >= 10;
    case "first-multiplayer-win":
      return context.gamesWon >= 1;
    default:
      return false;
  }
}

export async function evaluateAndUnlockAchievements(
  tx: DbClient,
  userId: string,
  dayKey: string,
): Promise<UnlockedAchievement[]> {
  const catalogFresh =
    catalogSyncedAt > 0 && Date.now() - catalogSyncedAt < CATALOG_SYNC_TTL_MS;
  if (!catalogFresh) {
    await ensureAchievementDefinitions(tx);
    catalogSyncedAt = Date.now();
  }

  const [
    stats,
    existingRows,
    achievements,
    endgameLessonsCompleted,
    completedOpenings,
    practicedOpenings,
    checkmateSolvedRows,
  ] = await Promise.all([
    tx.userStatistics.findUnique({
      where: { userId },
      select: {
        puzzlesSolved: true,
        lessonsCompleted: true,
        longestStreak: true,
        gamesWon: true,
      },
    }),
    tx.userAchievement.findMany({
      where: { userId },
      select: { achievementId: true },
    }),
    tx.achievement.findMany({
      where: { isActive: true },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        xpReward: true,
        sortOrder: true,
      },
      orderBy: { sortOrder: "asc" },
    }),
    tx.lessonProgress.count({
      where: {
        userId,
        status: "COMPLETED",
        lesson: { module: TrainingModule.ENDGAME },
      },
    }),
    tx.openingProgress.count({ where: { userId, completed: true } }),
    tx.openingPracticeProgress.count({
      where: { userId, correct: { gt: 0 } },
    }),
    tx.activityEvent.findMany({
      where: {
        userId,
        type: ActivityType.CHECKMATE_EXERCISE,
        result: ActivityResult.SUCCESS,
        qualified: true,
      },
      distinct: ["sourceId"],
      select: { sourceId: true, eventKey: true },
    }),
  ]);

  if (!stats) return [];
  const unlockedIds = new Set(existingRows.map((row) => row.achievementId));
  const context: AchievementContext = {
    puzzlesSolved: stats.puzzlesSolved,
    lessonsCompleted: stats.lessonsCompleted,
    longestStreak: stats.longestStreak,
    gamesWon: stats.gamesWon,
    endgameLessonsCompleted,
    learnedOpenings: completedOpenings + practicedOpenings,
    checkmateExercisesSolved: checkmateSolvedRows.filter(
      (row) => row.sourceId && !isManualLessonEvent(row),
    ).length,
  };

  const unlocked: UnlockedAchievement[] = [];
  for (const achievement of achievements) {
    if (unlockedIds.has(achievement.id)) continue;
    if (!conditionMet(achievement.slug, context)) continue;

    const already = await tx.userAchievement.findUnique({
      where: {
        userId_achievementId: {
          userId,
          achievementId: achievement.id,
        },
      },
      select: { userId: true },
    });
    if (already) continue;

    await tx.userAchievement.create({
      data: { userId, achievementId: achievement.id },
    });
    if (achievement.xpReward > 0) {
      await tx.userStatistics.upsert({
        where: { userId },
        create: { userId, totalXp: achievement.xpReward },
        update: { totalXp: { increment: achievement.xpReward } },
      });
      await tx.dailyActivity.updateMany({
        where: { userId, date: new Date(`${dayKey}T00:00:00.000Z`) },
        data: { xpEarned: { increment: achievement.xpReward } },
      });
    }
    await createNotificationInTx(tx, {
      userId,
      type: NotificationType.ACHIEVEMENT,
      title: `Achievement unlocked: ${achievement.name}`,
      body: achievement.description,
      href: `/profile#achievements`,
      metadata: { slug: achievement.slug },
    });
    unlocked.push({
      slug: achievement.slug,
      name: achievement.name,
      description: achievement.description,
      xpReward: achievement.xpReward,
    });
  }
  return unlocked;
}
