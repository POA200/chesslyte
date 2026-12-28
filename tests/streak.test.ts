import { describe, expect, it } from "vitest";
import { calculateCurrentStreak, toUtcDateKey } from "@/modules/progress/streak";

const referenceNow = new Date("2026-03-15T12:00:00.000Z");

describe("calculateCurrentStreak", () => {
  it("returns zero when there is no activity", () => {
    expect(calculateCurrentStreak([], referenceNow)).toBe(0);
  });

  it("counts consecutive days ending today", () => {
    const keys = ["2026-03-13", "2026-03-14", "2026-03-15"];
    expect(calculateCurrentStreak(keys, referenceNow)).toBe(3);
  });

  it("preserves a streak that ended yesterday", () => {
    const keys = ["2026-03-13", "2026-03-14"];
    expect(calculateCurrentStreak(keys, referenceNow)).toBe(2);
  });

  it("breaks the streak on a missed day", () => {
    const keys = ["2026-03-11", "2026-03-12", "2026-03-15"];
    expect(calculateCurrentStreak(keys, referenceNow)).toBe(1);
  });

  it("returns zero when the last activity is older than yesterday", () => {
    const keys = ["2026-03-12", "2026-03-13"];
    expect(calculateCurrentStreak(keys, referenceNow)).toBe(0);
  });

  it("ignores duplicate date keys", () => {
    const keys = ["2026-03-15", "2026-03-15", "2026-03-14"];
    expect(calculateCurrentStreak(keys, referenceNow)).toBe(2);
  });
});

describe("toUtcDateKey", () => {
  it("formats dates as UTC calendar days", () => {
    expect(toUtcDateKey(new Date("2026-03-15T23:59:59.999Z"))).toBe(
      "2026-03-15",
    );
  });
});
