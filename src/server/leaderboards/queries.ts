import "server-only";
import { Prisma } from "@/generated/prisma/client";
import {
  DEFAULT_LEADERBOARD_METRIC,
  LEADERBOARD_PAGE_SIZE,
  leaderboardMetricDefinition,
  type LeaderboardCurrentUser,
  type LeaderboardEntry,
  type LeaderboardMetric,
  type LeaderboardResult,
} from "@/modules/leaderboards/types";
import {
  startOfUtcDay,
  startOfUtcMonth,
  startOfUtcWeek,
} from "@/modules/progress/timezone";
import { prisma } from "@/server/db/client";

const METRIC_COLUMN: Record<LeaderboardMetric, Prisma.Sql> = {
  dailyXp: Prisma.sql`"dailyXp"`,
  weeklyXp: Prisma.sql`"weeklyXp"`,
  monthlyXp: Prisma.sql`"monthlyXp"`,
  totalXp: Prisma.sql`"totalXp"`,
  dailyStreak: Prisma.sql`"dailyStreak"`,
  puzzlesSolved: Prisma.sql`"puzzlesSolved"`,
  puzzleRating: Prisma.sql`"puzzleRating"`,
  trainingTime: Prisma.sql`"trainingTime"`,
  multiplayerWins: Prisma.sql`"multiplayerWins"`,
};

interface RankedRow {
  rank: number;
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  score: number;
}

interface CountRow {
  total: number;
}

function displayNameFor(row: { displayName: string | null; username: string }): string {
  const name = row.displayName?.trim();
  return name && name.length > 0 ? name : row.username;
}

function rankedCte(metric: LeaderboardMetric): Prisma.Sql {
  const dayStart = startOfUtcDay(new Date());
  const weekStart = startOfUtcWeek(new Date());
  const monthStart = startOfUtcMonth(new Date());
  const activityStart = new Date(
    Math.min(dayStart.getTime(), weekStart.getTime(), monthStart.getTime()),
  );
  const column = METRIC_COLUMN[metric];
  return Prisma.sql`
    WITH activity AS (
      SELECT
        "userId",
        COALESCE(SUM(CASE WHEN "occurredAt" >= ${dayStart} THEN "xpAwarded" ELSE 0 END), 0)::int AS "dailyXp",
        COALESCE(SUM(CASE WHEN "occurredAt" >= ${weekStart} THEN "xpAwarded" ELSE 0 END), 0)::int AS "weeklyXp",
        COALESCE(SUM(CASE WHEN "occurredAt" >= ${monthStart} THEN "xpAwarded" ELSE 0 END), 0)::int AS "monthlyXp"
      FROM "ActivityEvent"
      WHERE "occurredAt" >= ${activityStart} AND "xpAwarded" > 0
      GROUP BY "userId"
    ),
    stats AS (
      SELECT
        u."id" AS "userId",
        u."username" AS "username",
        p."displayName" AS "displayName",
        p."avatarUrl" AS "avatarUrl",
        COALESCE(a."dailyXp", 0)::int AS "dailyXp",
        COALESCE(a."weeklyXp", 0)::int AS "weeklyXp",
        COALESCE(a."monthlyXp", 0)::int AS "monthlyXp",
        COALESCE(us."totalXp", 0)::int AS "totalXp",
        COALESCE(us."currentStreak", 0)::int AS "dailyStreak",
        COALESCE(us."puzzlesSolved", 0)::int AS "puzzlesSolved",
        COALESCE(us."puzzleRating", 1200)::int AS "puzzleRating",
        COALESCE(us."puzzleRatedAttempts", 0)::int AS "puzzleRatedAttempts",
        (COALESCE(us."minutesStudied", 0) * 60)::int AS "trainingTime",
        COALESCE(us."gamesWon", 0)::int AS "multiplayerWins",
        (us."userId" IS NOT NULL) AS "hasStats"
      FROM "User" u
      LEFT JOIN "UserProfile" p ON p."userId" = u."id"
      LEFT JOIN "UserStatistics" us ON us."userId" = u."id"
      LEFT JOIN activity a ON a."userId" = u."id"
    ),
    ranked AS (
      SELECT
        ROW_NUMBER() OVER (ORDER BY ${column} DESC, "username" ASC)::int AS "rank",
        "userId",
        "username",
        "displayName",
        "avatarUrl",
        ${column}::int AS "score"
      FROM stats
      WHERE ${
        metric === "puzzleRating"
          ? Prisma.sql`"puzzleRatedAttempts" > 0`
          : Prisma.sql`${column} > 0`
      }
    )
  `;
}

export async function getLeaderboard(options: {
  metric?: LeaderboardMetric;
  page?: number;
  pageSize?: number;
  search?: string;
  userId?: string | null;
}): Promise<LeaderboardResult> {
  const metric = options.metric ?? DEFAULT_LEADERBOARD_METRIC;
  const pageSize = Math.max(
    1,
    Math.min(50, Math.round(options.pageSize ?? LEADERBOARD_PAGE_SIZE)),
  );
  const search = (options.search ?? "").trim().slice(0, 40);
  const cte = rankedCte(metric);
  const searchFragment = search
    ? Prisma.sql`WHERE "username" ILIKE ${`%${search}%`} OR COALESCE("displayName", '') ILIKE ${`%${search}%`}`
    : Prisma.empty;

  const countPromise = prisma.$queryRaw<CountRow[]>(Prisma.sql`
    ${cte}
    SELECT COUNT(*)::int AS "total" FROM ranked ${searchFragment}
  `);

  // Determine the page after knowing total count; fetch count first (cheap)
  // then page and current-user queries in parallel.
  const countResult = await countPromise;
  const total = Number(countResult[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const requestedPage = Math.max(1, Math.round(options.page ?? 1));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * pageSize;

  const rowsPromise = prisma.$queryRaw<RankedRow[]>(Prisma.sql`
    ${cte}
    SELECT "rank", "userId", "username", "displayName", "avatarUrl", "score"
    FROM ranked
    ${searchFragment}
    ORDER BY "rank" ASC
    LIMIT ${pageSize} OFFSET ${offset}
  `);

  const totalUsersPromise = prisma.$queryRaw<CountRow[]>(Prisma.sql`
    ${cte}
    SELECT COUNT(*)::int AS "total" FROM ranked
  `);

  const currentUserPromise = options.userId
    ? prisma.$queryRaw<RankedRow[]>(Prisma.sql`
        ${cte}
        SELECT "rank", "userId", "username", "displayName", "avatarUrl", "score"
        FROM ranked
        WHERE "userId" = ${options.userId}::uuid
        LIMIT 1
      `)
    : Promise.resolve([] as RankedRow[]);

  const [rows, totalUsersRows, currentRows] = await Promise.all([
    rowsPromise,
    totalUsersPromise,
    currentUserPromise,
  ]);

  const entries: LeaderboardEntry[] = rows.map((row) => ({
    rank: Number(row.rank),
    userId: row.userId,
    username: row.username,
    displayName: displayNameFor(row),
    avatarUrl: row.avatarUrl,
    score: Number(row.score),
    isCurrentUser: Boolean(options.userId && row.userId === options.userId),
  }));

  const currentRow = currentRows[0];
  const currentUser: LeaderboardCurrentUser | null = currentRow
    ? {
        rank: Number(currentRow.rank),
        score: Number(currentRow.score),
        userId: currentRow.userId,
        username: currentRow.username,
        displayName: displayNameFor(currentRow),
        avatarUrl: currentRow.avatarUrl,
      }
    : null;

  return {
    metric,
    definition: leaderboardMetricDefinition(metric),
    entries,
    page,
    pageSize,
    total,
    totalPages,
    totalRankedUsers: Number(totalUsersRows[0]?.total ?? 0),
    query: search,
    currentUser,
  };
}

export interface LeaderboardPositionSummary {
  weeklyXpRank: number | null;
  totalXpRank: number | null;
  weeklyXp: number;
  totalXp: number;
}

export async function getLeaderboardPositionSummary(
  userId: string,
): Promise<LeaderboardPositionSummary> {
  const weekStart = startOfUtcWeek(new Date());
  const [stats, weeklyAgg, weeklyHigherRows, totalHigherRows] = await Promise.all([
    prisma.userStatistics.findUnique({
      where: { userId },
      select: { totalXp: true, currentStreak: true, longestStreak: true },
    }),
    prisma.activityEvent.aggregate({
      where: { userId, occurredAt: { gte: weekStart } },
      _sum: { xpAwarded: true },
    }),
    prisma.$queryRaw<CountRow[]>(Prisma.sql`
      WITH weekly AS (
        SELECT
          a."userId" AS "userId",
          u."username" AS "username",
          COALESCE(SUM(a."xpAwarded"), 0)::int AS "score"
        FROM "ActivityEvent" a
        JOIN "User" u ON u."id" = a."userId"
        WHERE a."occurredAt" >= ${weekStart} AND a."xpAwarded" > 0
        GROUP BY a."userId", u."username"
      ),
      mine AS (
        SELECT "score", "username" FROM weekly WHERE "userId" = ${userId}::uuid
      )
      SELECT COUNT(*)::int AS "total"
      FROM weekly, mine
      WHERE weekly."score" > mine."score"
        OR (weekly."score" = mine."score" AND weekly."username" < mine."username")
    `),
    prisma.$queryRaw<CountRow[]>(Prisma.sql`
      WITH mine AS (
        SELECT us."totalXp" AS "score", u."username" AS "username"
        FROM "UserStatistics" us
        JOIN "User" u ON u."id" = us."userId"
        WHERE us."userId" = ${userId}::uuid
      )
      SELECT COUNT(*)::int AS "total"
      FROM "UserStatistics" other
      JOIN "User" ou ON ou."id" = other."userId"
      CROSS JOIN mine
      WHERE other."totalXp" > mine."score"
        OR (other."totalXp" = mine."score" AND ou."username" < mine."username")
    `),
  ]);

  const weeklyXp = Number(weeklyAgg._sum.xpAwarded ?? 0);
  const totalXp = stats?.totalXp ?? 0;
  return {
    weeklyXp,
    totalXp,
    weeklyXpRank:
      weeklyXp > 0 ? Number(weeklyHigherRows[0]?.total ?? 0) + 1 : null,
    totalXpRank:
      totalXp > 0 ? Number(totalHigherRows[0]?.total ?? 0) + 1 : null,
  };
}
