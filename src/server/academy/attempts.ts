import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { applyAcademyAttempt } from "@/modules/academy/progress";
import type { AcademyProgressSummary } from "@/modules/academy/types";
import { prisma } from "@/server/db/client";
import {
  serializeAcademyProgress,
  type AcademyProgressRow,
} from "./progress";

export interface RecordAcademyAttemptInput {
  userId: string;
  lessonId: string;
  attemptToken: string;
  kind: string;
  success: boolean;
  moves?: Array<{ san: string; uci?: string }> | null;
  timeSeconds?: number | null;
}

export interface RecordAcademyAttemptResult {
  attemptId: string;
  duplicate: boolean;
  success: boolean;
  progress: AcademyProgressSummary;
}

function utcDateOnly(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

function timeValue(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }
  return Math.max(0, Math.min(24 * 60 * 60, Math.round(value)));
}

async function applyCompletionStats(
  tx: Prisma.TransactionClient,
  userId: string,
  now: Date,
  firstCompletion: boolean,
): Promise<void> {
  if (!firstCompletion) return;
  await tx.userStatistics.upsert({
    where: { userId },
    create: { userId, lessonsCompleted: 1 },
    update: { lessonsCompleted: { increment: 1 } },
  });
  const date = utcDateOnly(now);
  await tx.dailyActivity.upsert({
    where: { userId_date: { userId, date } },
    create: { userId, date, lessonsCompleted: 1 },
    update: { lessonsCompleted: { increment: 1 } },
  });
}

export async function recordAcademyAttempt(
  input: RecordAcademyAttemptInput,
): Promise<RecordAcademyAttemptResult> {
  const timeSeconds = timeValue(input.timeSeconds);

  return prisma.$transaction(async (tx) => {
    const existingAttempt = await tx.academyPracticeAttempt.findUnique({
      where: { attemptToken: input.attemptToken },
    });
    if (existingAttempt) {
      if (
        existingAttempt.userId !== input.userId ||
        existingAttempt.lessonId !== input.lessonId
      ) {
        throw new Error("Attempt token does not match this lesson.");
      }
      const progress = await tx.lessonProgress.findUnique({
        where: {
          userId_lessonId: { userId: input.userId, lessonId: input.lessonId },
        },
      });
      return {
        attemptId: existingAttempt.id,
        duplicate: true,
        success: existingAttempt.success,
        progress: serializeAcademyProgress(progress as AcademyProgressRow | null),
      };
    }

    const lesson = await tx.trainingLesson.findFirst({
      where: { id: input.lessonId, isPublished: true },
      select: { id: true },
    });
    if (!lesson) throw new Error("Lesson not found.");

    const existingProgress = await tx.lessonProgress.findUnique({
      where: {
        userId_lessonId: { userId: input.userId, lessonId: input.lessonId },
      },
    });
    const current = {
      attempts: existingProgress?.attempts ?? 0,
      correct: existingProgress?.correct ?? 0,
      mastery: existingProgress?.mastery ?? 0,
      exerciseCompleted: existingProgress?.exerciseCompleted ?? false,
      completed: existingProgress?.status === "COMPLETED",
      bestTimeSeconds: existingProgress?.bestTimeSeconds ?? null,
    };
    const next = applyAcademyAttempt(current, {
      success: input.success,
      timeSeconds,
    });
    const now = new Date();
    const data = {
      status: next.completed ? ("COMPLETED" as const) : ("IN_PROGRESS" as const),
      score: next.mastery * 20,
      mastery: next.mastery,
      attempts: next.attempts,
      correct: next.correct,
      exerciseCompleted: next.exerciseCompleted,
      bestTimeSeconds: next.bestTimeSeconds,
      lastPracticedAt: now,
      completedAt: next.completed ? (existingProgress?.completedAt ?? now) : null,
    };
    const saved = await tx.lessonProgress.upsert({
      where: {
        userId_lessonId: { userId: input.userId, lessonId: input.lessonId },
      },
      create: {
        userId: input.userId,
        lessonId: input.lessonId,
        ...data,
      },
      update: data,
    });

    const attempt = await tx.academyPracticeAttempt.create({
      data: {
        userId: input.userId,
        lessonId: input.lessonId,
        attemptToken: input.attemptToken,
        kind: input.kind,
        success: input.success,
        moves: input.moves
          ? (input.moves as unknown as Prisma.InputJsonValue)
          : undefined,
        timeSeconds,
      },
      select: { id: true },
    });

    const firstCompletion = next.completed && !current.completed;
    await applyCompletionStats(tx, input.userId, now, firstCompletion);

    return {
      attemptId: attempt.id,
      duplicate: false,
      success: input.success,
      progress: serializeAcademyProgress(saved as AcademyProgressRow),
    };
  });
}

export async function setAcademyLessonCompletion(
  userId: string,
  lessonId: string,
  completed: boolean,
): Promise<AcademyProgressSummary> {
  return prisma.$transaction(async (tx) => {
    const lesson = await tx.trainingLesson.findFirst({
      where: { id: lessonId, isPublished: true },
      select: { id: true },
    });
    if (!lesson) throw new Error("Lesson not found.");

    const existing = await tx.lessonProgress.findUnique({
      where: { userId_lessonId: { userId, lessonId } },
    });
    const wasCompleted = existing?.status === "COMPLETED";
    const nextCompleted = completed || Boolean(existing?.exerciseCompleted);
    const now = new Date();
    const data = {
      status: nextCompleted ? ("COMPLETED" as const) : ("IN_PROGRESS" as const),
      completedAt: nextCompleted ? (existing?.completedAt ?? now) : null,
      lastPracticedAt: existing?.lastPracticedAt ?? null,
    };
    const saved = await tx.lessonProgress.upsert({
      where: { userId_lessonId: { userId, lessonId } },
      create: {
        userId,
        lessonId,
        ...data,
      },
      update: data,
    });

    if (completed && !wasCompleted) {
      await applyCompletionStats(tx, userId, now, true);
    } else if (!completed && wasCompleted && nextCompleted) {
      // Exercise completion keeps the lesson completed; stats stay intact.
    } else if (!completed && wasCompleted && !nextCompleted) {
      const updated = await tx.userStatistics.updateMany({
        where: { userId, lessonsCompleted: { gt: 0 } },
        data: { lessonsCompleted: { decrement: 1 } },
      });
      if (updated.count > 0) {
        const date = utcDateOnly(existing?.completedAt ?? now);
        await tx.dailyActivity.updateMany({
          where: { userId, date, lessonsCompleted: { gt: 0 } },
          data: { lessonsCompleted: { decrement: 1 } },
        });
      }
    }

    return serializeAcademyProgress(saved as AcademyProgressRow);
  });
}
