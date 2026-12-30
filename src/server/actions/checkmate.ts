"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  evaluateCheckmateMove,
  type CheckmateAttemptFeedback,
} from "@/modules/checkmate-patterns";
import { getCheckmatePatternForAction } from "@/server/db/queries/checkmate";
import { recordAcademyAttempt } from "@/server/academy/attempts";
import { getSessionUser } from "@/server/auth/session";

type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

const UCI_MOVE = z
  .string()
  .trim()
  .regex(/^[a-h][1-8][a-h][1-8][qrbnQRBN]?$/, "Invalid move.");

const submitMoveSchema = z.object({
  patternSlug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(140),
  exerciseId: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(160),
  attemptToken: z.string().trim().uuid("Invalid attempt token."),
  priorMoves: z.array(UCI_MOVE).max(40),
  move: UCI_MOVE,
  timeSeconds: z.number().min(0).max(86400).optional(),
});

const identifySchema = z.object({
  patternSlug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(140),
  exerciseId: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(160),
  attemptToken: z.string().trim().uuid("Invalid attempt token."),
  choicePatternSlug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(140),
  timeSeconds: z.number().min(0).max(86400).optional(),
});

function firstIssue(error: z.ZodError, fallback: string): string {
  return error.issues[0]?.message ?? fallback;
}

function normalizeUci(value: string): string {
  return value.trim().toLowerCase();
}

function revalidateCheckmate(slug?: string) {
  revalidatePath("/learn/checkmate-patterns");
  revalidatePath("/learn/checkmate-patterns/practice");
  if (slug) revalidatePath(`/learn/checkmate-patterns/${slug}`);
  revalidatePath("/learn/progress");
  revalidatePath("/dashboard");
}


export async function submitCheckmateMoveAction(input: {
  patternSlug: string;
  exerciseId: string;
  attemptToken: string;
  priorMoves: string[];
  move: string;
  timeSeconds?: number;
}): Promise<ActionResult<CheckmateAttemptFeedback>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to practise checkmate patterns." };
  const parsed = submitMoveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid move submission.") };
  }
  const { patternSlug, exerciseId, attemptToken, timeSeconds } = parsed.data;
  const priorMoves = parsed.data.priorMoves.map(normalizeUci);
  const move = normalizeUci(parsed.data.move);

  const found = await getCheckmatePatternForAction(patternSlug);
  if (!found) return { ok: false, error: "Checkmate pattern not found." };
  const exercise = found.pattern.practiceExercises.find(
    (item) => item.id === exerciseId,
  );
  if (!exercise) return { ok: false, error: "Exercise not found." };
  if (exercise.type === "identify-pattern") {
    return { ok: false, error: "Use the pattern-choice submission for this exercise." };
  }

  const evaluation = evaluateCheckmateMove(exercise, priorMoves, move);
  if (evaluation.kind === "invalid-prefix") {
    return {
      ok: false,
      error: "This attempt does not match a valid line. Reset the exercise and try again.",
    };
  }

  if (evaluation.kind === "wrong") {
    await recordAcademyAttempt({
      userId: user.id,
      lessonId: found.lessonId,
      attemptToken,
      kind: exercise.type,
      success: false,
      moves: {
        exerciseId,
        attemptedMove: evaluation.move,
        priorMoves,
      },
      timeSeconds: timeSeconds ?? null,
    });
    revalidateCheckmate(patternSlug);
    return {
      ok: true,
      data: {
        correct: false,
        message: "That is not the move from the verified mating line. Reset the exercise and try again.",
        exerciseId,
        complete: false,
      },
    };
  }

  if (evaluation.kind === "complete") {
    await recordAcademyAttempt({
      userId: user.id,
      lessonId: found.lessonId,
      attemptToken,
      kind: exercise.type,
      success: true,
      moves: {
        exerciseId,
        sequence: [...priorMoves, evaluation.move],
        solutionSan: evaluation.solutionSan,
      },
      timeSeconds: timeSeconds ?? null,
    });
    revalidateCheckmate(patternSlug);
    return {
      ok: true,
      data: {
        correct: true,
        complete: true,
        message:
          exercise.type === "attacking-sacrifice"
            ? `Correct: ${evaluation.played.san}. The attacking motif sequence is complete.`
            : `Correct: ${evaluation.played.san}. Checkmate!`,
        explanation: exercise.explanation,
        solutionSan: evaluation.solutionSan,
        matchedLine: evaluation.matchedLine,
        exerciseId,
      },
    };
  }

  return {
    ok: true,
    data: {
      correct: true,
      complete: false,
      message: `Correct: ${evaluation.played.san}. The defender replies ${evaluation.autoReply.san}.`,
      autoReply: {
        uci: evaluation.autoReply.uci,
        san: evaluation.autoReply.san,
      },
      exerciseId,
      matchedLine: evaluation.matchedLine,
    },
  };
}

export async function submitCheckmateIdentifyAction(input: {
  patternSlug: string;
  exerciseId: string;
  attemptToken: string;
  choicePatternSlug: string;
  timeSeconds?: number;
}): Promise<ActionResult<CheckmateAttemptFeedback>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to practise checkmate patterns." };
  const parsed = identifySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid pattern selection.") };
  }
  const { patternSlug, exerciseId, attemptToken, choicePatternSlug, timeSeconds } =
    parsed.data;
  const found = await getCheckmatePatternForAction(patternSlug);
  if (!found) return { ok: false, error: "Checkmate pattern not found." };
  const exercise = found.pattern.practiceExercises.find(
    (item) => item.id === exerciseId,
  );
  if (!exercise) return { ok: false, error: "Exercise not found." };
  if (exercise.type !== "identify-pattern") {
    return { ok: false, error: "This exercise uses move submission instead." };
  }

  const correct = choicePatternSlug === patternSlug;
  await recordAcademyAttempt({
    userId: user.id,
    lessonId: found.lessonId,
    attemptToken,
    kind: exercise.type,
    success: correct,
    moves: {
      exerciseId,
      selectedPatternSlug: choicePatternSlug,
    },
    timeSeconds: timeSeconds ?? null,
  });
  revalidateCheckmate(patternSlug);

  return {
    ok: true,
    data: {
      correct,
      complete: correct,
      message: correct
        ? `Correct — this is ${found.pattern.name}.`
        : "Not this pattern. Study the king's escape squares and the attacking pieces, then try again.",
      explanation: correct ? exercise.explanation : undefined,
      exerciseId,
    },
  };
}
