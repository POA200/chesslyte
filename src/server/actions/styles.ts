"use server";

import { revalidatePath } from "next/cache";
import { Chess } from "chess.js";
import { z } from "zod";
import { ActivityResult, ActivityType, type Prisma } from "@/generated/prisma/client";
import { normalizeAcademySan, sanToUci } from "@/modules/academy/chess";
import { parseStyleAssessmentExercise } from "@/modules/chess-styles/content-parse";
import type { StyleExerciseFeedback } from "@/modules/chess-styles/types";
import {
  buildStyleProfileSummary,
} from "@/modules/chess-styles/assessment";
import { getStyleExerciseForAction } from "@/server/db/queries/styles";
import { recordAcademyAttempt } from "@/server/academy/attempts";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/client";
import {
  PROGRESS_TX_OPTIONS,
  recordActivityInTx,
} from "@/server/progress/activity";

type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

const UCI_MOVE = z
  .string()
  .trim()
  .regex(/^[a-h][1-8][a-h][1-8][qrbnQRBN]?$/, "Invalid move.");

const exerciseSchema = z.object({
  styleId: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(80),
  exerciseId: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(140),
  attemptToken: z.string().trim().uuid("Invalid attempt token."),
  move: UCI_MOVE,
  timeSeconds: z.number().min(0).max(86400).optional(),
});

const answerSchema = z.object({
  sessionId: z.string().trim().uuid("Invalid assessment session."),
  exerciseSlug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(160),
  choiceId: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(80),
});

function firstIssue(error: z.ZodError, fallback: string): string {
  return error.issues[0]?.message ?? fallback;
}

function revalidateStyles(styleId?: string) {
  revalidatePath("/learn/chess-styles");
  if (styleId) revalidatePath(`/learn/chess-styles/${styleId}`);
  revalidatePath("/learn/chess-styles/assessment");
  revalidatePath("/learn/chess-styles/profile");
  revalidatePath("/learn/progress");
  revalidatePath("/dashboard");
}

export async function submitStyleExerciseAction(input: {
  styleId: string;
  exerciseId: string;
  attemptToken: string;
  move: string;
  timeSeconds?: number;
}): Promise<ActionResult<StyleExerciseFeedback>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to practise chess styles." };
  const parsed = exerciseSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid exercise submission.") };
  }
  const { styleId, exerciseId, attemptToken, timeSeconds } = parsed.data;
  const found = await getStyleExerciseForAction(styleId, exerciseId);
  if (!found) return { ok: false, error: "Style exercise not found." };
  const { lessonId, style, exercise } = found;

  const moveMatch = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/i.exec(
    parsed.data.move.trim(),
  );
  if (!moveMatch) return { ok: false, error: "Invalid move." };
  const chess = new Chess(exercise.fen);
  let move;
  try {
    move = chess.move({
      from: moveMatch[1].toLowerCase(),
      to: moveMatch[2].toLowerCase(),
      promotion: moveMatch[3]?.toLowerCase(),
    });
  } catch {
    return { ok: false, error: "That move is not legal in this position." };
  }
  if (!move) return { ok: false, error: "That move is not legal in this position." };
  const playedSan = normalizeAcademySan(move.san);
  const playedUci = `${move.from}${move.to}${move.promotion ?? ""}`;

  const accepted = exercise.acceptedMoves.map((rawSan) => {
    const san = normalizeAcademySan(rawSan);
    return { san, uci: sanToUci(exercise.fen, san) };
  });
  const acceptedUcis = new Set(accepted.map((item) => item.uci));
  const correct = acceptedUcis.has(playedUci);

  await recordAcademyAttempt({
    userId: user.id,
    lessonId,
    attemptToken,
    kind: "style-best-move",
    success: correct,
    moves: {
      styleExerciseId: exercise.id,
      move: playedUci,
      san: playedSan,
    },
    timeSeconds: timeSeconds ?? null,
  });
  revalidateStyles(style.id);

  return {
    ok: true,
    data: {
      correct,
      matchedMove: playedSan,
      acceptedMoves: accepted.map((item) => item.san),
      message: correct
        ? `Correct — ${playedSan} fits the ${style.name.toLowerCase()} plan for this position.`
        : `Not this plan — you played ${playedSan}. Compare it with the accepted move and the candidate analysis.`,
      explanation: exercise.explanation,
      strategicConsequence: exercise.strategicConsequence,
      planPoints: exercise.planPoints,
      candidateMoves: exercise.candidateMoves.map((candidate) => ({
        ...candidate,
        explanation:
          normalizeAcademySan(candidate.san) === playedSan
            ? `Your move: ${candidate.explanation}`
            : candidate.explanation,
      })),
    },
  };
}

export async function startNewStyleAssessmentSessionAction(): Promise<
  ActionResult<{ sessionId: string }>
> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to take the assessment." };
  const session = await prisma.styleAssessmentSession.create({
    data: { userId: user.id },
    select: { id: true },
  });
  revalidateStyles();
  return { ok: true, data: { sessionId: session.id } };
}

export async function submitStyleAssessmentAnswerAction(input: {
  sessionId: string;
  exerciseSlug: string;
  choiceId: string;
}): Promise<
  ActionResult<{
    answered: number;
    total: number;
    completed: boolean;
    profile?: ReturnType<typeof buildStyleProfileSummary>;
  }>
> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to take the assessment." };
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: firstIssue(parsed.error, "Invalid assessment answer.") };
  }
  const { sessionId, exerciseSlug, choiceId } = parsed.data;

  const session = await prisma.styleAssessmentSession.findFirst({
    where: { id: sessionId, userId: user.id },
    select: { id: true, completedAt: true },
  });
  if (!session) return { ok: false, error: "Assessment session not found." };
  if (session.completedAt) {
    return {
      ok: false,
      error: "This assessment is already complete. Start a new assessment to change answers.",
    };
  }

  const publishedExercises = await prisma.styleAssessmentExercise.findMany({
    where: { isPublished: true },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: { id: true, slug: true, content: true },
  });
  const targetRow = publishedExercises.find(
    (exercise) => exercise.slug === exerciseSlug,
  );
  if (!targetRow) return { ok: false, error: "Assessment exercise not found." };
  const exercise = parseStyleAssessmentExercise(targetRow.content);
  const choice = exercise.choices.find((item) => item.id === choiceId);
  if (!choice) return { ok: false, error: "That answer choice is not available." };

  const weights: Record<string, number> = {};
  for (const [tendency, value] of Object.entries(choice.weights)) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
      weights[tendency] = value;
    }
  }
  if (Object.keys(weights).length === 0) {
    return { ok: false, error: "This answer choice has no valid weights." };
  }

  await prisma.styleAssessmentResponse.upsert({
    where: {
      sessionId_exerciseSlug: { sessionId: session.id, exerciseSlug },
    },
    create: {
      sessionId: session.id,
      exerciseId: targetRow.id,
      exerciseSlug,
      choiceId,
      weights: weights as Prisma.InputJsonValue,
    },
    update: {
      exerciseId: targetRow.id,
      choiceId,
      weights: weights as Prisma.InputJsonValue,
    },
  });

  const responses = await prisma.styleAssessmentResponse.findMany({
    where: { sessionId: session.id },
    select: { exerciseSlug: true, weights: true },
  });
  const responseBySlug = new Map(
    responses.map((response) => [response.exerciseSlug, response]),
  );
  const allAnswered = publishedExercises.every((exerciseRow) =>
    responseBySlug.has(exerciseRow.slug),
  );
  let completed = Boolean(session.completedAt);
  if (allAnswered && !session.completedAt) {
    const completedAt = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.styleAssessmentSession.update({
        where: { id: session.id },
        data: { completedAt },
      });
      await recordActivityInTx(tx, {
        userId: user.id,
        type: ActivityType.STYLE_ASSESSMENT,
        module: "CHESS_STYLES",
        result: ActivityResult.SUCCESS,
        occurredAt: completedAt,
        sourceId: session.id,
        sourceLabel: "Chess style assessment",
        eventKey: `style-assessment:${session.id}`,
        xpKey: `style-assessment:${session.id}`,
        metadata: { sessionId: session.id },
      });
    }, PROGRESS_TX_OPTIONS);
    completed = true;
  }

  const weightsList = publishedExercises
    .map((exerciseRow) => responseBySlug.get(exerciseRow.slug))
    .filter((response): response is NonNullable<typeof response> => Boolean(response))
    .map((response) => {
      const stored = response.weights;
      const parsedWeights: Record<string, number> = {};
      if (stored && typeof stored === "object" && !Array.isArray(stored)) {
        for (const [key, value] of Object.entries(stored)) {
          if (typeof value === "number" && Number.isFinite(value) && value > 0) {
            parsedWeights[key] = value;
          }
        }
      }
      return { weights: parsedWeights };
    });

  const profile = completed
    ? buildStyleProfileSummary(weightsList, publishedExercises.length)
    : undefined;
  revalidateStyles();
  return {
    ok: true,
    data: {
      answered: weightsList.length,
      total: publishedExercises.length,
      completed,
      profile,
    },
  };
}
