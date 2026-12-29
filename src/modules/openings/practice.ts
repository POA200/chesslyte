export interface PracticeProgressState {
  attempts: number;
  correct: number;
  streak: number;
  bestStreak: number;
  mastery: number;
  easeFactor: number;
  intervalDays: number;
  lastPracticedAt: Date | null;
  nextReviewAt: Date | null;
}

export const INITIAL_PRACTICE_PROGRESS: PracticeProgressState = {
  attempts: 0,
  correct: 0,
  streak: 0,
  bestStreak: 0,
  mastery: 0,
  easeFactor: 2.5,
  intervalDays: 0,
  lastPracticedAt: null,
  nextReviewAt: null,
};

export const MASTERY_LABELS: Record<number, string> = {
  0: "New",
  1: "Learning",
  2: "Familiar",
  3: "Confident",
  4: "Strong",
  5: "Mastered",
};

export const PRACTICE_METHOD_DESCRIPTION =
  "Mastery is a 0–5 level that rises by one after each cleanly completed line and drops by one after an incorrect attempt. A line counts as correct only when every move is found with no wrong attempts and no hints or solution reveal; using help records the rep as incorrect so it returns sooner. Spaced repetition uses a simplified SM-2 schedule: the first success in a streak sets the next interval to 1 day, the second to 3 days, then each further success multiplies the previous interval by the ease factor (rounded, capped at 60 days). The ease factor starts at 2.5, rises by 0.1 on correct repetitions (cap 3.0), and drops by 0.2 on mistakes (floor 1.3). An incorrect attempt resets the streak and interval to 1 day.";

export function masteryLabel(mastery: number): string {
  return MASTERY_LABELS[Math.max(0, Math.min(5, Math.round(mastery)))] ?? "New";
}

export function applyPracticeResult(
  previous: PracticeProgressState | null | undefined,
  correct: boolean,
  now: Date = new Date(),
): PracticeProgressState {
  const base = previous ?? INITIAL_PRACTICE_PROGRESS;
  const attempts = base.attempts + 1;
  const correctCount = base.correct + (correct ? 1 : 0);
  let streak: number;
  let bestStreak: number;
  let mastery: number;
  let easeFactor: number;
  let intervalDays: number;

  if (correct) {
    streak = base.streak + 1;
    bestStreak = Math.max(base.bestStreak, streak);
    mastery = Math.min(5, base.mastery + 1);
    easeFactor = Math.min(3, Number((base.easeFactor + 0.1).toFixed(2)));
    if (streak <= 1) intervalDays = 1;
    else if (streak === 2) intervalDays = 3;
    else intervalDays = Math.min(60, Math.max(1, Math.round(base.intervalDays * easeFactor)));
  } else {
    streak = 0;
    bestStreak = base.bestStreak;
    mastery = Math.max(0, base.mastery - 1);
    easeFactor = Math.max(1.3, Number((base.easeFactor - 0.2).toFixed(2)));
    intervalDays = 1;
  }

  const nextReviewAt = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);
  return {
    attempts,
    correct: correctCount,
    streak,
    bestStreak,
    mastery,
    easeFactor,
    intervalDays,
    lastPracticedAt: now,
    nextReviewAt,
  };
}

export function isDueForReview(
  progress: Pick<PracticeProgressState, "nextReviewAt"> | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!progress?.nextReviewAt) return true;
  return progress.nextReviewAt.getTime() <= now.getTime();
}

export function accuracyPercent(progress: Pick<PracticeProgressState, "attempts" | "correct">): number {
  if (progress.attempts <= 0) return 0;
  return Math.round((progress.correct / progress.attempts) * 100);
}
