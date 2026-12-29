"use server";

import { revalidatePath } from "next/cache";
import { Chess } from "chess.js";
import { z } from "zod";
import {
  evaluateAcademyObjective,
  normalizeAcademySan,
  replayAcademyMoves,
  sanToUci,
} from "@/modules/academy/chess";
import type {
  AcademyBestMoveFeedback,
  AcademyCandidateVerdict,
  AcademyProgressSummary,
} from "@/modules/academy/types";
import { getAcademyLessonForAction } from "@/server/db/queries/academy";
import {
  recordAcademyAttempt,
  setAcademyLessonCompletion,
} from "@/server/academy/attempts";
import { getSessionUser } from "@/server/auth/session";

type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

const UUID = z.string().trim().uuid("Invalid identifier.");
const SAN_MOVE = z.string().trim().min(2).max(16);
const UCI_MOVE = z.string().trim().regex(/^[a-h][1-8][a-h][1-8][qrbn]?$/, "Invalid move.");
const TIME_SECONDS = z.number().min(0).max(86400).optional();
const MOVES = z.array(SAN_MOVE).max(240);

const bestMoveSchema = z.object({
  lessonId: UUID,
  attemptToken: UUID,
  move: UCI_MOVE,
  timeSeconds: TIME_SECONDS,
});

const engineDrillSchema = z.object({
  lessonId: UUID,
  attemptToken: UUID,
  moves: MOVES.min(1),
  timeSeconds: TIME_SECONDS,
});

const failureSchema = z.object({
  lessonId: UUID,
  attemptToken: UUID,
  moves: MOVES.optional(),
  timeSeconds: TIME_SECONDS,
});

const completionSchema = z.object({
  lessonId: UUID,
  completed: z.boolean(),
});

function firstIssue(error: z.ZodError, fallback: string): string {
  return error.issues[0]?.message ?? fallback;
}

function revalidateAcademy(track: "middlegame" | "endgame", slug: string) {
  const base = track === "middlegame" ? "/learn/middlegame" : "/learn/endgames";
  revalidatePath(base);
  revalidatePath(`${base}/${slug}`);
  revalidatePath(`${base}/${slug}/${track === "middlegame" ? "exercise" : "practice"}`);
  revalidatePath(`${base}/practice`);
  revalidatePath("/learn/progress");
  revalidatePath("/dashboard");
}

export async function submitAcademyBestMoveAction(input: {
  lessonId: string;
  attemptToken: string;
  move: string;
  timeSeconds?: number;
}): Promise<ActionResult<AcademyBestMoveFeedback>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to practise lessons." };
  const parsed = bestMoveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid move submission.") };
  }
  const lesson = await getAcademyLessonForAction(parsed.data.lessonId);
  if (!lesson) return { ok: false, error: "Lesson not found." };
  const exercise = lesson.content.exercise;
  if (exercise.kind !== "best-move") {
    return { ok: false, error: "This lesson uses an engine drill instead of a best-move exercise." };
  }

  const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(parsed.data.move);
  if (!match) return { ok: false, error: "Invalid move." };
  const chess = new Chess(exercise.fen);
  let move;
  try {
    move = chess.move({
      from: match[1],
      to: match[2],
      promotion: match[3],
    });
  } catch {
    return { ok: false, error: "That move is not legal in this position." };
  }
  if (!move) return { ok: false, error: "That move is not legal in this position." };
  const playedSan = normalizeAcademySan(move.san);
  const playedUci = `${move.from}${move.to}${move.promotion ?? ""}`;
  const fenAfter = chess.fen();

  const acceptedMoves = exercise.acceptedMoves.map((rawSan) => {
    const san = normalizeAcademySan(rawSan);
    const candidate = exercise.candidateMoves.find(
      (item) => normalizeAcademySan(item.san) === san,
    );
    return {
      san,
      uci: sanToUci(exercise.fen, san),
      verdict: (candidate?.verdict ?? "best") as AcademyCandidateVerdict,
      explanation: candidate?.explanation ?? "Accepted plan for this position.",
    };
  });
  const acceptedUcis = new Set(acceptedMoves.map((item) => item.uci));
  const computedCorrect = acceptedUcis.has(playedUci);
  const playedCandidate = exercise.candidateMoves.find(
    (item) => normalizeAcademySan(item.san) === playedSan,
  );

  let record;
  try {
    record = await recordAcademyAttempt({
      userId: user.id,
      lessonId: lesson.id,
      attemptToken: parsed.data.attemptToken,
      kind: "best-move",
      success: computedCorrect,
      moves: [{ san: playedSan, uci: playedUci }],
      timeSeconds: parsed.data.timeSeconds ?? null,
    });
  } catch (error) {
    console.error("Failed to save academy best-move attempt:", error);
    return {
      ok: false,
      error: "Could not save your attempt. Please try again.",
    };
  }

  const correct = record.success;
  const message = record.duplicate
    ? correct
      ? "This attempt was already recorded as correct."
      : "This attempt was already recorded. Try a new attempt."
    : correct
      ? "Correct — this move fits the lesson's plan."
      : "Not the plan — review the candidate moves and try again.";

  revalidateAcademy(lesson.track, lesson.slug);

  return {
    ok: true,
    data: {
      correct,
      playedSan,
      playedUci,
      fenAfter,
      evaluationKind: exercise.evaluationKind,
      acceptedMoves,
      candidateMoves: exercise.candidateMoves,
      planPoints: exercise.planPoints,
      explanation: correct
        ? exercise.explanation
        : (playedCandidate?.explanation ??
          "This move does not match the lesson's plan. Compare the candidate moves and the engine reference, then try again."),
      message,
      progress: record.progress,
      duplicate: record.duplicate,
    },
  };
}

export async function completeAcademyEngineDrillAction(input: {
  lessonId: string;
  attemptToken: string;
  moves: string[];
  timeSeconds?: number;
}): Promise<
  ActionResult<{
    reason: string;
    finalFen: string;
    plies: number;
    progress: AcademyProgressSummary;
    duplicate: boolean;
  }>
> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to practise endgames." };
  const parsed = engineDrillSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid drill result.") };
  }
  const lesson = await getAcademyLessonForAction(parsed.data.lessonId);
  if (!lesson) return { ok: false, error: "Lesson not found." };
  const exercise = lesson.content.exercise;
  if (exercise.kind !== "play-vs-engine") {
    return { ok: false, error: "This lesson does not use a play-vs-engine drill." };
  }

  let evaluation;
  try {
    evaluation = evaluateAcademyObjective(exercise, parsed.data.moves);
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? `The played moves are not legal: ${error.message}`
          : "The played moves are not legal.",
    };
  }
  if (!evaluation.achieved) {
    return {
      ok: false,
      error: evaluation.reason || "The drill objective has not been achieved yet.",
    };
  }

  let record;
  try {
    record = await recordAcademyAttempt({
      userId: user.id,
      lessonId: lesson.id,
      attemptToken: parsed.data.attemptToken,
      kind: "engine-play",
      success: true,
      moves: parsed.data.moves.map((san) => ({ san: normalizeAcademySan(san) })),
      timeSeconds: parsed.data.timeSeconds ?? null,
    });
  } catch (error) {
    console.error("Failed to save academy drill attempt:", error);
    return {
      ok: false,
      error: "Could not save your drill result. Please try again.",
    };
  }

  revalidateAcademy(lesson.track, lesson.slug);
  return {
    ok: true,
    data: {
      reason: evaluation.reason,
      finalFen: evaluation.finalFen,
      plies: evaluation.plies,
      progress: record.progress,
      duplicate: record.duplicate,
    },
  };
}

export async function recordAcademyFailureAction(input: {
  lessonId: string;
  attemptToken: string;
  moves?: string[];
  timeSeconds?: number;
}): Promise<ActionResult<{ progress: AcademyProgressSummary }>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to track practice." };
  const parsed = failureSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid practice result.") };
  }
  const lesson = await getAcademyLessonForAction(parsed.data.lessonId);
  if (!lesson) return { ok: false, error: "Lesson not found." };
  if (parsed.data.moves && parsed.data.moves.length > 0) {
    try {
      replayAcademyMoves(lesson.content.exercise.fen, parsed.data.moves);
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof Error
            ? `The played moves are not legal: ${error.message}`
            : "The played moves are not legal.",
      };
    }
  }
  try {
    const record = await recordAcademyAttempt({
      userId: user.id,
      lessonId: lesson.id,
      attemptToken: parsed.data.attemptToken,
      kind: lesson.content.exercise.kind === "play-vs-engine" ? "engine-play" : "best-move",
      success: false,
      moves: parsed.data.moves?.map((san) => ({ san: normalizeAcademySan(san) })) ?? null,
      timeSeconds: parsed.data.timeSeconds ?? null,
    });
    revalidateAcademy(lesson.track, lesson.slug);
    return { ok: true, data: { progress: record.progress } };
  } catch (error) {
    console.error("Failed to record academy failure:", error);
    return {
      ok: false,
      error: "Could not save your attempt. Please try again.",
    };
  }
}

export async function setAcademyLessonCompletedAction(input: {
  lessonId: string;
  completed: boolean;
}): Promise<ActionResult<{ progress: AcademyProgressSummary }>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to track progress." };
  const parsed = completionSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid lesson request.") };
  }
  const lesson = await getAcademyLessonForAction(parsed.data.lessonId);
  if (!lesson) return { ok: false, error: "Lesson not found." };
  try {
    const progress = await setAcademyLessonCompletion(
      user.id,
      lesson.id,
      parsed.data.completed,
    );
    revalidateAcademy(lesson.track, lesson.slug);
    return { ok: true, data: { progress } };
  } catch (error) {
    console.error("Failed to update academy completion:", error);
    return {
      ok: false,
      error: "Could not update lesson progress. Please try again.",
    };
  }
}
