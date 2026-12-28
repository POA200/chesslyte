export function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

/**
 * Counts consecutive active days ending today. If today has no activity yet,
 * a streak that was still alive yesterday is preserved until the day ends.
 */
export function calculateCurrentStreak(
  activeDateKeys: readonly string[],
  now: Date = new Date(),
): number {
  if (activeDateKeys.length === 0) return 0;

  const activeDays = new Set(activeDateKeys);
  const today = startOfUtcDay(now);
  const yesterday = new Date(today);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);

  let cursor: Date;
  if (activeDays.has(toUtcDateKey(today))) {
    cursor = today;
  } else if (activeDays.has(toUtcDateKey(yesterday))) {
    cursor = yesterday;
  } else {
    return 0;
  }

  let streak = 0;
  while (activeDays.has(toUtcDateKey(cursor))) {
    streak += 1;
    cursor = new Date(cursor);
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  return streak;
}
