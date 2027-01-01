import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { PuzzleMode } from "@/generated/prisma/enums";
import { ActivityResult, ActivityType } from "@/generated/prisma/client";
import { applyPuzzleRating } from "@/modules/puzzles/rating";
import type {
  PuzzleProgressSummary,
  PuzzleRatingSnapshot,
} from "@/modules/puzzles/types";
import { prisma } from "@/server/db/client";
import {
  PROGRESS_TX_OPTIONS,
  recordActivityInTx,
  resolveActivityDate,
} from "@/server/progress/activity";

export interface RecordPuzzleAttemptInput {
  userId: string;
  puzzleId: string;
  attemptToken: string;
  mode: PuzzleMode;
  solved: boolean;
  timeSpentSeconds: number | null;
  hintsUsed: number;
  movesPlayed: Prisma.InputJsonValue;
  sessionId?: string | null;
}

export interface RecordPuzzleAttemptResult {
  attemptId: string;
  duplicate: boolean;
  solved: boolean;
  rated: boolean;
  rating: PuzzleRatingSnapshot;
  progress: PuzzleProgressSummary;
}

function progressSummary(progress: {
  attempts: number;
  solved: boolean;
  solvedAttempts: number;
  hintsUsed: number;
  bestTimeSeconds: number | null;
  ratedAttempted: boolean;
} | null): PuzzleProgressSummary {
  return {
    attempts: progress?.attempts ?? 0,
    solved: progress?.solved ?? false,
    solvedAttempts: progress?.solvedAttempts ?? 0,
    hintsUsed: progress?.hintsUsed ?? 0,
    bestTimeSeconds: progress?.bestTimeSeconds ?? null,
    ratedAttempted: progress?.ratedAttempted ?? false,
  };
}

export async function recordPuzzleAttempt(
  input: RecordPuzzleAttemptInput,
): Promise<RecordPuzzleAttemptResult> {
  const timeSpent =
    input.timeSpentSeconds !== null && Number.isFinite(input.timeSpentSeconds)
      ? Math.max(0, Math.min(24 * 60 * 60, Math.round(input.timeSpentSeconds)))
      : null;
  const hintsUsed = Math.max(0, Math.min(100, Math.round(input.hintsUsed)));

  return prisma.$transaction(async (tx) => {
    const existingAttempt = await tx.puzzleAttempt.findUnique({
      where: { attemptToken: input.attemptToken },
    });
    if (existingAttempt) {
      if (
        existingAttempt.userId !== input.userId ||
        existingAttempt.puzzleId !== input.puzzleId
      ) {
        throw new Error("Attempt token does not match this puzzle.");
      }
      const [stats, progress] = await Promise.all([
        tx.userStatistics.findUnique({ where: { userId: input.userId } }),
        tx.puzzleProgress.findUnique({
          where: {
            userId_puzzleId: {
              userId: input.userId,
              puzzleId: input.puzzleId,
            },
          },
        }),
      ]);
      const currentRating = stats?.puzzleRating ?? 1200;
      const before = existingAttempt.ratingBefore ?? currentRating;
      const after = existingAttempt.ratingAfter ?? currentRating;
      return {
        attemptId: existingAttempt.id,
        duplicate: true,
        solved: existingAttempt.solved,
        rated: existingAttempt.rated,
        rating: {
          rating: currentRating,
          peakRating: stats?.puzzlePeakRating ?? currentRating,
          delta: existingAttempt.ratingDelta ?? 0,
          rated: existingAttempt.rated,
          before,
          after: existingAttempt.rated ? after : currentRating,
          reason: existingAttempt.rated
            ? "This rated attempt was already recorded."
            : "This attempt was already recorded; rating is unchanged.",
        },
        progress: progressSummary(progress),
      };
    }

    const puzzle = await tx.puzzle.findFirst({
      where: { id: input.puzzleId, isPublished: true },
      select: { id: true, rating: true },
    });
    if (!puzzle) throw new Error("Puzzle not found.");

    if (input.sessionId) {
      const session = await tx.puzzleSession.findFirst({
        where: { id: input.sessionId, userId: input.userId },
        select: { id: true },
      });
      if (!session) throw new Error("Puzzle session not found.");
    }

    const progress = await tx.puzzleProgress.findUnique({
      where: {
        userId_puzzleId: {
          userId: input.userId,
          puzzleId: input.puzzleId,
        },
      },
    });
    let stats = await tx.userStatistics.findUnique({
      where: { userId: input.userId },
    });
    if (!stats) {
      stats = await tx.userStatistics.create({
        data: { userId: input.userId },
      });
    }

    const isRatedMode = input.mode === "RATED";
    const firstRated = isRatedMode && !progress?.ratedAttempted;
    const firstSolve = input.solved && !progress?.solved;
    const now = new Date();

    let rating: PuzzleRatingSnapshot;
    if (firstRated) {
      const result = applyPuzzleRating({
        currentRating: stats.puzzleRating,
        peakRating: stats.puzzlePeakRating,
        puzzleRating: puzzle.rating,
        solved: input.solved,
        ratedAttempts: stats.puzzleRatedAttempts,
      });
      rating = {
        rating: result.rating,
        peakRating: result.peakRating,
        delta: result.delta,
        rated: true,
        before: result.before,
        after: result.after,
        reason:
          result.delta >= 0
            ? `Solved a ${puzzle.rating}-rated puzzle: +${result.delta} puzzle rating.`
            : `Missed a ${puzzle.rating}-rated puzzle: ${result.delta} puzzle rating.`,
      };
    } else {
      rating = {
        rating: stats.puzzleRating,
        peakRating: stats.puzzlePeakRating,
        delta: 0,
        rated: false,
        before: stats.puzzleRating,
        after: stats.puzzleRating,
        reason: isRatedMode
          ? "Replay — rating unchanged (only the first rated attempt per puzzle counts)."
          : `${input.mode.replace(/_/g, " ").toLowerCase()} mode is unrated; rating unchanged.`,
      };
    }

    const bestTime =
      input.solved && timeSpent !== null
        ? progress?.bestTimeSeconds !== null && progress?.bestTimeSeconds !== undefined
          ? Math.min(progress.bestTimeSeconds, timeSpent)
          : timeSpent
        : (progress?.bestTimeSeconds ?? null);

    const nextProgress = {
      attempts: (progress?.attempts ?? 0) + 1,
      solvedAttempts: (progress?.solvedAttempts ?? 0) + (input.solved ? 1 : 0),
      solved: Boolean(progress?.solved || input.solved),
      solvedAt: progress?.solvedAt ?? (input.solved ? now : null),
      lastAttemptedAt: now,
      lastSolved: input.solved,
      bestTimeSeconds: bestTime,
      totalTimeSeconds: (progress?.totalTimeSeconds ?? 0) + (timeSpent ?? 0),
      hintsUsed: (progress?.hintsUsed ?? 0) + hintsUsed,
      ratedAttempted: Boolean(progress?.ratedAttempted || isRatedMode),
      ratedSolved: Boolean(progress?.ratedSolved || (isRatedMode && input.solved)),
    };

    const updatedProgress = await tx.puzzleProgress.upsert({
      where: {
        userId_puzzleId: {
          userId: input.userId,
          puzzleId: input.puzzleId,
        },
      },
      create: {
        userId: input.userId,
        puzzleId: input.puzzleId,
        ...nextProgress,
      },
      update: nextProgress,
    });

    const attempt = await tx.puzzleAttempt.create({
      data: {
        userId: input.userId,
        puzzleId: input.puzzleId,
        attemptToken: input.attemptToken,
        mode: input.mode,
        solved: input.solved,
        timeSpentSeconds: timeSpent,
        hintsUsed,
        movesPlayed: input.movesPlayed,
        rated: firstRated,
        ratingBefore: firstRated ? rating.before : null,
        ratingAfter: firstRated ? rating.after : null,
        ratingDelta: firstRated ? rating.delta : null,
        sessionId: input.sessionId ?? null,
        attemptedAt: now,
      },
      select: { id: true },
    });

    await tx.userStatistics.update({
      where: { userId: input.userId },
      data: {
        puzzlesAttempted: { increment: 1 },
        ...(firstSolve ? { puzzlesSolved: { increment: 1 } } : {}),
        ...(firstRated
          ? {
              puzzleRating: rating.rating,
              puzzlePeakRating: rating.peakRating,
              puzzleRatedAttempts: { increment: 1 },
              ...(input.solved
                ? { puzzleRatedSolved: { increment: 1 } }
                : {}),
            }
          : {}),
      },
    });

    if (firstRated) {
      await tx.puzzleRatingHistory.create({
        data: {
          userId: input.userId,
          puzzleId: input.puzzleId,
          attemptId: attempt.id,
          rating: rating.rating,
          ratingBefore: rating.before,
          ratingChange: rating.delta,
          mode: "RATED",
          recordedAt: now,
        },
      });
    }

    const date = await resolveActivityDate(tx, input.userId, now);
    await tx.dailyActivity.upsert({
      where: { userId_date: { userId: input.userId, date } },
      create: {
        userId: input.userId,
        date,
        puzzlesAttempted: 1,
        puzzlesSolved: input.solved ? 1 : 0,
      },
      update: {
        puzzlesAttempted: { increment: 1 },
        ...(input.solved ? { puzzlesSolved: { increment: 1 } } : {}),
      },
    });

    const activityType =
      input.mode === "RUSH"
        ? ActivityType.PUZZLE_RUSH
        : input.mode === "SURVIVAL"
          ? ActivityType.PUZZLE_SURVIVAL
          : ActivityType.PUZZLE;
    const isTimedSession =
      activityType === ActivityType.PUZZLE_RUSH ||
      activityType === ActivityType.PUZZLE_SURVIVAL;
    await recordActivityInTx(tx, {
      userId: input.userId,
      type: activityType,
      module: "PUZZLES",
      result: input.solved ? ActivityResult.SUCCESS : ActivityResult.FAILURE,
      occurredAt: now,
      durationSeconds: timeSpent,
      sourceId: puzzle.id,
      sourceLabel: input.mode,
      eventKey: input.attemptToken,
      // Rush/Survival attempts are qualification-tracked by the completed
      // session row, so individual attempts must not double-count minutes or
      // award the session-completion XP amount.
      ...(isTimedSession ? { qualified: false, xpEligible: false } : {}),
      ...(input.solved && !isTimedSession
        ? { xpKey: `puzzle-solved:${puzzle.id}` }
        : {}),
      metadata: {
        mode: input.mode,
        firstSolve,
        rated: firstRated,
        ratingDelta: rating.delta,
        ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      },
    });

    return {
      attemptId: attempt.id,
      duplicate: false,
      solved: input.solved,
      rated: firstRated,
      rating,
      progress: progressSummary(updatedProgress),
    };
  }, PROGRESS_TX_OPTIONS);
}
