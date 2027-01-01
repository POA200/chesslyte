import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  calculateCurrentStreak,
  calculateStreakStats,
  toUtcDateKey,
} from "@/modules/progress/streak";
import {
  addDaysToKey,
  dateKeyToDateOnly,
  dateOnlyToKey,
  diffDateKeys,
  isValidTimeZone,
  normalizeTimeZone,
  toLocalDateKey,
} from "@/modules/progress/timezone";
import {
  XP_RULES,
  defaultDurationSecondsForActivity,
  xpAmountForActivity,
} from "@/modules/progress/xp";
import { isManualLessonEvent } from "@/modules/progress/types";
import { recordActivityInTx } from "@/server/progress/activity";
import { evaluateAndUnlockAchievements } from "@/server/progress/achievements";
import { createNotificationInTx } from "@/server/notifications/service";

describe("timezone helpers", () => {
  it("validates IANA timezones and normalizes invalid values to UTC", () => {
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("America/New_York")).toBe(true);
    expect(isValidTimeZone("Europe/Berlin")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
    expect(isValidTimeZone("UTC; DROP TABLE")).toBe(false);
    expect(normalizeTimeZone(null)).toBe("UTC");
    expect(normalizeTimeZone("Not/AZone")).toBe("UTC");
    expect(normalizeTimeZone("Asia/Tokyo")).toBe("Asia/Tokyo");
  });

  it("computes calendar date keys around local midnight boundaries", () => {
    const instant = new Date("2026-01-02T04:30:00.000Z");
    expect(toLocalDateKey(instant, "UTC")).toBe("2026-01-02");
    expect(toLocalDateKey(instant, "America/New_York")).toBe("2026-01-01");
    expect(toLocalDateKey(instant, "Asia/Tokyo")).toBe("2026-01-02");

    const later = new Date("2026-01-02T05:30:00.000Z");
    expect(toLocalDateKey(later, "America/New_York")).toBe("2026-01-02");
    expect(toLocalDateKey(later, "America/Los_Angeles")).toBe("2026-01-01");
  });

  it("converts date-only keys both ways and performs day arithmetic", () => {
    const date = dateKeyToDateOnly("2026-03-01");
    expect(date.toISOString()).toBe("2026-03-01T00:00:00.000Z");
    expect(dateOnlyToKey(date)).toBe("2026-03-01");
    expect(addDaysToKey("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDaysToKey("2026-03-01", -1)).toBe("2026-02-28");
    expect(diffDateKeys("2026-03-03", "2026-03-01")).toBe(2);
  });
});

describe("activity type helpers", () => {
  it("identifies manual lesson-completion events so they are not counted as solves", () => {
    expect(
      isManualLessonEvent({ sourceId: "manual:lesson-1", eventKey: "lesson-manual:lesson-1:1" }),
    ).toBe(true);
    expect(
      isManualLessonEvent({ sourceId: "lesson-1", eventKey: "lesson-manual:lesson-1:1" }),
    ).toBe(true);
    expect(
      isManualLessonEvent({ sourceId: "lesson-1", eventKey: "attempt-1" }),
    ).toBe(false);
    expect(isManualLessonEvent({ sourceId: null, eventKey: null })).toBe(false);
  });
});

describe("streak calculations", () => {
  it("keeps a streak active when the last active day is yesterday", () => {
    const stats = calculateStreakStats(
      ["2026-01-01", "2026-01-02", "2026-01-03"],
      "2026-01-04",
    );
    expect(stats.current).toBe(3);
    expect(stats.longest).toBe(3);
    expect(stats.ranges).toHaveLength(1);
    expect(stats.ranges[0]).toMatchObject({
      startDate: "2026-01-01",
      endDate: "2026-01-03",
      active: true,
    });
  });

  it("resets the current streak after a missed day but preserves longest", () => {
    const stats = calculateStreakStats(
      [
        "2026-01-01",
        "2026-01-02",
        "2026-01-03",
        "2026-01-04",
        "2026-01-08",
      ],
      "2026-01-09",
    );
    expect(stats.current).toBe(1);
    expect(stats.longest).toBe(4);
    expect(stats.ranges.map((range) => range.length)).toEqual([4, 1]);
    expect(stats.ranges[0]?.active).toBe(false);
    expect(stats.ranges[1]?.active).toBe(true);
  });

  it("deduplicates the same day and handles an empty history", () => {
    expect(
      calculateStreakStats(["2026-01-01", "2026-01-01"], "2026-01-01").current,
    ).toBe(1);
    expect(calculateStreakStats([], "2026-01-01")).toEqual({
      current: 0,
      longest: 0,
      ranges: [],
    });
  });

  it("ignores day keys after today that appear after a timezone change", () => {
    const stats = calculateStreakStats(
      ["2026-01-01", "2026-01-02", "2026-01-03"],
      "2026-01-02",
    );
    expect(stats.current).toBe(2);
    expect(stats.longest).toBe(2);
    expect(stats.ranges).toHaveLength(1);
    expect(stats.ranges[0]).toMatchObject({
      startDate: "2026-01-01",
      endDate: "2026-01-02",
    });
  });

  it("legacy helper uses the UTC date of the reference clock", () => {
    const now = new Date("2026-01-02T00:30:00.000Z");
    expect(toUtcDateKey(now)).toBe("2026-01-02");
    expect(calculateCurrentStreak(["2026-01-01"], now)).toBe(1);
    expect(calculateCurrentStreak(["2025-12-30"], now)).toBe(0);
  });
});

describe("XP rules", () => {
  it("awards activity XP from the configurable rules and never for failures", () => {
    expect(xpAmountForActivity("PUZZLE", "PUZZLES", "SUCCESS")).toBe(
      XP_RULES.puzzleSolved.amount,
    );
    expect(xpAmountForActivity("PUZZLE", "PUZZLES", "FAILURE")).toBe(0);
    expect(xpAmountForActivity("PUZZLE_RUSH", "PUZZLES", "SUCCESS")).toBe(
      XP_RULES.puzzleRushCompleted.amount,
    );
    expect(xpAmountForActivity("PUZZLE_SURVIVAL", "PUZZLES", "SUCCESS")).toBe(
      XP_RULES.puzzleSurvivalCompleted.amount,
    );
    expect(xpAmountForActivity("OPENING_PRACTICE", "OPENINGS", "SUCCESS")).toBe(
      XP_RULES.openingPractice.amount,
    );
    expect(xpAmountForActivity("OPENING_TRAP", "OPENING_TRAPS", "SUCCESS")).toBe(
      XP_RULES.openingTrap.amount,
    );
    expect(xpAmountForActivity("MIDDLEGAME_LESSON", "MIDDLEGAME", "SUCCESS")).toBe(
      XP_RULES.middlegameLesson.amount,
    );
    expect(xpAmountForActivity("ENDGAME_LESSON", "ENDGAME", "SUCCESS")).toBe(
      XP_RULES.endgameLesson.amount,
    );
    expect(xpAmountForActivity("CHECKMATE_EXERCISE", "CHECKMATE_PATTERNS", "SUCCESS")).toBe(
      XP_RULES.checkmateExercise.amount,
    );
    expect(xpAmountForActivity("STYLE_EXERCISE", "CHESS_STYLES", "SUCCESS")).toBe(
      XP_RULES.styleExercise.amount,
    );
    expect(xpAmountForActivity("STYLE_ASSESSMENT", "CHESS_STYLES", "SUCCESS")).toBe(
      XP_RULES.styleAssessment.amount,
    );
    expect(xpAmountForActivity("GAME_ANALYSIS", "ANALYSIS", "SUCCESS")).toBe(
      XP_RULES.gameAnalysis.amount,
    );
    expect(xpAmountForActivity("MULTIPLAYER_GAME", "MULTIPLAYER", "SUCCESS")).toBe(
      XP_RULES.multiplayerWin.amount,
    );
    expect(xpAmountForActivity("MULTIPLAYER_GAME", "MULTIPLAYER", "DRAW")).toBe(
      XP_RULES.multiplayerDraw.amount,
    );
    expect(xpAmountForActivity("MULTIPLAYER_GAME", "MULTIPLAYER", "FAILURE")).toBe(
      XP_RULES.multiplayerLoss.amount,
    );
  });

  it("provides positive default durations for every activity type", () => {
    const types = [
      "PUZZLE",
      "PUZZLE_RUSH",
      "PUZZLE_SURVIVAL",
      "OPENING_PRACTICE",
      "OPENING_TRAP",
      "MIDDLEGAME_LESSON",
      "ENDGAME_LESSON",
      "CHECKMATE_EXERCISE",
      "STYLE_EXERCISE",
      "STYLE_ASSESSMENT",
      "MULTIPLAYER_GAME",
      "GAME_ANALYSIS",
    ] as const;
    for (const type of types) {
      expect(defaultDurationSecondsForActivity(type)).toBeGreaterThan(0);
    }
  });
});

interface EventRow {
  id: string;
  userId: string;
  eventKey: string | null;
  xpKey: string | null;
  qualified: boolean;
  xpAwarded: number;
  localDate: Date;
}

function createActivityHarness(overrides?: {
  timezone?: string;
  dailyGoalMinutes?: number;
}) {
  const state = {
    events: [] as EventRow[],
    stats: {
      userId: "user-1",
      totalXp: 0,
      minutesStudied: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastActivityDate: null as Date | null,
    },
    daily: new Map<
      string,
      { minutesStudied: number; xpEarned: number; qualified: boolean; activityCount: number; gamesPlayed: number }
    >(),
    streakRows: [] as Array<{
      id: string;
      userId: string;
      startDate: Date;
      endDate: Date | null;
      length: number;
    }>,
    notifications: [] as Array<{ id: string; type: string }>,
    nextId: 1,
  };

  function applyUpdate<T extends Record<string, unknown>>(target: T, data: Record<string, unknown>) {
    for (const [key, value] of Object.entries(data)) {
      if (
        value &&
        typeof value === "object" &&
        "increment" in (value as Record<string, unknown>)
      ) {
        const current = typeof target[key] === "number" ? (target[key] as number) : 0;
        (target as Record<string, unknown>)[key] =
          current + Number((value as { increment: number }).increment);
      } else {
        (target as Record<string, unknown>)[key] = value;
      }
    }
  }

  const settings = {
    userId: "user-1",
    timezone: overrides?.timezone ?? "UTC",
    dailyGoalMinutes: overrides?.dailyGoalMinutes ?? 1000,
    notifyFriendRequests: true,
    notifyGameInvitations: true,
    notifyRematches: true,
    notifyAchievements: true,
    notifyTrainingMilestones: true,
    notifyDailyReminders: true,
  };

  const tx = {
    userSettings: {
      findUnique: vi.fn(async () => settings),
    },
    activityEvent: {
      findUnique: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const eventKey = (where.userId_eventKey as { eventKey?: string } | undefined)?.eventKey;
        const xpKey = (where.userId_xpKey as { xpKey?: string } | undefined)?.xpKey;
        const found = state.events.find((event) =>
          eventKey !== undefined ? event.eventKey === eventKey : event.xpKey === xpKey,
        );
        return found ?? null;
      }),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        if (data.eventKey && state.events.some((event) => event.eventKey === data.eventKey)) {
          const error = new Error("unique") as Error & { code: string };
          error.code = "P2002";
          throw error;
        }
        const row: EventRow = {
          id: `event-${state.nextId++}`,
          userId: String(data.userId),
          eventKey: (data.eventKey as string | null) ?? null,
          xpKey: (data.xpKey as string | null) ?? null,
          qualified: Boolean(data.qualified),
          xpAwarded: Number(data.xpAwarded ?? 0),
          localDate: data.localDate as Date,
        };
        state.events.push(row);
        return { id: row.id };
      }),
      findMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const qualified = state.events.filter(
          (event) =>
            event.userId === where.userId &&
            (!where.qualified || event.qualified),
        );
        const seen = new Set<string>();
        return qualified
          .sort((a, b) => a.localDate.getTime() - b.localDate.getTime())
          .filter((event) => {
            const key = dateOnlyToKey(event.localDate);
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          })
          .map((event) => ({ localDate: event.localDate }));
      }),
    },
    userStatistics: {
      findUnique: vi.fn(async () => state.stats),
      upsert: vi.fn(async ({ update }: { update?: Record<string, unknown> }) => {
        if (update) applyUpdate(state.stats, update);
        return state.stats;
      }),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        applyUpdate(state.stats, data);
        return state.stats;
      }),
    },
    dailyActivity: {
      findUnique: vi.fn(async ({ where }: { where: { userId_date: { date: Date } } }) => {
        const key = dateOnlyToKey(where.userId_date.date);
        const row = state.daily.get(key);
        return row ? { minutesStudied: row.minutesStudied } : null;
      }),
      upsert: vi.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: { userId_date: { date: Date } };
          create: Record<string, unknown>;
          update: Record<string, unknown>;
        }) => {
          const key = dateOnlyToKey(where.userId_date.date);
          const existing = state.daily.get(key);
          if (!existing) {
            const row = {
              minutesStudied: Number(create.minutesStudied ?? 0),
              xpEarned: Number(create.xpEarned ?? 0),
              qualified: Boolean(create.qualified),
              activityCount: Number(create.activityCount ?? 1),
              gamesPlayed: Number(create.gamesPlayed ?? 0),
            };
            state.daily.set(key, row);
            return row;
          }
          applyUpdate(existing, update);
          return existing;
        },
      ),
      updateMany: vi.fn(async () => ({ count: 0 })),
    },
    streakHistory: {
      findMany: vi.fn(async () =>
        [...state.streakRows].sort(
          (a, b) => a.startDate.getTime() - b.startDate.getTime(),
        ),
      ),
      upsert: vi.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: { userId_startDate: { startDate: Date } };
          create: Record<string, unknown>;
          update: Record<string, unknown>;
        }) => {
          const key = dateOnlyToKey(where.userId_startDate.startDate);
          const idx = state.streakRows.findIndex(
            (row) => dateOnlyToKey(row.startDate) === key,
          );
          if (idx === -1) {
            const row = {
              id: `streak-${state.nextId++}`,
              userId: String(create.userId),
              startDate: create.startDate as Date,
              endDate: (create.endDate as Date | null) ?? null,
              length: Number(create.length),
            };
            state.streakRows.push(row);
            return row;
          }
          applyUpdate(state.streakRows[idx]!, update);
          return state.streakRows[idx]!;
        },
      ),
      deleteMany: vi.fn(async ({ where }: { where: { id: { in: string[] } } }) => {
        state.streakRows = state.streakRows.filter(
          (row) => !where.id.in.includes(row.id),
        );
        return { count: 1 };
      }),
    },
    achievement: {
      createMany: vi.fn(async () => ({ count: 0 })),
      updateMany: vi.fn(async () => ({ count: 0 })),
      findMany: vi.fn(async () => []),
    },
    userAchievement: {
      findMany: vi.fn(async () => []),
      findUnique: vi.fn(async () => null),
      create: vi.fn(async () => ({})),
    },
    lessonProgress: { count: vi.fn(async () => 0) },
    openingProgress: { count: vi.fn(async () => 0) },
    openingPracticeProgress: { count: vi.fn(async () => 0) },
    notification: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `notification-${state.nextId++}`, type: String(data.type) };
        state.notifications.push(row);
        return { id: row.id };
      }),
    },
  };

  return {
    tx: tx as unknown as Parameters<typeof recordActivityInTx>[0],
    state,
    settings,
  };
}

const BASE = {
  userId: "user-1",
  type: "PUZZLE" as const,
  result: "SUCCESS" as const,
  eventKey: "puzzle:one",
  xpKey: "puzzle:{date}",
  occurredAt: new Date("2026-01-02T17:00:00.000Z"),
  referenceNow: new Date("2026-01-02T17:00:00.000Z"),
  durationSeconds: 60,
};

describe("centralized activity tracking", () => {
  it("records qualified activity, awards XP once, and deduplicates duplicate submissions", async () => {
    const { tx, state } = createActivityHarness();
    const first = await recordActivityInTx(tx, BASE);
    expect(first.duplicate).toBe(false);
    expect(first.qualified).toBe(true);
    expect(first.xpAwarded).toBe(XP_RULES.puzzleSolved.amount);
    expect(first.streak.current).toBe(1);
    expect(state.stats.totalXp).toBe(5);
    expect(state.events).toHaveLength(1);

    const duplicate = await recordActivityInTx(tx, BASE);
    expect(duplicate.duplicate).toBe(true);
    expect(duplicate.xpAwarded).toBe(0);
    expect(state.events).toHaveLength(1);
    expect(state.stats.totalXp).toBe(5);
  });

  it("prevents farming XP with different events under the same daily XP key", async () => {
    const { tx, state } = createActivityHarness();
    const first = await recordActivityInTx(tx, BASE);
    expect(first.xpAwarded).toBe(5);
    const second = await recordActivityInTx(tx, {
      ...BASE,
      eventKey: "puzzle:two",
    });
    expect(second.duplicate).toBe(false);
    expect(second.xpAwarded).toBe(0);
    expect(state.events).toHaveLength(2);
    expect(state.stats.totalXp).toBe(5);
  });

  it("tracks consecutive local days, preserves longest streak, and resets after a missed day", async () => {
    const { tx, state } = createActivityHarness({
      timezone: "America/New_York",
    });
    const first = await recordActivityInTx(tx, {
      ...BASE,
      eventKey: "puzzle:day-1",
      xpKey: null,
      occurredAt: new Date("2026-01-02T04:30:00.000Z"), // Jan 1 local
      referenceNow: new Date("2026-01-02T05:30:00.000Z"),
    });
    expect(first.streak.current).toBe(1);
    expect(dateOnlyToKey(state.events[0]!.localDate)).toBe("2026-01-01");

    const second = await recordActivityInTx(tx, {
      ...BASE,
      eventKey: "puzzle:day-2",
      xpKey: null,
      occurredAt: new Date("2026-01-02T05:30:00.000Z"), // Jan 2 local
      referenceNow: new Date("2026-01-02T18:00:00.000Z"),
    });
    expect(second.streak.current).toBe(2);
    expect(second.streak.longest).toBe(2);

    const third = await recordActivityInTx(tx, {
      ...BASE,
      eventKey: "puzzle:day-4",
      xpKey: null,
      occurredAt: new Date("2026-01-04T15:00:00.000Z"),
      referenceNow: new Date("2026-01-04T15:00:00.000Z"),
    });
    expect(third.streak.current).toBe(1);
    expect(third.streak.longest).toBe(2);
    expect(state.stats.longestStreak).toBe(2);
    expect(state.streakRows.length).toBeGreaterThanOrEqual(2);
  });

  it("uses the user's configured timezone for new day boundaries after a change", async () => {
    const { tx, state, settings } = createActivityHarness({
      timezone: "UTC",
    });
    const first = await recordActivityInTx(tx, {
      ...BASE,
      eventKey: "puzzle:tz-1",
      xpKey: null,
      occurredAt: new Date("2026-01-02T04:30:00.000Z"), // Jan 2 UTC
      referenceNow: new Date("2026-01-02T04:30:00.000Z"),
    });
    expect(first.qualified).toBe(true);
    expect(dateOnlyToKey(state.events[0]!.localDate)).toBe("2026-01-02");

    settings.timezone = "America/New_York"; // 2026-01-01 23:30 local
    const second = await recordActivityInTx(tx, {
      ...BASE,
      eventKey: "puzzle:tz-2",
      xpKey: null,
      occurredAt: new Date("2026-01-02T04:31:00.000Z"),
      referenceNow: new Date("2026-01-02T04:31:00.000Z"),
    });
    expect(second.qualified).toBe(true);
    expect(dateOnlyToKey(state.events[1]!.localDate)).toBe("2026-01-01");
    // The newly stored Jan 2 UTC event is still "tomorrow" in New York, so it
    // cannot count toward the streak until that local day arrives.
    expect(second.streak.current).toBe(1);
    expect(second.streak.longest).toBe(1);

    settings.timezone = "Invalid/Zone";
    const third = await recordActivityInTx(tx, {
      ...BASE,
      eventKey: "puzzle:tz-3",
      xpKey: null,
      occurredAt: new Date("2026-01-02T04:32:00.000Z"),
      referenceNow: new Date("2026-01-02T18:32:00.000Z"),
    });
    // Invalid stored timezone safely falls back to UTC; Jan 1 and Jan 2 now
    // form a two-day streak.
    expect(dateOnlyToKey(state.events[2]!.localDate)).toBe("2026-01-02");
    expect(third.duplicate).toBe(false);
    expect(third.streak.current).toBe(2);
    expect(third.streak.longest).toBe(2);
  });

  it("does not qualify failed attempts but still records the event", async () => {
    const { tx, state } = createActivityHarness();
    const failed = await recordActivityInTx(tx, {
      ...BASE,
      result: "FAILURE",
      eventKey: "puzzle:failed",
      xpKey: null,
    });
    expect(failed.qualified).toBe(false);
    expect(failed.xpAwarded).toBe(0);
    expect(state.events).toHaveLength(1);
    expect(state.daily.get("2026-01-02")?.qualified).toBe(false);
  });

  it("creates a training milestone notification when crossing the daily goal once", async () => {
    const { tx, state } = createActivityHarness({ dailyGoalMinutes: 2 });
    await recordActivityInTx(tx, {
      ...BASE,
      eventKey: "opening:one",
      xpKey: null,
      type: "OPENING_PRACTICE",
      durationSeconds: 60,
    });
    expect(state.notifications).toHaveLength(0);
    await recordActivityInTx(tx, {
      ...BASE,
      eventKey: "opening:two",
      xpKey: null,
      type: "OPENING_PRACTICE",
      durationSeconds: 60,
    });
    expect(
      state.notifications.filter((item) => item.type === "TRAINING_MILESTONE"),
    ).toHaveLength(1);
    await recordActivityInTx(tx, {
      ...BASE,
      eventKey: "opening:three",
      xpKey: null,
      type: "OPENING_PRACTICE",
      durationSeconds: 60,
    });
    expect(
      state.notifications.filter((item) => item.type === "TRAINING_MILESTONE"),
    ).toHaveLength(1);
  });
});

describe("notification preference filtering", () => {
  it("suppresses notifications disabled in privacy settings", async () => {
    const create = vi.fn(async () => ({ id: "n1" }));
    const findUnique = vi.fn(async () => ({
      notifyFriendRequests: false,
      notifyGameInvitations: true,
      notifyRematches: true,
      notifyAchievements: true,
      notifyTrainingMilestones: true,
      notifyDailyReminders: true,
    }));
    const client = {
      userSettings: { findUnique },
      notification: { create },
    } as unknown as Parameters<typeof createNotificationInTx>[0];

    const blocked = await createNotificationInTx(client, {
      userId: "user-1",
      type: "FRIEND_REQUEST",
      title: "New friend request",
      body: "Someone sent you a friend request.",
    });
    expect(blocked).toBeNull();
    expect(create).not.toHaveBeenCalled();

    const allowed = await createNotificationInTx(client, {
      userId: "user-1",
      type: "GAME_INVITATION",
      title: "Game invitation",
      body: "A friend invited you to play.",
    });
    expect(allowed).toEqual({ id: "n1" });
    expect(create).toHaveBeenCalledTimes(1);
  });
});

describe("achievement evaluation", () => {
  it("unlocks a matching achievement once, awards bonus XP, and notifies", async () => {
    const notifications: Array<{ type: string; title: string }> = [];
    let unlocked = false;
    const achievement = {
      id: "ach-1",
      slug: "first-puzzle",
      name: "First Puzzle",
      description: "Solve your first puzzle.",
      xpReward: 20,
      sortOrder: 20,
    };
    const tx = {
      userSettings: {
        findUnique: async () => ({
          notifyFriendRequests: true,
          notifyGameInvitations: true,
          notifyRematches: true,
          notifyAchievements: true,
          notifyTrainingMilestones: true,
          notifyDailyReminders: true,
        }),
      },
      userStatistics: {
        findUnique: async () => ({
          puzzlesSolved: 1,
          lessonsCompleted: 0,
          longestStreak: 0,
          gamesWon: 0,
        }),
        upsert: vi.fn(async () => ({})),
      },
      userAchievement: {
        findMany: async () => (unlocked ? [{ achievementId: "ach-1" }] : []),
        findUnique: async () => (unlocked ? { userId: "user-1" } : null),
        create: vi.fn(async () => {
          unlocked = true;
          return {};
        }),
      },
      achievement: {
        createMany: vi.fn(async () => ({ count: 0 })),
        updateMany: vi.fn(async () => ({ count: 0 })),
        update: vi.fn(async () => ({})),
        findMany: async () => [achievement],
      },
      lessonProgress: { count: async () => 0 },
      openingProgress: { count: async () => 0 },
      openingPracticeProgress: { count: async () => 0 },
      activityEvent: { findMany: async () => [] },
      dailyActivity: { updateMany: vi.fn(async () => ({ count: 1 })) },
      notification: {
        create: vi.fn(async ({ data }: { data: { type: string; title: string } }) => {
          notifications.push(data);
          return { id: "n1" };
        }),
      },
    };

    const first = await evaluateAndUnlockAchievements(
      tx as unknown as Parameters<typeof evaluateAndUnlockAchievements>[0],
      "user-1",
      "2026-01-02",
    );
    expect(first).toEqual([
      {
        slug: "first-puzzle",
        name: "First Puzzle",
        description: "Solve your first puzzle.",
        xpReward: 20,
      },
    ]);
    expect(tx.userAchievement.create).toHaveBeenCalledTimes(1);
    expect(tx.userStatistics.upsert).toHaveBeenCalled();
    expect(tx.dailyActivity.updateMany).toHaveBeenCalled();
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.type).toBe("ACHIEVEMENT");

    const second = await evaluateAndUnlockAchievements(
      tx as unknown as Parameters<typeof evaluateAndUnlockAchievements>[0],
      "user-1",
      "2026-01-02",
    );
    expect(second).toEqual([]);
    expect(tx.userAchievement.create).toHaveBeenCalledTimes(1);
    expect(notifications).toHaveLength(1);
  });
});
