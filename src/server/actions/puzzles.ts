"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActivityResult, ActivityType, Prisma } from "@/generated/prisma/client";
import { isPuzzleCategoryId } from "@/modules/puzzles/categories";
import {
  attemptModeToDb,
  type PuzzleAttemptMode,
  type PuzzleMoveSubmissionResult,
  type PuzzleProgressSummary,
  type PuzzleRatingSnapshot,
  type PuzzleSelectionResult,
  type PuzzleSolution,
  type PuzzleTrainingMode,
} from "@/modules/puzzles/types";
import {
  parseAcceptedLinesJson,
  replayUciLine,
} from "@/modules/puzzles/solution";
import {
  getPuzzleHint,
  normalizePuzzlePrefix,
  validatePuzzleMove,
} from "@/modules/puzzles/validator";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/client";
import {
  getPuzzleForAttempt,
  selectPuzzleForSession,
  solutionForPuzzleRow,
} from "@/server/db/queries/puzzles";
import { recordPuzzleAttempt } from "@/server/puzzles/attempts";
import {
  PROGRESS_TX_OPTIONS,
  recordActivityInTx,
} from "@/server/progress/activity";

type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

const UCI_PATTERN = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const UCI_MOVE = z.string().trim().regex(UCI_PATTERN, "Invalid move.");
const UUID = z.string().trim().uuid("Invalid identifier.");
const DIFFICULTY = z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]);
const TRAINING_MODE = z.enum([
  "rated",
  "casual",
  "theme",
  "daily",
  "custom",
  "mistake",
  "solved",
  "recommended",
]);
const ATTEMPT_MODE = z.enum([
  "rated",
  "casual",
  "theme",
  "daily",
  "custom",
  "mistake",
  "solved",
  "recommended",
  "rush",
  "survival",
]);

const nextPuzzleSchema = z.object({
  mode: TRAINING_MODE,
  theme: z.string().trim().max(60).optional().nullable(),
  difficulty: DIFFICULTY.optional().nullable(),
  ratingMin: z.number().int().min(0).max(4000).optional().nullable(),
  ratingMax: z.number().int().min(0).max(4000).optional().nullable(),
  puzzleId: UUID.optional().nullable(),
  excludeIds: z.array(UUID).max(400).optional(),
});

const movesArraySchema = z.array(UCI_MOVE).max(64);

const submitMoveSchema = z.object({
  puzzleId: UUID,
  attemptToken: UUID,
  mode: ATTEMPT_MODE,
  playedMoves: movesArraySchema,
  move: UCI_MOVE,
  timeSpentSeconds: z.number().min(0).max(86400).default(0),
  hintsUsed: z.number().int().min(0).max(100).default(0),
  sessionId: UUID.optional().nullable(),
  finalizeIncorrect: z.boolean().optional().default(false),
  wrongMoves: z.array(UCI_MOVE).max(200).optional(),
});

const revealSolutionSchema = z.object({
  puzzleId: UUID,
  attemptToken: UUID,
  mode: ATTEMPT_MODE,
  playedMoves: movesArraySchema,
  timeSpentSeconds: z.number().min(0).max(86400).default(0),
  hintsUsed: z.number().int().min(0).max(100).default(0),
  sessionId: UUID.optional().nullable(),
});

const hintSchema = z.object({
  puzzleId: UUID,
  playedMoves: movesArraySchema,
});

const finishSessionSchema = z.object({
  sessionId: UUID,
  score: z.number().int().min(0).max(100000),
  attempted: z.number().int().min(0).max(100000),
  solved: z.number().int().min(0).max(100000),
  bestStreak: z.number().int().min(0).max(100000),
  durationSeconds: z.number().int().min(0).max(86400),
});

async function getPuzzleActionUser() {
  return getSessionUser();
}

function firstIssue(error: z.ZodError, fallback: string): string {
  return error.issues[0]?.message ?? fallback;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export async function getNextPuzzleAction(input: {
  mode: PuzzleTrainingMode;
  theme?: string | null;
  difficulty?: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" | null;
  ratingMin?: number | null;
  ratingMax?: number | null;
  puzzleId?: string | null;
  excludeIds?: string[];
}): Promise<ActionResult<PuzzleSelectionResult>> {
  const user = await getPuzzleActionUser();
  if (!user) return { ok: false, error: "Please sign in to practise puzzles." };
  const parsed = nextPuzzleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid puzzle request.") };
  }
  const data = parsed.data;
  if (data.theme && !isPuzzleCategoryId(data.theme)) {
    return { ok: false, error: "Unknown puzzle theme." };
  }
  if (
    data.ratingMin !== undefined &&
    data.ratingMin !== null &&
    data.ratingMax !== undefined &&
    data.ratingMax !== null &&
    data.ratingMin > data.ratingMax
  ) {
    return { ok: false, error: "Minimum rating cannot be above maximum rating." };
  }
  try {
    const result = await selectPuzzleForSession({
      userId: user.id,
      mode: data.mode,
      filters: {
        theme: data.theme ?? null,
        difficulty: data.difficulty ?? null,
        ratingMin: data.ratingMin ?? null,
        ratingMax: data.ratingMax ?? null,
        puzzleId: data.puzzleId ?? null,
        excludeIds: data.excludeIds ?? [],
      },
    });
    return { ok: true, data: result };
  } catch (error) {
    console.error("Failed to select next puzzle:", error);
    return { ok: false, error: "Could not load the next puzzle. Please try again." };
  }
}

export async function getPuzzleHintAction(input: {
  puzzleId: string;
  playedMoves: string[];
}): Promise<
  ActionResult<{ uci: string; san: string; from: string; to: string }>
> {
  const user = await getPuzzleActionUser();
  if (!user) return { ok: false, error: "Please sign in to practise puzzles." };
  const parsed = hintSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid hint request.") };
  }
  const puzzle = await getPuzzleForAttempt(parsed.data.puzzleId);
  if (!puzzle) return { ok: false, error: "Puzzle not found." };
  const result = getPuzzleHint({
    puzzle: {
      fen: puzzle.fen,
      movesUci: puzzle.movesUci,
      acceptedLines: parseAcceptedLinesJson(puzzle.acceptedLines),
    },
    playedMoves: parsed.data.playedMoves,
  });
  if (!result.ok) return { ok: false, error: result.error };
  return { ok: true, data: result.data };
}

function jsonMoves(moves: string[], extra?: Record<string, unknown>): Prisma.InputJsonValue {
  return { moves, ...(extra ?? {}) } as unknown as Prisma.InputJsonValue;
}

export async function submitPuzzleMoveAction(input: {
  puzzleId: string;
  attemptToken: string;
  mode: PuzzleAttemptMode;
  playedMoves: string[];
  move: string;
  timeSpentSeconds: number;
  hintsUsed: number;
  sessionId?: string | null;
  finalizeIncorrect?: boolean;
  wrongMoves?: string[];
}): Promise<ActionResult<PuzzleMoveSubmissionResult>> {
  const user = await getPuzzleActionUser();
  if (!user) return { ok: false, error: "Please sign in to practise puzzles." };
  const parsed = submitMoveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid move submission.") };
  }
  const data = parsed.data;
  const puzzle = await getPuzzleForAttempt(data.puzzleId);
  if (!puzzle) return { ok: false, error: "Puzzle not found." };
  const acceptedLines = parseAcceptedLinesJson(puzzle.acceptedLines);
  const validation = validatePuzzleMove({
    puzzle: { fen: puzzle.fen, movesUci: puzzle.movesUci, acceptedLines },
    playedMoves: data.playedMoves,
    move: data.move,
    finalizeIncorrect: data.finalizeIncorrect,
  });
  if (!validation.ok) return { ok: false, error: validation.error };
  const outcome = validation.data;
  const dbMode = attemptModeToDb(data.mode);

  if (outcome.result === "incorrect" && outcome.retryable) {
    // Wrong moves are retryable by default: keep the board where it was and
    // do not finalize or record the attempt, so the groove stays hidden.
    return {
      ok: true,
      data: {
        result: "incorrect",
        retryable: true,
        userMove: outcome.userMove,
        fenAfterUser: outcome.fenAfterUser,
        fen: outcome.fen,
        lastMove: outcome.lastMove,
      },
    };
  }

  if (outcome.result === "incorrect") {
    const solution = solutionForPuzzleRow(puzzle);
    try {
      const recorded = await recordPuzzleAttempt({
        userId: user.id,
        puzzleId: puzzle.id,
        attemptToken: data.attemptToken,
        mode: dbMode,
        solved: false,
        timeSpentSeconds: data.timeSpentSeconds,
        hintsUsed: data.hintsUsed,
        movesPlayed: jsonMoves([...data.playedMoves, data.move], {
          wrongMove: data.move,
          wrongMoves: data.wrongMoves ?? [],
        }),
        sessionId: data.sessionId ?? null,
      });
      return {
        ok: true,
        data: {
          result: "incorrect",
          retryable: false,
          userMove: outcome.userMove,
          fenAfterUser: outcome.fenAfterUser,
          fen: outcome.fen,
          lastMove: outcome.lastMove,
          solution: solution ?? undefined,
          rating: recorded.rating,
          progress: recorded.progress,
          duplicate: recorded.duplicate,
        },
      };
    } catch (error) {
      console.error("Failed to record incorrect puzzle attempt:", error);
      return { ok: false, error: errorMessage(error, "Could not save the attempt.") };
    }
  }

  const solved = outcome.result === "solved";
  let solution: PuzzleSolution | undefined;
  let rating: PuzzleRatingSnapshot | undefined;
  let progress: PuzzleProgressSummary | undefined;
  let duplicate = false;

  if (solved) {
    solution = solutionForPuzzleRow(puzzle) ?? undefined;
    try {
      const recorded = await recordPuzzleAttempt({
        userId: user.id,
        puzzleId: puzzle.id,
        attemptToken: data.attemptToken,
        mode: dbMode,
        solved: true,
        timeSpentSeconds: data.timeSpentSeconds,
        hintsUsed: data.hintsUsed,
        movesPlayed: jsonMoves(outcome.history, {
          wrongMoves: data.wrongMoves ?? [],
        }),
        sessionId: data.sessionId ?? null,
      });
      rating = recorded.rating;
      progress = recorded.progress;
      duplicate = recorded.duplicate;
    } catch (error) {
      console.error("Failed to record solved puzzle attempt:", error);
      return { ok: false, error: errorMessage(error, "Could not save the attempt.") };
    }
  }

  return {
    ok: true,
    data: {
      result: outcome.result,
      retryable: false,
      userMove: outcome.userMove,
      ...(outcome.opponentReply ? { opponentReply: outcome.opponentReply } : {}),
      fenAfterUser: outcome.fenAfterUser,
      fen: outcome.fen,
      lastMove: outcome.lastMove,
      ...(solution ? { solution } : {}),
      ...(rating ? { rating } : {}),
      ...(progress ? { progress } : {}),
      duplicate,
    },
  };
}

export async function revealPuzzleSolutionAction(input: {
  puzzleId: string;
  attemptToken: string;
  mode: PuzzleAttemptMode;
  playedMoves: string[];
  timeSpentSeconds: number;
  hintsUsed: number;
  sessionId?: string | null;
}): Promise<
  ActionResult<{
    solution: PuzzleSolution;
    rating: PuzzleRatingSnapshot;
    progress: PuzzleProgressSummary;
    finalFen: string;
    finalMove: { from: string; to: string } | null;
    duplicate: boolean;
  }>
> {
  const user = await getPuzzleActionUser();
  if (!user) return { ok: false, error: "Please sign in to practise puzzles." };
  const parsed = revealSolutionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid request.") };
  }
  const data = parsed.data;
  const puzzle = await getPuzzleForAttempt(data.puzzleId);
  if (!puzzle) return { ok: false, error: "Puzzle not found." };
  const acceptedLines = parseAcceptedLinesJson(puzzle.acceptedLines);
  const prefixCheck = normalizePuzzlePrefix(
    { fen: puzzle.fen, movesUci: puzzle.movesUci, acceptedLines },
    data.playedMoves,
  );
  if (!prefixCheck.ok) return { ok: false, error: prefixCheck.error };
  const solution = solutionForPuzzleRow(puzzle);
  if (!solution) return { ok: false, error: "Could not load the solution." };
  try {
    const recorded = await recordPuzzleAttempt({
      userId: user.id,
      puzzleId: puzzle.id,
      attemptToken: data.attemptToken,
      mode: attemptModeToDb(data.mode),
      solved: false,
      timeSpentSeconds: data.timeSpentSeconds,
      hintsUsed: data.hintsUsed,
      movesPlayed: jsonMoves(prefixCheck.prefix, { revealed: true }),
      sessionId: data.sessionId ?? null,
    });
    const finalLine = replayUciLine(puzzle.fen, solution.mainLineUci);
    const finalMove = finalLine?.moves[finalLine.moves.length - 1] ?? null;
    return {
      ok: true,
      data: {
        solution,
        rating: recorded.rating,
        progress: recorded.progress,
        finalFen: solution.finalFen,
        finalMove: finalMove ? { from: finalMove.from, to: finalMove.to } : null,
        duplicate: recorded.duplicate,
      },
    };
  } catch (error) {
    console.error("Failed to reveal puzzle solution:", error);
    return { ok: false, error: errorMessage(error, "Could not save the attempt.") };
  }
}

export async function startPuzzleSessionAction(input: {
  mode: "rush" | "survival";
}): Promise<ActionResult<{ id: string; startedAt: string; rating: number; difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED" }>> {
  const user = await getPuzzleActionUser();
  if (!user) return { ok: false, error: "Please sign in to start a puzzle session." };
  const parsed = z.object({ mode: z.enum(["rush", "survival"]) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid session mode." };
  try {
    const [stats, settings] = await Promise.all([
      prisma.userStatistics.upsert({
        where: { userId: user.id },
        create: { userId: user.id },
        update: {},
      }),
      prisma.userSettings.upsert({
        where: { userId: user.id },
        create: { userId: user.id },
        update: {},
      }),
    ]);
    const session = await prisma.puzzleSession.create({
      data: {
        userId: user.id,
        mode: parsed.data.mode === "rush" ? "RUSH" : "SURVIVAL",
        startedAt: new Date(),
        ratingBefore: stats.puzzleRating,
        config: { difficulty: settings.puzzleDifficulty } as Prisma.InputJsonValue,
      },
      select: { id: true, startedAt: true },
    });
    return {
      ok: true,
      data: {
        id: session.id,
        startedAt: session.startedAt.toISOString(),
        rating: stats.puzzleRating,
        difficulty: settings.puzzleDifficulty,
      },
    };
  } catch (error) {
    console.error("Failed to start puzzle session:", error);
    return { ok: false, error: "Could not start the puzzle session." };
  }
}

export async function finishPuzzleSessionAction(input: {
  sessionId: string;
  score: number;
  attempted: number;
  solved: number;
  bestStreak: number;
  durationSeconds: number;
}): Promise<ActionResult> {
  const user = await getPuzzleActionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = finishSessionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid session summary." };
  try {
    // Session totals are derived from the server-recorded attempts and the
    // session's start time so a client cannot inflate scores, counts, or
    // training minutes.
    const result = await prisma.$transaction(async (tx) => {
      const session = await tx.puzzleSession.findFirst({
        where: { id: parsed.data.sessionId, userId: user.id },
        select: { id: true, mode: true, startedAt: true, endedAt: true },
      });
      if (!session) {
        return { ok: false as const, error: "Session not found." };
      }
      if (session.endedAt) {
        return { ok: true as const, mode: session.mode };
      }
      const attempts = await tx.puzzleAttempt.findMany({
        where: { sessionId: session.id, userId: user.id },
        orderBy: { attemptedAt: "asc" },
        select: { solved: true },
      });
      const attempted = attempts.length;
      let solved = 0;
      let bestStreak = 0;
      let streak = 0;
      for (const attempt of attempts) {
        if (attempt.solved) {
          solved += 1;
          streak += 1;
          if (streak > bestStreak) bestStreak = streak;
        } else {
          streak = 0;
        }
      }
      const now = new Date();
      const elapsedSeconds = Math.max(
        0,
        Math.round((now.getTime() - session.startedAt.getTime()) / 1000),
      );
      const durationSeconds =
        session.mode === "RUSH"
          ? Math.min(elapsedSeconds, 180)
          : Math.min(elapsedSeconds, 86_400);
      const stats = await tx.userStatistics.findUnique({
        where: { userId: user.id },
        select: { puzzleRating: true },
      });
      const updated = await tx.puzzleSession.updateMany({
        where: { id: session.id, userId: user.id, endedAt: null },
        data: {
          endedAt: now,
          durationSeconds,
          score: solved,
          attempted,
          solved,
          bestStreak,
          ratingAfter: stats?.puzzleRating ?? null,
        },
      });
      if (updated.count === 0) {
        return { ok: true as const, mode: session.mode };
      }
      const qualifiedSession = attempted > 0;
      await recordActivityInTx(tx, {
        userId: user.id,
        type:
          session.mode === "RUSH"
            ? ActivityType.PUZZLE_RUSH
            : ActivityType.PUZZLE_SURVIVAL,
        module: "PUZZLES",
        result: qualifiedSession
          ? ActivityResult.SUCCESS
          : ActivityResult.FAILURE,
        durationSeconds,
        sourceId: session.id,
        sourceLabel: session.mode,
        eventKey: `puzzle-session:${session.id}`,
        ...(qualifiedSession
          ? { xpKey: `puzzle-session:${session.id}` }
          : {}),
        metadata: {
          mode: session.mode,
          score: solved,
          attempted,
          solved,
          bestStreak,
        },
      });
      return { ok: true as const, mode: session.mode };
    }, PROGRESS_TX_OPTIONS);
    if (!result.ok) return { ok: false, error: result.error };
    revalidatePath("/puzzles/history");
    revalidatePath(result.mode === "RUSH" ? "/puzzles/rush" : "/puzzles/survival");
    revalidatePath("/dashboard");
    revalidatePath("/profile");
    revalidatePath("/leaderboard");
    return { ok: true };
  } catch (error) {
    console.error("Failed to finish puzzle session:", error);
    return { ok: false, error: "Could not save the puzzle session." };
  }
}

export async function setPuzzleDifficultyPreferenceAction(input: {
  difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
}): Promise<ActionResult> {
  const user = await getPuzzleActionUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const parsed = z.object({ difficulty: DIFFICULTY }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid difficulty preference." };
  try {
    await prisma.userSettings.upsert({
      where: { userId: user.id },
      create: { userId: user.id, puzzleDifficulty: parsed.data.difficulty },
      update: { puzzleDifficulty: parsed.data.difficulty },
    });
    revalidatePath("/puzzles");
    revalidatePath("/puzzles/train");
    return { ok: true };
  } catch (error) {
    console.error("Failed to update puzzle difficulty:", error);
    return { ok: false, error: "Could not save the difficulty preference." };
  }
}

