import { addDaysToKey } from "./timezone";

export interface StreakRange {
  startDate: string;
  endDate: string;
  length: number;
  /** True while the range is still the user's current streak (ends today or yesterday). */
  active: boolean;
}

export interface StreakStats {
  current: number;
  longest: number;
  ranges: StreakRange[];
}

export function toUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

/**
 * Computes current/longest streaks and contiguous ranges from calendar date
 * keys. A streak ending yesterday stays current until today ends.
 */
export function calculateStreakStats(
  dateKeys: readonly string[],
  todayKey: string,
): StreakStats {
  // Future day keys can appear transiently after a timezone change. They are
  // kept out of streak totals until their local day actually arrives.
  const sorted = [...new Set(dateKeys.filter((key) => key && key <= todayKey))].sort();
  if (sorted.length === 0) {
    return { current: 0, longest: 0, ranges: [] };
  }

  const ranges: Array<{ startDate: string; endDate: string; length: number }> = [];
  let start = sorted[0]!;
  let previous = sorted[0]!;
  let length = 1;
  for (let index = 1; index < sorted.length; index += 1) {
    const key = sorted[index]!;
    if (addDaysToKey(previous, 1) === key) {
      length += 1;
    } else {
      ranges.push({ startDate: start, endDate: previous, length });
      start = key;
      length = 1;
    }
    previous = key;
  }
  ranges.push({ startDate: start, endDate: previous, length });

  const yesterdayKey = addDaysToKey(todayKey, -1);
  const activeEdge = sorted.includes(todayKey)
    ? todayKey
    : sorted.includes(yesterdayKey)
      ? yesterdayKey
      : null;

  let current = 0;
  if (activeEdge) {
    const activeRange = ranges.find(
      (range) =>
        range.endDate === todayKey || range.endDate === yesterdayKey,
    );
    current = activeRange?.length ?? 0;
  }

  return {
    current,
    longest: Math.max(...ranges.map((range) => range.length)),
    ranges: ranges.map((range) => ({
      ...range,
      active: range.endDate === todayKey || range.endDate === yesterdayKey,
    })),
  };
}

/**
 * Counts consecutive active days ending today. If today has no activity yet,
 * a streak that was still alive yesterday is preserved until the day ends.
 */
export function calculateCurrentStreak(
  activeDateKeys: readonly string[],
  now: Date = new Date(),
): number {
  return calculateStreakStats(activeDateKeys, toUtcDateKey(now)).current;
}

/** Legacy UTC day helper retained for older callers/tests. */
export function startOfUtcDate(date: Date): Date {
  return startOfUtcDay(date);
}
