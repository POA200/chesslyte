import "server-only";
import type { AcademyProgressSummary } from "@/modules/academy/types";

export interface AcademyProgressRow {
  attempts: number;
  correct: number;
  mastery: number;
  exerciseCompleted: boolean;
  status: "IN_PROGRESS" | "COMPLETED";
  bestTimeSeconds: number | null;
  lastPracticedAt: Date | null;
}

export function serializeAcademyProgress(
  progress: AcademyProgressRow | null | undefined,
): AcademyProgressSummary {
  return {
    attempts: progress?.attempts ?? 0,
    correct: progress?.correct ?? 0,
    mastery: progress?.mastery ?? 0,
    exerciseCompleted: progress?.exerciseCompleted ?? false,
    completed: progress?.status === "COMPLETED",
    bestTimeSeconds: progress?.bestTimeSeconds ?? null,
    lastPracticedAt: progress?.lastPracticedAt?.toISOString() ?? null,
  };
}
