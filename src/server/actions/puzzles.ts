"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { isPuzzleCategoryId } from "@/modules/puzzles/categories";
import {
  attemptModeToDb,
  type PuzzleAttemptMode,
  type PuzzleLineMove,
  type PuzzleMoveSubmissionResult,
  type PuzzleProgressSummary,
  type PuzzleRatingSnapshot,
  type PuzzleSelectionResult,
  type PuzzleSolution,
  type PuzzleTrainingMode,
} from "@/modules/puzzles/types";
import {
  buildPuzzleLineSet,
  matchingLinesForMove,
  matchingLinesForPrefix,
  moveToLineMove,
  parseAcceptedLinesJson,
  replayUciLine,
} from "@/modules/puzzles/solution";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/client";
import {
  getPuzzleForAttempt,
  selectPuzzleForSession,
  solutionForPuzzleRow,
} from "@/server/db/queries/puzzles";
import { recordPuzzleAttempt } from "@/server/puzzles/attempts";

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
  const lineSet = buildPuzzleLineSet(
    puzzle.fen,
    puzzle.movesUci,
    parseAcceptedLinesJson(puzzle.acceptedLines),
  );
  if (!lineSet) return { ok: false, error: "This puzzle has invalid solution data." };
  const prefix = parsed.data.playedMoves;
  if (prefix.length % 2 !== 0) {
    return { ok: false, error: "Wait for the opponent's reply before requesting a hint." };
  }
  const matching = matchingLinesForPrefix(lineSet.linesUci, prefix);
  if (matching.length === 0) {
    return { ok: false, error: "This puzzle state is out of sync. Restart the puzzle." };
  }
  const line = matching[0];
  const nextUci = line[prefix.length];
  if (!nextUci) return { ok: false, error: "This puzzle is already complete." };
  const replay = replayUciLine(puzzle.fen, line.slice(0, prefix.length + 1));
  const move = replay?.moves[replay.moves.length - 1];
  if (!move) return { ok: false, error: "Could not calculate the hint." };
  return {
    ok: true,
    data: { uci: move.uci, san: move.san, from: move.from, to: move.to },
  };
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
  const lineSet = buildPuzzleLineSet(puzzle.fen, puzzle.movesUci, acceptedLines);
  if (!lineSet) return { ok: false, error: "This puzzle has invalid solution data." };

  const prefix = data.playedMoves;
  if (prefix.length % 2 !== 0) {
    return { ok: false, error: "Wait for the opponent's reply." };
  }
  const prefixMatches = matchingLinesForPrefix(lineSet.linesUci, prefix);
  if (prefixMatches.length === 0) {
    return { ok: false, error: "This puzzle state is out of sync. Restart the puzzle." };
  }
  const replayPrefix = replayUciLine(puzzle.fen, prefix);
  if (!replayPrefix) {
    return { ok: false, error: "This puzzle state is out of sync. Restart the puzzle." };
  }
  const currentFen = replayPrefix.finalFen;
  const currentMove = moveToLineMove(currentFen, data.move);
  if (!currentMove) return { ok: false, error: "That move is not legal in this position." };

  const matchingMoveLines = matchingLinesForMove(lineSet.linesUci, prefix, data.move);
  const dbMode = attemptModeToDb(data.mode);

  if (matchingMoveLines.length === 0) {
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
        movesPlayed: jsonMoves([...prefix, data.move], { wrongMove: data.move }),
        sessionId: data.sessionId ?? null,
      });
      return {
        ok: true,
        data: {
          result: "incorrect",
          userMove: currentMove,
          fenAfterUser: currentFen,
          fen: currentFen,
          lastMove: { from: currentMove.from, to: currentMove.to },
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

  const line = matchingMoveLines[0];
  const historyAfterUser = [...prefix, data.move];
  const replayAfterUser = replayUciLine(puzzle.fen, historyAfterUser);
  const userMove = replayAfterUser?.moves[replayAfterUser.moves.length - 1];
  if (!userMove) return { ok: false, error: "Could not apply the move." };

  let opponentReply: PuzzleLineMove | undefined;
  let finalHistory = historyAfterUser;
  let finalFen = userMove.fenAfter;
  let lastMove = { from: userMove.from, to: userMove.to };

  if (historyAfterUser.length < line.length) {
    const opponentUci = line[historyAfterUser.length];
    finalHistory = [...historyAfterUser, opponentUci];
    const replayFinal = replayUciLine(puzzle.fen, finalHistory);
    if (!replayFinal || replayFinal.moves.length !== finalHistory.length) {
      return { ok: false, error: "Could not apply the opponent's reply." };
    }
    opponentReply = replayFinal.moves[replayFinal.moves.length - 1];
    finalFen = replayFinal.finalFen;
    lastMove = { from: opponentReply.from, to: opponentReply.to };
  }

  const solved = finalHistory.length >= line.length;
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
        movesPlayed: jsonMoves(finalHistory),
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
      result: solved ? "solved" : "correct",
      userMove,
      ...(opponentReply ? { opponentReply } : {}),
      fenAfterUser: userMove.fenAfter,
      fen: finalFen,
      lastMove,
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
  const lineSet = buildPuzzleLineSet(puzzle.fen, puzzle.movesUci, acceptedLines);
  if (!lineSet) return { ok: false, error: "This puzzle has invalid solution data." };
  if (matchingLinesForPrefix(lineSet.linesUci, data.playedMoves).length === 0) {
    return { ok: false, error: "This puzzle state is out of sync. Restart the puzzle." };
  }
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
      movesPlayed: jsonMoves(data.playedMoves, { revealed: true }),
      sessionId: data.sessionId ?? null,
    });
    const finalMove = lineSet.mainLineMoves[lineSet.mainLineMoves.length - 1];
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
    const session = await prisma.puzzleSession.findFirst({
      where: { id: parsed.data.sessionId, userId: user.id },
      select: { id: true, mode: true },
    });
    if (!session) return { ok: false, error: "Session not found." };
    const stats = await prisma.userStatistics.findUnique({
      where: { userId: user.id },
      select: { puzzleRating: true },
    });
    await prisma.puzzleSession.update({
      where: { id: session.id },
      data: {
        endedAt: new Date(),
        durationSeconds: parsed.data.durationSeconds,
        score: parsed.data.score,
        attempted: parsed.data.attempted,
        solved: parsed.data.solved,
        bestStreak: parsed.data.bestStreak,
        ratingAfter: stats?.puzzleRating ?? null,
      },
    });
    revalidatePath("/puzzles/history");
    revalidatePath(session.mode === "RUSH" ? "/puzzles/rush" : "/puzzles/survival");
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

