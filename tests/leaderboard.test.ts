import { beforeEach, describe, expect, it, vi } from "vitest";

const raw = vi.hoisted(() => ({
  query: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/db/client", () => ({
  prisma: { $queryRaw: raw.query },
}));

import {
  DEFAULT_LEADERBOARD_METRIC,
  LEADERBOARD_METRICS,
  LEADERBOARD_PAGE_SIZE,
  formatLeaderboardScore,
  isLeaderboardMetric,
  leaderboardMetricDefinition,
} from "@/modules/leaderboards/types";
import { getLeaderboard } from "@/server/leaderboards/queries";

describe("leaderboard definitions", () => {
  it("covers all required ranking categories with separated puzzle rating", () => {
    const ids = LEADERBOARD_METRICS.map((metric) => metric.id);
    expect(ids).toEqual([
      "dailyXp",
      "weeklyXp",
      "monthlyXp",
      "totalXp",
      "dailyStreak",
      "puzzlesSolved",
      "puzzleRating",
      "trainingTime",
      "multiplayerWins",
    ]);
    expect(LEADERBOARD_METRICS.filter((metric) => metric.unit === "rating")).toHaveLength(1);
    expect(leaderboardMetricDefinition("puzzleRating").description).toContain("not an official");
    expect(DEFAULT_LEADERBOARD_METRIC).toBe("weeklyXp");
    expect(LEADERBOARD_PAGE_SIZE).toBeGreaterThan(0);
  });

  it("validates metric ids and formats scores by unit", () => {
    expect(isLeaderboardMetric("weeklyXp")).toBe(true);
    expect(isLeaderboardMetric("chessRating")).toBe(false);
    expect(formatLeaderboardScore("weeklyXp", 1250)).toBe("1,250 XP");
    expect(formatLeaderboardScore("puzzleRating", 1300)).toBe("1,300");
    expect(formatLeaderboardScore("dailyStreak", 1)).toBe("1 day");
    expect(formatLeaderboardScore("dailyStreak", 3)).toBe("3 days");
    expect(formatLeaderboardScore("puzzlesSolved", 12)).toBe("12 solved");
    expect(formatLeaderboardScore("trainingTime", 45)).toBe("45 min");
    expect(formatLeaderboardScore("multiplayerWins", 1)).toBe("1 win");
    expect(leaderboardMetricDefinition("not-real" as never)).toBe(LEADERBOARD_METRICS[0]);
  });
});

describe("getLeaderboard", () => {
  beforeEach(() => {
    raw.query.mockReset();
  });

  function queueResponses(...responses: unknown[][]) {
    let index = 0;
    raw.query.mockImplementation(async () => {
      const value = responses[index] ?? [];
      index += 1;
      return value;
    });
  }

  it("maps entries, falls back to username, and marks the current user", async () => {
    queueResponses(
      [{ total: 2 }],
      [
        { rank: 1, userId: "u1", username: "alice", displayName: null, avatarUrl: null, score: 80 },
        { rank: 2, userId: "u2", username: "bob", displayName: "Bobby", avatarUrl: "https://example.com/a.png", score: 40 },
      ],
      [{ total: 2 }],
      [{ rank: 2, userId: "u2", username: "bob", displayName: "Bobby", avatarUrl: null, score: 40 }],
    );
    const result = await getLeaderboard({ metric: "weeklyXp", userId: "u2", page: 1 });
    expect(result.entries).toEqual([
      { rank: 1, userId: "u1", username: "alice", displayName: "alice", avatarUrl: null, score: 80, isCurrentUser: false },
      { rank: 2, userId: "u2", username: "bob", displayName: "Bobby", avatarUrl: "https://example.com/a.png", score: 40, isCurrentUser: true },
    ]);
    expect(result.currentUser).toEqual({
      rank: 2,
      score: 40,
      userId: "u2",
      username: "bob",
      displayName: "Bobby",
      avatarUrl: null,
    });
    expect(result.page).toBe(1);
    expect(result.totalPages).toBe(1);
    expect(result.total).toBe(2);
    expect(result.totalRankedUsers).toBe(2);
  });

  it("parameterizes username search and clamps out-of-range pages", async () => {
    queueResponses(
      [{ total: 25 }],
      [
        { rank: 21, userId: "u3", username: "carol", displayName: "Carol", avatarUrl: null, score: 5 },
      ],
      [{ total: 25 }],
      [],
    );
    const result = await getLeaderboard({
      metric: "totalXp",
      page: 99,
      search: "car%ol' OR 1=1 --",
      userId: "u9",
    });
    expect(result.page).toBe(2);
    expect(result.totalPages).toBe(2);
    expect(result.query).toBe("car%ol' OR 1=1 --");
    expect(result.currentUser).toBeNull();
    expect(result.entries).toHaveLength(1);

    const firstSql = raw.query.mock.calls[0]?.[0] as { values?: unknown[] } | undefined;
    expect(firstSql?.values ?? []).toContain("%car%ol' OR 1=1 --%");
  });

  it("requires rated puzzle attempts on the puzzle rating board", async () => {
    queueResponses([{ total: 0 }], [], [{ total: 0 }]);
    await getLeaderboard({ metric: "puzzleRating", page: 1, userId: null });
    const firstSql = raw.query.mock.calls[0]?.[0] as { sql?: string } | undefined;
    expect(firstSql?.sql ?? "").toContain('"puzzleRatedAttempts" > 0');
  });

  it("returns an empty result for an empty database", async () => {
    queueResponses([{ total: 0 }], [], [{ total: 0 }], []);
    const result = await getLeaderboard({ metric: "dailyStreak", page: 1, userId: null });
    expect(result.entries).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.totalPages).toBe(1);
    expect(result.currentUser).toBeNull();
  });
});
