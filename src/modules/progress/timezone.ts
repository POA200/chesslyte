const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  const key = timeZone || "UTC";
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: key,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    formatterCache.set(key, formatter);
  }
  return formatter;
}

/** Validates an IANA timezone identifier (UTC is always accepted). */
export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 64) return false;
  if (trimmed === "UTC") return true;
  if (!/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(trimmed)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed }).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimeZone(value: string | null | undefined): string {
  return isValidTimeZone(value) ? value.trim() : "UTC";
}

export function isValidDateKey(value: string): boolean {
  if (!DATE_KEY_PATTERN.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Calendar date key (YYYY-MM-DD) for an instant in a specific timezone. */
export function toLocalDateKey(date: Date, timeZone: string): string {
  const parts = formatterFor(normalizeTimeZone(timeZone)).formatToParts(date);
  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type === "year" || part.type === "month" || part.type === "day") {
      values[part.type] = part.value;
    }
  }
  return `${values.year}-${String(values.month).padStart(2, "0")}-${String(values.day).padStart(2, "0")}`;
}

/** Converts a YYYY-MM-DD key to a UTC-midnight Date suitable for @db.Date storage. */
export function dateKeyToDateOnly(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function dateOnlyToKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function localDateOnly(date: Date, timeZone: string): Date {
  return dateKeyToDateOnly(toLocalDateKey(date, timeZone));
}

export function addDaysToKey(dateKey: string, days: number): string {
  const date = dateKeyToDateOnly(dateKey);
  date.setUTCDate(date.getUTCDate() + days);
  return dateOnlyToKey(date);
}

export function diffDateKeys(later: string, earlier: string): number {
  const a = dateKeyToDateOnly(later).getTime();
  const b = dateKeyToDateOnly(earlier).getTime();
  return Math.round((a - b) / 86_400_000);
}

/** UTC rolling window helpers used by fair global leaderboards. */
export function startOfUtcDay(now: Date): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

/** Monday-based week start in UTC. */
export function startOfUtcWeek(now: Date): Date {
  const day = startOfUtcDay(now);
  const weekday = day.getUTCDay();
  const offset = weekday === 0 ? 6 : weekday - 1;
  day.setUTCDate(day.getUTCDate() - offset);
  return day;
}

export function startOfUtcMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}
