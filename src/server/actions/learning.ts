"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type {
  LearningPersistenceSnapshot,
  StoredLearningProgress,
} from "@/modules/learning/types";
import { ActivityResult, ActivityType } from "@/generated/prisma/client";
import { getSessionUser } from "@/server/auth/session";
import { prisma } from "@/server/db/client";
import {
  PROGRESS_TX_OPTIONS,
  recordActivityInTx,
} from "@/server/progress/activity";

type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

const MODE = z.enum(["training", "practice", "mastery"]);

const snapshotSchema = z.object({
  lessonKey: z.string().trim().min(1).max(180),
  module: z.string().trim().min(1).max(40),
  mode: MODE,
  stepIndex: z.number().int().min(0).max(5000),
  completed: z.boolean(),
  score: z.number().int().min(0).max(100000),
  hintsUsed: z.number().int().min(0).max(500),
  mistakes: z.number().int().min(0).max(10000),
  timeSeconds: z.number().int().min(0).max(86400),
  stepsCompleted: z.number().int().min(0).max(5000),
  stepsTotal: z.number().int().min(0).max(5000),
  attempts: z.number().int().min(1).max(100000),
});

function serializeRow(row: {
  lessonKey: string;
  module: string;
  mode: string;
  stepIndex: number;
  completed: boolean;
  score: number;
  hintsUsed: number;
  mistakes: number;
  timeSeconds: number;
  stepsCompleted: number;
  stepsTotal: number;
  attempts: number;
  updatedAt: Date;
}): StoredLearningProgress {
  return {
    lessonKey: row.lessonKey,
    module: row.module,
    mode: (row.mode as LearningPersistenceSnapshot["mode"]) ?? "training",
    stepIndex: row.stepIndex,
    completed: row.completed,
    score: row.score,
    hintsUsed: row.hintsUsed,
    mistakes: row.mistakes,
    timeSeconds: row.timeSeconds,
    stepsCompleted: row.stepsCompleted,
    stepsTotal: row.stepsTotal,
    attempts: row.attempts,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function loadLearningProgressAction(input: {
  lessonKey: string;
}): Promise<ActionResult<{ records: StoredLearningProgress[] }>> {
  const user = await getSessionUser();
  if (!user) {
    return { ok: true, data: { records: [] } };
  }
  const parsed = z
    .object({ lessonKey: z.string().trim().min(1).max(180) })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid lesson key." };
  try {
    const rows = await prisma.learningProgress.findMany({
      where: { userId: user.id, lessonKey: parsed.data.lessonKey },
      orderBy: { updatedAt: "desc" },
    });
    return { ok: true, data: { records: rows.map(serializeRow) } };
  } catch (error) {
    console.error("Failed to load learning progress:", error);
    return { ok: false, error: "Could not load learning progress." };
  }
}

export async function saveLearningProgressAction(
  input: LearningPersistenceSnapshot,
): Promise<ActionResult<{ record: StoredLearningProgress }>> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "Please sign in to save progress." };
  const parsed = snapshotSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid learning progress.",
    };
  }
  const data = parsed.data;
  try {
    const saved = await prisma.$transaction(async (tx) => {
      const existing = await tx.learningProgress.findUnique({
        where: {
          userId_lessonKey_mode: {
            userId: user.id,
            lessonKey: data.lessonKey,
            mode: data.mode,
          },
        },
      });
      const preserveBest = Boolean(existing?.completed);
      const completed = Boolean(existing?.completed || data.completed);
      const nextStepIndex =
        preserveBest && !data.completed ? existing!.stepIndex : data.stepIndex;
      const nextScore = preserveBest
        ? Math.max(existing!.score, data.score)
        : data.score;
      const nextHints = preserveBest
        ? Math.min(existing!.hintsUsed, data.hintsUsed)
        : data.hintsUsed;
      const nextMistakes = preserveBest
        ? Math.min(existing!.mistakes, data.mistakes)
        : data.mistakes;
      const nextTime =
        preserveBest && existing!.timeSeconds > 0 && data.timeSeconds > 0
          ? Math.min(existing!.timeSeconds, data.timeSeconds)
          : data.timeSeconds;
      const nextStepsCompleted = preserveBest
        ? Math.max(existing!.stepsCompleted, data.stepsCompleted)
        : data.stepsCompleted;
      const savedRow = await tx.learningProgress.upsert({
        where: {
          userId_lessonKey_mode: {
            userId: user.id,
            lessonKey: data.lessonKey,
            mode: data.mode,
          },
        },
        create: {
          userId: user.id,
          lessonKey: data.lessonKey,
          module: data.module,
          mode: data.mode,
          stepIndex: data.stepIndex,
          completed: data.completed,
          score: data.score,
          hintsUsed: data.hintsUsed,
          mistakes: data.mistakes,
          timeSeconds: data.timeSeconds,
          stepsCompleted: data.stepsCompleted,
          stepsTotal: data.stepsTotal,
          attempts: data.attempts,
        },
        update: {
          module: data.module,
          stepIndex: nextStepIndex,
          completed,
          score: nextScore,
          hintsUsed: nextHints,
          mistakes: nextMistakes,
          timeSeconds: nextTime,
          stepsCompleted: nextStepsCompleted,
          stepsTotal: data.stepsTotal,
          attempts: Math.max(existing?.attempts ?? 1, data.attempts),
        },
      });
      const newlyCompleted = data.completed && !existing?.completed;
      const normalizedModule = data.module.toLowerCase();
      if (
        newlyCompleted &&
        (normalizedModule === "openings" ||
          normalizedModule === "checkmate-patterns")
      ) {
        const isOpening = normalizedModule === "openings";
        await recordActivityInTx(tx, {
          userId: user.id,
          type: isOpening
            ? ActivityType.OPENING_PRACTICE
            : ActivityType.CHECKMATE_EXERCISE,
          module: isOpening ? "OPENINGS" : "CHECKMATE_PATTERNS",
          result: ActivityResult.SUCCESS,
          durationSeconds: data.timeSeconds,
          sourceId: data.lessonKey.slice(0, 80),
          sourceLabel: data.lessonKey.slice(0, 160),
          eventKey: `learning:${data.lessonKey}:${data.mode}`,
          xpKey: `learning:${data.lessonKey}:${data.mode}`,
          metadata: {
            lessonKey: data.lessonKey,
            mode: data.mode,
            score: data.score,
            stepsCompleted: data.stepsCompleted,
            stepsTotal: data.stepsTotal,
          },
        });
      }
      return savedRow;
    }, PROGRESS_TX_OPTIONS);
    revalidatePath("/learn/progress");
    revalidatePath("/dashboard");
    revalidatePath("/profile");
    revalidatePath("/leaderboard");
    return { ok: true, data: { record: serializeRow(saved) } };
  } catch (error) {
    console.error("Failed to save learning progress:", error);
    return { ok: false, error: "Could not save learning progress." };
  }
}
