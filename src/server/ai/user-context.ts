import "server-only";
import { getPuzzleCategory } from "@/modules/puzzles/categories";
import type { AiContext, AiTask } from "@/modules/ai-assistant/types";
import { prisma } from "@/server/db/client";

const USER_LEVEL_TASKS: ReadonlySet<AiTask> = new Set([
  "chat",
  "explain-position",
  "explain-move",
  "explain-variation",
  "explain-opening",
  "explain-tactic",
  "explain-endgame",
  "training-recommendation",
]);

const MISTAKE_TASKS: ReadonlySet<AiTask> = new Set([
  "chat",
  "explain-tactic",
  "training-recommendation",
]);

export function trainingLevelFromRating(
  rating: number,
): "BEGINNER" | "INTERMEDIATE" | "ADVANCED" {
  if (rating < 1200) return "BEGINNER";
  if (rating < 1700) return "INTERMEDIATE";
  return "ADVANCED";
}

/**
 * Loads genuine per-user training context from the database so the AI never
 * relies on client-supplied user level or fabricated mistake history.
 */
export async function getUserAiContext(
  userId: string,
  task: AiTask,
): Promise<AiContext> {
  const needsLevel = USER_LEVEL_TASKS.has(task);
  const needsMistakes = MISTAKE_TASKS.has(task);
  if (!needsLevel && !needsMistakes) return {};

  const [statistics, failedAttempts] = await Promise.all([
    needsLevel
      ? prisma.userStatistics.findUnique({
          where: { userId },
          select: { puzzleRating: true },
        })
      : Promise.resolve(null),
    needsMistakes
      ? prisma.puzzleAttempt.findMany({
          where: { userId, solved: false },
          orderBy: { attemptedAt: "desc" },
          take: 25,
          select: {
            puzzle: {
              select: { categories: true, primaryCategory: true },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const context: AiContext = {};
  if (needsLevel) {
    context.userLevel = trainingLevelFromRating(statistics?.puzzleRating ?? 1200);
  }
  if (needsMistakes && failedAttempts.length > 0) {
    const labels: string[] = [];
    for (const attempt of failedAttempts) {
      const categoryId =
        attempt.puzzle.categories[0] ?? attempt.puzzle.primaryCategory;
      if (!categoryId) continue;
      const label = getPuzzleCategory(categoryId)?.label ?? categoryId;
      if (!labels.includes(label)) labels.push(label);
      if (labels.length >= 5) break;
    }
    if (labels.length > 0) context.previousMistakes = labels;
  }
  return context;
}
