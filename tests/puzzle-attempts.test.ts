import { beforeEach, describe, expect, it, vi } from "vitest";

const activity = vi.hoisted(() => ({
  recordActivityInTx: vi.fn(async (..._args: unknown[]) => ({
    duplicate: false,
    eventId: "event-1",
    xpAwarded: 0,
    qualified: false,
    streak: { current: 0, longest: 0, ranges: [] },
    unlockedAchievements: [],
  })),
}));

const mocks = vi.hoisted(() => {
  interface State {
    existingAttempt: Record<string, unknown> | null;
    stats: Record<string, unknown> | null;
    progress: Record<string, unknown> | null;
    settings: Record<string, unknown> | null;
  }
  const state: State = {
    existingAttempt: null,
    stats: null,
    progress: null,
    settings: null,
  };
  const tx = {
    puzzleAttempt: {
      findUnique: vi.fn(async () => state.existingAttempt),
      create: vi.fn(async () => ({ id: "new-attempt" })),
    },
    puzzleProgress: {
      findUnique: vi.fn(async () => state.progress),
      upsert: vi.fn(async () => ({})),
    },
    userStatistics: {
      findUnique: vi.fn(async () => state.stats),
      create: vi.fn(async () => ({})),
      update: vi.fn(async () => ({})),
    },
    userSettings: {
      findUnique: vi.fn(async () => state.settings),
    },
    puzzle: {
      findFirst: vi.fn(async () => ({ id: "puzzle-1", rating: 1200 })),
    },
    puzzleSession: {
      findFirst: vi.fn(async () => ({ id: "session-1" })),
    },
    puzzleRatingHistory: {
      create: vi.fn(async () => ({})),
    },
    dailyActivity: {
      upsert: vi.fn(async () => ({})),
    },
  };
  const $transaction = vi.fn(
    async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
  );
  return { state, tx, $transaction };
});

vi.mock("server-only", () => ({}));
vi.mock("@/server/db/client", () => ({
  prisma: { $transaction: mocks.$transaction },
}));
vi.mock("@/server/progress/activity", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/progress/activity")>();
  return {
    ...actual,
    recordActivityInTx: activity.recordActivityInTx,
  };
});

import { recordPuzzleAttempt } from "@/server/puzzles/attempts";

const BASE_INPUT = {
  userId: "user-1",
  puzzleId: "11111111-1111-4111-8111-111111111111",
  attemptToken: "22222222-2222-4222-8222-222222222222",
  mode: "RATED" as const,
  solved: true,
  timeSpentSeconds: 42,
  hintsUsed: 0,
  movesPlayed: { moves: ["e2e4", "e7e5"] },
};

describe("recordPuzzleAttempt idempotency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.state.existingAttempt = null;
    mocks.state.settings = null;
    mocks.state.stats = {
      puzzleRating: 1232,
      puzzlePeakRating: 1232,
      puzzleRatedAttempts: 1,
    };
    mocks.state.progress = {
      attempts: 1,
      solved: true,
      solvedAttempts: 1,
      hintsUsed: 0,
      bestTimeSeconds: 42,
      ratedAttempted: true,
    };
  });

  it("returns the existing attempt without mutating stats, progress, or rating", async () => {
    mocks.state.existingAttempt = {
      id: "attempt-1",
      userId: BASE_INPUT.userId,
      puzzleId: BASE_INPUT.puzzleId,
      solved: true,
      rated: true,
      ratingBefore: 1200,
      ratingAfter: 1232,
      ratingDelta: 32,
    };

    const result = await recordPuzzleAttempt(BASE_INPUT);

    expect(result.duplicate).toBe(true);
    expect(result.attemptId).toBe("attempt-1");
    expect(result.solved).toBe(true);
    expect(result.rated).toBe(true);
    expect(result.rating).toMatchObject({
      rating: 1232,
      peakRating: 1232,
      delta: 32,
      rated: true,
      before: 1200,
      after: 1232,
    });
    expect(result.progress).toMatchObject({
      attempts: 1,
      solved: true,
      solvedAttempts: 1,
      ratedAttempted: true,
    });

    expect(mocks.tx.puzzleAttempt.create).not.toHaveBeenCalled();
    expect(mocks.tx.puzzleProgress.upsert).not.toHaveBeenCalled();
    expect(mocks.tx.userStatistics.update).not.toHaveBeenCalled();
    expect(mocks.tx.puzzleRatingHistory.create).not.toHaveBeenCalled();
    expect(mocks.tx.dailyActivity.upsert).not.toHaveBeenCalled();
  });

  it("rejects reusing an attempt token for another user or puzzle", async () => {
    mocks.state.existingAttempt = {
      id: "attempt-1",
      userId: "someone-else",
      puzzleId: BASE_INPUT.puzzleId,
      solved: true,
      rated: true,
      ratingBefore: 1200,
      ratingAfter: 1232,
      ratingDelta: 32,
    };

    await expect(recordPuzzleAttempt(BASE_INPUT)).rejects.toThrow(
      /does not match/i,
    );
    expect(mocks.tx.puzzleProgress.upsert).not.toHaveBeenCalled();
  });

  it("applies only the first rated attempt for a puzzle and ignores replays", async () => {
    mocks.state.stats = {
      puzzleRating: 1200,
      puzzlePeakRating: 1200,
      puzzleRatedAttempts: 0,
    };
    mocks.state.progress = null;
    mocks.tx.puzzleProgress.upsert.mockResolvedValueOnce({
      attempts: 1,
      solved: true,
      solvedAttempts: 1,
      hintsUsed: 0,
      bestTimeSeconds: 42,
      ratedAttempted: true,
    });

    const first = await recordPuzzleAttempt(BASE_INPUT);

    expect(first.duplicate).toBe(false);
    expect(first.rated).toBe(true);
    expect(first.rating.delta).toBe(20);
    expect(first.rating.rating).toBe(1220);
    expect(mocks.tx.puzzleRatingHistory.create).toHaveBeenCalledTimes(1);
    expect(mocks.tx.puzzleProgress.upsert).toHaveBeenCalledTimes(1);

    mocks.tx.puzzleAttempt.findUnique.mockResolvedValueOnce(null);
    mocks.tx.puzzleProgress.findUnique.mockResolvedValueOnce({
      attempts: 1,
      solved: true,
      solvedAttempts: 1,
      hintsUsed: 0,
      bestTimeSeconds: 42,
      ratedAttempted: true,
    });
    mocks.tx.userStatistics.findUnique.mockResolvedValueOnce({
      puzzleRating: 1232,
      puzzlePeakRating: 1232,
      puzzleRatedAttempts: 1,
    });
    mocks.tx.puzzleRatingHistory.create.mockClear();
    mocks.tx.userStatistics.update.mockClear();

    const replay = await recordPuzzleAttempt({
      ...BASE_INPUT,
      attemptToken: "33333333-3333-4333-8333-333333333333",
    });

    expect(replay.duplicate).toBe(false);
    expect(replay.rated).toBe(false);
    expect(replay.rating.delta).toBe(0);
    expect(replay.rating.rating).toBe(1232);
    expect(replay.rating.reason).toMatch(/Replay/i);
    expect(mocks.tx.puzzleRatingHistory.create).not.toHaveBeenCalled();
    expect(mocks.tx.userStatistics.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.not.objectContaining({ puzzleRating: expect.anything() }),
      }),
    );
    const ratedActivity = activity.recordActivityInTx.mock.calls.at(-1)?.[1] as
      | Record<string, unknown>
      | undefined;
    expect(ratedActivity).not.toHaveProperty("qualified");
    expect(ratedActivity).not.toHaveProperty("xpEligible");
  });

  it("records rush attempts as unqualified without XP and uses the local activity date", async () => {
    mocks.state.stats = {
      puzzleRating: 1200,
      puzzlePeakRating: 1200,
      puzzleRatedAttempts: 0,
    };
    mocks.state.progress = null;
    mocks.state.settings = { timezone: "America/New_York" };
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-02T04:30:00.000Z"));
    try {
      await recordPuzzleAttempt({
        ...BASE_INPUT,
        mode: "RUSH",
        attemptToken: "44444444-4444-4444-8444-444444444444",
      });
    } finally {
      vi.useRealTimers();
    }

    const rushActivity = activity.recordActivityInTx.mock.calls.at(-1)?.[1] as
      | Record<string, unknown>
      | undefined;
    expect(rushActivity).toMatchObject({
      type: "PUZZLE_RUSH",
      qualified: false,
      xpEligible: false,
    });
    expect(rushActivity).not.toHaveProperty("xpKey");
    expect(mocks.tx.dailyActivity.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId_date: {
            userId: BASE_INPUT.userId,
            date: new Date("2026-01-01T00:00:00.000Z"),
          },
        },
      }),
    );
  });
});
