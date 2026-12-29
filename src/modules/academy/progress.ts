import {
  ACADEMY_MASTERY_DESCRIPTION,
  MAX_ACADEMY_MASTERY,
  type AcademyProgressSummary,
} from "./types";

export interface AcademyProgressState {
  attempts: number;
  correct: number;
  mastery: number;
  exerciseCompleted: boolean;
  completed: boolean;
  bestTimeSeconds: number | null;
}

export interface AcademyAttemptOutcome {
  success: boolean;
  timeSeconds?: number | null;
}

export function applyAcademyAttempt(
  current: AcademyProgressState,
  outcome: AcademyAttemptOutcome,
): AcademyProgressState {
  const timeSeconds =
    outcome.timeSeconds !== null &&
    outcome.timeSeconds !== undefined &&
    Number.isFinite(outcome.timeSeconds)
      ? Math.max(0, Math.min(24 * 60 * 60, Math.round(outcome.timeSeconds)))
      : null;
  const bestTimeSeconds =
    outcome.success && timeSeconds !== null
      ? current.bestTimeSeconds === null
        ? timeSeconds
        : Math.min(current.bestTimeSeconds, timeSeconds)
      : current.bestTimeSeconds;
  return {
    attempts: current.attempts + 1,
    correct: current.correct + (outcome.success ? 1 : 0),
    mastery: outcome.success
      ? Math.min(MAX_ACADEMY_MASTERY, current.mastery + 1)
      : current.mastery,
    exerciseCompleted: current.exerciseCompleted || outcome.success,
    completed: current.completed || outcome.success,
    bestTimeSeconds,
  };
}

export function academyAccuracy(progress: Pick<AcademyProgressSummary, "attempts" | "correct">): number {
  if (progress.attempts <= 0) return 0;
  return Math.round((progress.correct / progress.attempts) * 100);
}

const MASTERY_LABELS = [
  "Not started",
  "Introduced",
  "Developing",
  "Competent",
  "Strong",
  "Mastered",
] as const;

export function masteryLabel(mastery: number): string {
  return MASTERY_LABELS[Math.max(0, Math.min(5, Math.round(mastery)))] ?? "Not started";
}

export { ACADEMY_MASTERY_DESCRIPTION };
