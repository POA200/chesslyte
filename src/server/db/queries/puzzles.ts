import "server-only";
import type { Difficulty, Prisma as PrismaTypes, PuzzleMode } from "@/generated/prisma/client";
import {
  PUZZLE_CATEGORY_DEFINITIONS,
  getPuzzleCategory,
  objectiveForPuzzle,
  puzzleThemeLabel,
} from "@/modules/puzzles/categories";
import {
  parseAcceptedLinesJson,
  puzzleSetupFromLine,
  buildPuzzleSolution,
} from "@/modules/puzzles/solution";
import {
  PUZZLE_MODE_LABELS,
  trainingModeToDb,
  type DailyActivityPoint,
  type PuzzleAttemptHistoryItem,
  type PuzzleClientPayload,
  type PuzzleDashboardData,
  type PuzzleProgressSummary,
  type PuzzleRatingHistoryPoint,
  type PuzzleSelectionFilters,
  type PuzzleSelectionResult,
  type PuzzleSessionHistoryItem,
  type PuzzleSolution,
  type PuzzleThemeExplorerItem,
  type PuzzleThemePerformance,
  type PuzzleTrainingMode,
} from "@/modules/puzzles/types";
import {
  addDaysToKey,
  dateKeyToDateOnly,
  dateOnlyToKey,
  normalizeTimeZone,
  toLocalDateKey,
} from "@/modules/progress/timezone";
import { prisma } from "@/server/db/client";

export const PUZZLE_CLIENT_SELECT = {
  id: true,
  externalId: true,
  fen: true,
  movesUci: true,
  rating: true,
  ratingDeviation: true,
  popularity: true,
  nbPlays: true,
  difficulty: true,
  sideToMove: true,
  themes: true,
  categories: true,
  primaryCategory: true,
  objective: true,
  gameUrl: true,
  openingTags: true,
  dailyDate: true,
  sourceName: true,
  sourceUrl: true,
  sourceLicense: true,
  sourceNotes: true,
} as const;

type PuzzleClientRow = PrismaTypes.PuzzleGetPayload<{
  select: typeof PUZZLE_CLIENT_SELECT;
}>;

export function toPuzzleClientPayload(puzzle: PuzzleClientRow): PuzzleClientPayload {
  const setup = puzzleSetupFromLine(puzzle.fen, puzzle.movesUci ?? []);
  const sideToMove = setup.solverColor;
  const setupMove = setup.setupMove
    ? {
        uci: setup.setupMove.uci,
        san: setup.setupMove.san,
        from: setup.setupMove.from,
        to: setup.setupMove.to,
        promotion: setup.setupMove.uci[4] ?? null,
        color: setup.setupMove.color,
        moveNumber: setup.setupMove.moveNumber,
        fenAfter: setup.setupMove.fenAfter,
      }
    : null;
  const categoryLabels = puzzle.categories
    .map((id) => getPuzzleCategory(id)?.label)
    .filter((label): label is string => Boolean(label));
  return {
    id: puzzle.id,
    externalId: puzzle.externalId,
    fen: puzzle.fen,
    rating: puzzle.rating,
    ratingDeviation: puzzle.ratingDeviation,
    popularity: puzzle.popularity,
    nbPlays: puzzle.nbPlays,
    difficulty: puzzle.difficulty,
    sideToMove,
    setupMove,
    setupFen: setup.setupFen,
    themes: puzzle.themes,
    themeLabels: puzzle.themes.map(puzzleThemeLabel),
    categories: puzzle.categories,
    categoryLabels,
    primaryCategory: puzzle.primaryCategory,
    objective: puzzle.objective ?? objectiveForPuzzle(puzzle.themes),
    gameUrl: puzzle.gameUrl,
    openingTags: puzzle.openingTags,
    dailyDate: puzzle.dailyDate ? puzzle.dailyDate.toISOString().slice(0, 10) : null,
    sourceName: puzzle.sourceName,
    sourceUrl: puzzle.sourceUrl,
    sourceLicense: puzzle.sourceLicense,
    sourceNotes: puzzle.sourceNotes,
  };
}

function utcDateOnly(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

function dateKey(date: Date): string {
  return utcDateOnly(date).toISOString().slice(0, 10);
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export async function getPuzzleForAttempt(puzzleId: string) {
  return prisma.puzzle.findFirst({
    where: { id: puzzleId, isPublished: true },
    select: {
      id: true,
      externalId: true,
      fen: true,
      rating: true,
      themes: true,
      categories: true,
      objective: true,
      primaryCategory: true,
      difficulty: true,
      sideToMove: true,
      movesUci: true,
      acceptedLines: true,
      sourceName: true,
      sourceUrl: true,
      sourceLicense: true,
      sourceNotes: true,
    },
  });
}

export function solutionForPuzzleRow(
  puzzle: NonNullable<Awaited<ReturnType<typeof getPuzzleForAttempt>>>,
): PuzzleSolution | null {
  return buildPuzzleSolution({
    fen: puzzle.fen,
    movesUci: puzzle.movesUci,
    acceptedLines: parseAcceptedLinesJson(puzzle.acceptedLines),
    themes: puzzle.themes,
    sourceName: puzzle.sourceName,
    sourceUrl: puzzle.sourceUrl,
    sourceLicense: puzzle.sourceLicense,
    sourceNotes: puzzle.sourceNotes,
  });
}

async function pickRandomPuzzleWhere(
  where: PrismaTypes.PuzzleWhereInput,
): Promise<PuzzleClientRow | null> {
  const count = await prisma.puzzle.count({ where });
  if (count === 0) return null;
  const skip = Math.floor(Math.random() * count);
  return prisma.puzzle.findFirst({
    where,
    orderBy: { externalId: "asc" },
    skip,
    select: PUZZLE_CLIENT_SELECT,
  });
}

function filterWhere(filters: PuzzleSelectionFilters): PrismaTypes.PuzzleWhereInput {
  const where: PrismaTypes.PuzzleWhereInput = { isPublished: true };
  const excludeIds = (filters.excludeIds ?? []).filter(
    (id) => typeof id === "string" && id.length > 0,
  );
  if (excludeIds.length > 0) {
    where.id = { notIn: [...new Set(excludeIds)].slice(0, 500) };
  }
  if (filters.theme && getPuzzleCategory(filters.theme)) {
    where.categories = { has: filters.theme };
  }
  if (filters.difficulty) {
    where.difficulty = filters.difficulty;
  }
  if (filters.ratingMin !== undefined && filters.ratingMin !== null) {
    where.rating = {
      ...(typeof where.rating === "object" && where.rating !== null
        ? where.rating
        : {}),
      gte: filters.ratingMin,
    };
  }
  if (filters.ratingMax !== undefined && filters.ratingMax !== null) {
    where.rating = {
      ...(typeof where.rating === "object" && where.rating !== null
        ? where.rating
        : {}),
      lte: filters.ratingMax,
    };
  }
  return where;
}

export interface DailyPuzzleResult {
  puzzle: PuzzleClientRow | null;
  date: string;
}

export async function getDailyPuzzleRow(
  now: Date = new Date(),
): Promise<DailyPuzzleResult> {
  const dayStart = utcDateOnly(now);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  const dated = await prisma.puzzle.findFirst({
    where: {
      isPublished: true,
      dailyDate: { gte: dayStart, lt: dayEnd },
    },
    orderBy: { externalId: "asc" },
    select: PUZZLE_CLIENT_SELECT,
  });
  if (dated) return { puzzle: dated, date: dateKey(now) };

  const where: PrismaTypes.PuzzleWhereInput = { isPublished: true };
  const count = await prisma.puzzle.count({ where });
  if (count === 0) return { puzzle: null, date: dateKey(now) };
  const index = hashString(dateKey(now)) % count;
  const puzzle = await prisma.puzzle.findFirst({
    where,
    orderBy: { externalId: "asc" },
    skip: index,
    select: PUZZLE_CLIENT_SELECT,
  });
  return { puzzle, date: dateKey(now) };
}

export async function getDailyPuzzleClient(
  now: Date = new Date(),
): Promise<PuzzleClientPayload | null> {
  const { puzzle } = await getDailyPuzzleRow(now);
  return puzzle ? toPuzzleClientPayload(puzzle) : null;
}

function summary(
  progress: {
    attempts: number;
    solved: boolean;
    solvedAttempts: number;
    hintsUsed: number;
    bestTimeSeconds: number | null;
    ratedAttempted: boolean;
  } | null,
): PuzzleProgressSummary {
  return {
    attempts: progress?.attempts ?? 0,
    solved: progress?.solved ?? false,
    solvedAttempts: progress?.solvedAttempts ?? 0,
    hintsUsed: progress?.hintsUsed ?? 0,
    bestTimeSeconds: progress?.bestTimeSeconds ?? null,
    ratedAttempted: progress?.ratedAttempted ?? false,
  };
}

interface CategoryAggregateRow {
  category: string;
  count: number;
  averageRating: number | null;
  minRating: number | null;
  maxRating: number | null;
}

async function getCategoryDatasetStats(): Promise<Map<string, CategoryAggregateRow>> {
  const rows = await prisma.$queryRaw<CategoryAggregateRow[]>`
    SELECT
      category,
      COUNT(*)::int AS "count",
      AVG("rating")::float AS "averageRating",
      MIN("rating")::int AS "minRating",
      MAX("rating")::int AS "maxRating"
    FROM "Puzzle", unnest("categories") AS category
    WHERE "isPublished" = true
    GROUP BY category
  `;
  return new Map(rows.map((row) => [row.category, row]));
}

interface UserCategoryAggregateRow {
  category: string;
  attempts: number;
  solvedAttempts: number;
  totalTimeSeconds: number;
}

async function getUserCategoryStats(
  userId: string,
): Promise<Map<string, UserCategoryAggregateRow>> {
  const rows = await prisma.$queryRaw<UserCategoryAggregateRow[]>`
    SELECT
      category,
      SUM(p."attempts")::int AS "attempts",
      SUM(p."solvedAttempts")::int AS "solvedAttempts",
      SUM(p."totalTimeSeconds")::int AS "totalTimeSeconds"
    FROM "PuzzleProgress" p
    JOIN "Puzzle" z ON z."id" = p."puzzleId"
    CROSS JOIN LATERAL unnest(z."categories") AS category
    WHERE p."userId" = ${userId}::uuid AND p."attempts" > 0
    GROUP BY category
  `;
  return new Map(rows.map((row) => [row.category, row]));
}

function performanceFromAggregate(
  row: UserCategoryAggregateRow | undefined,
): PuzzleThemePerformance | null {
  if (!row || row.attempts <= 0) return null;
  return {
    categoryId: row.category,
    attempts: row.attempts,
    solvedAttempts: row.solvedAttempts,
    accuracy: Math.round((row.solvedAttempts / row.attempts) * 100),
    averageTimeSeconds:
      row.attempts > 0
        ? Math.round(row.totalTimeSeconds / row.attempts)
        : null,
  };
}

export async function getThemeExplorerItems(
  userId: string,
): Promise<PuzzleThemeExplorerItem[]> {
  const [datasetStats, userStats] = await Promise.all([
    getCategoryDatasetStats(),
    getUserCategoryStats(userId),
  ]);
  return PUZZLE_CATEGORY_DEFINITIONS.map((definition) => {
    const dataset = datasetStats.get(definition.id);
    const user = performanceFromAggregate(userStats.get(definition.id));
    return {
      id: definition.id,
      label: definition.label,
      description: definition.description,
      puzzleCount: dataset?.count ?? 0,
      averageRating: dataset?.averageRating ?? null,
      minRating: dataset?.minRating ?? null,
      maxRating: dataset?.maxRating ?? null,
      user,
    };
  });
}

export async function selectPuzzleForSession(input: {
  userId: string;
  mode: PuzzleTrainingMode;
  filters?: PuzzleSelectionFilters;
}): Promise<PuzzleSelectionResult> {
  const { userId, mode } = input;
  const filters = input.filters ?? {};

  if (filters.puzzleId) {
    const specific = await prisma.puzzle.findFirst({
      where: { id: filters.puzzleId, isPublished: true },
      select: PUZZLE_CLIENT_SELECT,
    });
    if (specific) return { puzzle: toPuzzleClientPayload(specific), reason: "ok" };
    return {
      puzzle: null,
      reason: "not-found",
      message: "That puzzle could not be found in the dataset.",
    };
  }

  const [stats, settings] = await Promise.all([
    prisma.userStatistics.findUnique({ where: { userId } }),
    prisma.userSettings.findUnique({ where: { userId } }),
  ]);
  const userRating = stats?.puzzleRating ?? 1200;
  const preferredDifficulty: Difficulty =
    settings?.puzzleDifficulty ?? "INTERMEDIATE";

  if (mode === "daily") {
    const { puzzle, date } = await getDailyPuzzleRow();
    if (!puzzle) {
      return {
        puzzle: null,
        reason: "exhausted",
        message: "No daily puzzle is available in the current dataset.",
      };
    }
    const exclude = new Set(filters.excludeIds ?? []);
    if (exclude.has(puzzle.id)) {
      return {
        puzzle: null,
        reason: "exhausted",
        message: `You already completed the Daily Challenge for ${date}. Come back tomorrow or try another mode.`,
      };
    }
    return { puzzle: toPuzzleClientPayload(puzzle), reason: "ok" };
  }

  if (mode === "mistake") {
    const where: PrismaTypes.PuzzleProgressWhereInput = {
      userId,
      attempts: { gt: 0 },
      solved: false,
      puzzle: { isPublished: true },
    };
    const excludeIds = (filters.excludeIds ?? []).slice(0, 500);
    if (excludeIds.length > 0) where.puzzleId = { notIn: excludeIds };
    const failed = await prisma.puzzleProgress.findMany({
      where,
      orderBy: { lastAttemptedAt: "desc" },
      take: 60,
      include: { puzzle: { select: PUZZLE_CLIENT_SELECT } },
    });
    if (failed.length === 0) {
      return {
        puzzle: null,
        reason: "no-mistakes",
        message:
          "No unsolved mistakes are waiting in your review queue. Failed rated, casual, and practice attempts appear here automatically.",
      };
    }
    const chosen = failed[Math.floor(Math.random() * failed.length)];
    return {
      puzzle: toPuzzleClientPayload(chosen.puzzle),
      reason: "ok",
    };
  }

  if (mode === "solved") {
    const where: PrismaTypes.PuzzleProgressWhereInput = {
      userId,
      solved: true,
      puzzle: { isPublished: true },
    };
    const excludeIds = (filters.excludeIds ?? []).slice(0, 500);
    if (excludeIds.length > 0) where.puzzleId = { notIn: excludeIds };
    const solved = await prisma.puzzleProgress.findMany({
      where,
      orderBy: { solvedAt: "asc" },
      take: 60,
      include: { puzzle: { select: PUZZLE_CLIENT_SELECT } },
    });
    if (solved.length === 0) {
      return {
        puzzle: null,
        reason: "no-solved",
        message:
          "No solved puzzles yet. Solve a puzzle first, then it will appear here for review.",
      };
    }
    const chosen = solved[Math.floor(Math.random() * solved.length)];
    return { puzzle: toPuzzleClientPayload(chosen.puzzle), reason: "ok" };
  }

  if (mode === "recommended") {
    const themeItems = await getThemeExplorerItems(userId);
    const weak = themeItems
      .filter((item) => item.user && item.user.attempts >= 2)
      .sort((a, b) => (a.user!.accuracy - b.user!.accuracy) || (b.user!.attempts - a.user!.attempts))
      .filter((item) => (item.user?.accuracy ?? 100) < 75)
      .slice(0, 3)
      .map((item) => item.id);
    const focusThemes = weak;
    const excludeIds = (filters.excludeIds ?? []).slice(0, 500);
    const avoidIds = excludeIds.length ? { notIn: excludeIds } : undefined;
    const progressAvoidSolved: PrismaTypes.PuzzleWhereInput = {
      isPublished: true,
      ...(avoidIds ? { id: avoidIds } : {}),
      progress: { none: { userId, solved: true } },
    };

    // First recommendation priority: puzzles the user previously got wrong.
    const mistakeRows = await prisma.puzzleProgress.findMany({
      where: {
        userId,
        attempts: { gt: 0 },
        solved: false,
        puzzle: {
          isPublished: true,
          ...(avoidIds ? { id: avoidIds } : {}),
          rating: { gte: userRating - 450, lte: userRating + 450 },
        },
      },
      orderBy: { lastAttemptedAt: "desc" },
      take: 40,
      include: { puzzle: { select: PUZZLE_CLIENT_SELECT } },
    });
    if (mistakeRows.length > 0) {
      const chosenMistake =
        mistakeRows[Math.floor(Math.random() * mistakeRows.length)];
      return {
        puzzle: toPuzzleClientPayload(chosenMistake.puzzle),
        reason: "ok",
        focusThemes,
        message:
          "Selected from your previous mistakes near your puzzle rating." +
          (focusThemes.length > 0
            ? ` Weak themes: ${focusThemes
                .map((id) => getPuzzleCategory(id)?.label ?? id)
                .join(", ")}.`
            : ""),
      };
    }

    const candidates: PrismaTypes.PuzzleWhereInput[] = [];
    if (focusThemes.length > 0) {
      candidates.push({
        ...progressAvoidSolved,
        categories: { hasSome: focusThemes },
        rating: { gte: userRating - 300, lte: userRating + 300 },
      });
      candidates.push({
        ...progressAvoidSolved,
        categories: { hasSome: focusThemes },
      });
    }
    candidates.push({
      ...progressAvoidSolved,
      difficulty: preferredDifficulty,
      rating: { gte: userRating - 250, lte: userRating + 250 },
    });
    candidates.push({
      ...progressAvoidSolved,
      rating: { gte: userRating - 300, lte: userRating + 300 },
    });
    candidates.push({ ...progressAvoidSolved });
    candidates.push(filterWhere(filters));
    for (const where of candidates) {
      const picked = await pickRandomPuzzleWhere(where);
      if (picked) {
        return {
          puzzle: toPuzzleClientPayload(picked),
          reason: "ok",
          focusThemes,
          message:
            focusThemes.length > 0
              ? `Recommended from your weakest themes (${focusThemes
                  .map((id) => getPuzzleCategory(id)?.label ?? id)
                  .join(", ")}) and ${preferredDifficulty.toLowerCase()} difficulty preference.`
              : `Recommended near your puzzle rating with your ${preferredDifficulty.toLowerCase()} difficulty preference.`,
        };
      }
    }
    return {
      puzzle: null,
      reason: "exhausted",
      message: "No unattempted puzzles are currently available for recommendations.",
    };
  }

  if (mode === "rated") {
    const base = filterWhere({ ...filters, theme: null, difficulty: null });
    const excludeSolved: PrismaTypes.PuzzleWhereInput = {
      ...base,
      progress: { none: { userId, ratedAttempted: true } },
    };
    const ranges: Array<[number, number]> = [
      [userRating - 250, userRating + 250],
      [userRating - 500, userRating + 500],
      [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY],
    ];
    // Prefer puzzles this user has never solved when looking for a rated test.
    for (const [min, max] of ranges) {
      const where: PrismaTypes.PuzzleWhereInput = {
        ...excludeSolved,
        rating: {
          ...(Number.isFinite(min) ? { gte: min } : {}),
          ...(Number.isFinite(max) ? { lte: max } : {}),
        },
      };
      const preferred = await pickRandomPuzzleWhere({
        ...where,
        progress: {
          none: {
            userId,
            OR: [{ ratedAttempted: true }, { solved: true }],
          },
        },
      });
      if (preferred) return { puzzle: toPuzzleClientPayload(preferred), reason: "ok" };
      const any = await pickRandomPuzzleWhere(where);
      if (any) return { puzzle: toPuzzleClientPayload(any), reason: "ok" };
    }
    return {
      puzzle: null,
      reason: "exhausted",
      message:
        "You have completed every available rated puzzle in the current dataset. Try casual, theme, or review modes instead.",
    };
  }

  if (mode === "theme" && !getPuzzleCategory(filters.theme ?? "")) {
    return {
      puzzle: null,
      reason: "not-found",
      message: "Choose a valid tactical theme.",
    };
  }

  const where = filterWhere(filters);
  const picked = await pickRandomPuzzleWhere(where);
  if (picked) return { puzzle: toPuzzleClientPayload(picked), reason: "ok" };

  const hasFilters =
    Boolean(filters.theme) ||
    Boolean(filters.difficulty) ||
    filters.ratingMin !== undefined ||
    filters.ratingMax !== undefined ||
    (filters.excludeIds?.length ?? 0) > 0;
  return {
    puzzle: null,
    reason: "exhausted",
    message: hasFilters
      ? "No matching puzzles remain with the current filters and session history. Adjust the filters or start a fresh session."
      : "No puzzles are available in the database. Import the Lichess puzzle dataset first.",
  };
}

export async function getPuzzleDifficultyPreference(
  userId: string,
): Promise<Difficulty> {
  const settings = await prisma.userSettings.findUnique({
    where: { userId },
    select: { puzzleDifficulty: true },
  });
  return settings?.puzzleDifficulty ?? "INTERMEDIATE";
}

export async function getUserPuzzleStats(userId: string) {
  const stats = await prisma.userStatistics.findUnique({ where: { userId } });
  return {
    rating: stats?.puzzleRating ?? 1200,
    peakRating: stats?.puzzlePeakRating ?? 1200,
    ratedAttempts: stats?.puzzleRatedAttempts ?? 0,
    ratedSolved: stats?.puzzleRatedSolved ?? 0,
  };
}

function toRatingPoint(row: {
  id: string;
  rating: number;
  ratingBefore: number;
  ratingChange: number;
  recordedAt: Date;
  puzzleId: string | null;
  mode: PuzzleMode;
  puzzle?: { externalId: string | null; rating: number } | null;
}): PuzzleRatingHistoryPoint {
  return {
    id: row.id,
    rating: row.rating,
    ratingBefore: row.ratingBefore,
    ratingChange: row.ratingChange,
    recordedAt: row.recordedAt.toISOString(),
    puzzleId: row.puzzleId,
    puzzleExternalId: row.puzzle?.externalId ?? null,
    puzzleRating: row.puzzle?.rating ?? null,
    mode: row.mode,
  };
}

function toAttemptHistoryItem(row: {
  id: string;
  puzzleId: string;
  solved: boolean;
  mode: PuzzleMode;
  rated: boolean;
  ratingBefore: number | null;
  ratingAfter: number | null;
  ratingDelta: number | null;
  timeSpentSeconds: number | null;
  hintsUsed: number;
  attemptedAt: Date;
  puzzle: {
    externalId: string | null;
    rating: number;
    difficulty: Difficulty;
    themes: string[];
  };
}): PuzzleAttemptHistoryItem {
  return {
    id: row.id,
    puzzleId: row.puzzleId,
    externalId: row.puzzle.externalId,
    puzzleRating: row.puzzle.rating,
    difficulty: row.puzzle.difficulty,
    themes: row.puzzle.themes,
    themeLabels: row.puzzle.themes.map(puzzleThemeLabel),
    categories: [],
    solved: row.solved,
    mode: row.mode,
    rated: row.rated,
    ratingBefore: row.ratingBefore,
    ratingAfter: row.ratingAfter,
    ratingDelta: row.ratingDelta,
    timeSpentSeconds: row.timeSpentSeconds,
    hintsUsed: row.hintsUsed,
    attemptedAt: row.attemptedAt.toISOString(),
  };
}

export async function getPuzzleDashboardData(
  userId: string,
): Promise<PuzzleDashboardData> {
  const now = new Date();
  const settings = await prisma.userSettings.findUnique({
    where: { userId },
    select: { timezone: true },
  });
  const timeZone = normalizeTimeZone(settings?.timezone);
  const todayKey = toLocalDateKey(now, timeZone);
  const today = dateKeyToDateOnly(todayKey);
  const activityStart = dateKeyToDateOnly(addDaysToKey(todayKey, -13));

  const [
    stats,
    themePerformance,
    ratingHistoryRows,
    activityRows,
    recentAttemptRows,
    totalAttempts,
    solvedAttempts,
    solvedAverage,
    mistakeCount,
    solvedCount,
    datasetAggregate,
    datasetSource,
    dailyPuzzle,
  ] = await Promise.all([
    prisma.userStatistics.findUnique({ where: { userId } }),
    getThemeExplorerItems(userId),
    prisma.puzzleRatingHistory.findMany({
      where: { userId },
      orderBy: { recordedAt: "asc" },
      take: 200,
      include: { puzzle: { select: { externalId: true, rating: true } } },
    }),
    prisma.dailyActivity.findMany({
      where: { userId, date: { gte: activityStart, lte: today } },
      orderBy: { date: "asc" },
      select: { date: true, puzzlesAttempted: true, puzzlesSolved: true },
    }),
    prisma.puzzleAttempt.findMany({
      where: { userId },
      orderBy: { attemptedAt: "desc" },
      take: 8,
      include: {
        puzzle: {
          select: { externalId: true, rating: true, difficulty: true, themes: true },
        },
      },
    }),
    prisma.puzzleAttempt.count({ where: { userId } }),
    prisma.puzzleAttempt.count({ where: { userId, solved: true } }),
    prisma.puzzleAttempt.aggregate({
      where: { userId, solved: true, timeSpentSeconds: { not: null } },
      _avg: { timeSpentSeconds: true },
    }),
    prisma.puzzleProgress.count({
      where: { userId, attempts: { gt: 0 }, solved: false },
    }),
    prisma.puzzleProgress.count({ where: { userId, solved: true } }),
    prisma.puzzle.aggregate({
      where: { isPublished: true },
      _count: { _all: true },
      _min: { rating: true },
      _max: { rating: true },
    }),
    prisma.puzzle.findFirst({
      where: { isPublished: true, sourceName: { not: null } },
      orderBy: { externalId: "asc" },
      select: { sourceName: true, sourceUrl: true, sourceLicense: true, sourceRetrievedAt: true },
    }),
    getDailyPuzzleClient(now),
  ]);

  const eligibleThemes = themePerformance.filter(
    (item) => item.user && item.user.attempts >= 2,
  );
  const strongestThemes = [...eligibleThemes]
    .sort((a, b) => (b.user!.accuracy - a.user!.accuracy) || (b.user!.attempts - a.user!.attempts))
    .slice(0, 3);
  const weakestThemes = [...eligibleThemes]
    .sort((a, b) => (a.user!.accuracy - b.user!.accuracy) || (b.user!.attempts - a.user!.attempts))
    .slice(0, 3);
  const recommendedFocusThemes = weakestThemes
    .filter((item) => (item.user?.accuracy ?? 100) < 75)
    .slice(0, 3);
  const focusSource = recommendedFocusThemes.length > 0 ? recommendedFocusThemes : weakestThemes;

  const activityMap = new Map(
    activityRows.map((row) => [
      dateOnlyToKey(row.date),
      { attempts: row.puzzlesAttempted, solved: row.puzzlesSolved },
    ]),
  );
  const dailyActivity: DailyActivityPoint[] = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const key = addDaysToKey(todayKey, -offset);
    const activity = activityMap.get(key);
    dailyActivity.push({
      date: key,
      attempts: activity?.attempts ?? 0,
      solved: activity?.solved ?? 0,
    });
  }

  const ratedAttempts = stats?.puzzleRatedAttempts ?? 0;
  const ratedSolved = stats?.puzzleRatedSolved ?? 0;
  const averageTime = solvedAverage._avg.timeSpentSeconds;
  const averageSolveTimeSeconds =
    averageTime !== null && averageTime !== undefined ? Math.round(averageTime) : null;

  return {
    stats: {
      rating: stats?.puzzleRating ?? 1200,
      peakRating: stats?.puzzlePeakRating ?? 1200,
      ratedAttempts,
      ratedSolved,
      ratedAccuracy:
        ratedAttempts > 0 ? Math.round((ratedSolved / ratedAttempts) * 100) : 0,
      totalAttempts,
      totalSolvedAttempts: solvedAttempts,
      accuracy:
        totalAttempts > 0
          ? Math.round((solvedAttempts / totalAttempts) * 100)
          : 0,
      averageSolveTimeSeconds,
      averageTimeSeconds: averageSolveTimeSeconds,
      uniqueSolved: solvedCount,
    },
    themePerformance,
    strongestThemes,
    weakestThemes,
    ratingHistory: ratingHistoryRows.map(toRatingPoint),
    dailyActivity,
    recentAttempts: recentAttemptRows.map(toAttemptHistoryItem),
    mistakeCount,
    solvedCount,
    recommendedFocusThemes: focusSource.map((item) => item.id),
    recommendedFocusLabels: focusSource.map((item) => item.label),
    dailyPuzzle,
    dataset: {
      totalPuzzles: datasetAggregate._count._all,
      minRating: datasetAggregate._min.rating,
      maxRating: datasetAggregate._max.rating,
      sourceName: datasetSource?.sourceName ?? null,
      sourceUrl: datasetSource?.sourceUrl ?? null,
      sourceLicense: datasetSource?.sourceLicense ?? null,
      retrievedAt: datasetSource?.sourceRetrievedAt?.toISOString() ?? null,
    },
  };
}

export interface PuzzleHistoryQuery {
  result?: "all" | "solved" | "failed";
  mode?: PuzzleMode | "all";
  limit?: number;
}

export async function getPuzzleHistoryData(
  userId: string,
  query: PuzzleHistoryQuery = {},
) {
  const limit = Math.max(1, Math.min(200, query.limit ?? 80));
  const where: PrismaTypes.PuzzleAttemptWhereInput = { userId };
  if (query.result === "solved") where.solved = true;
  if (query.result === "failed") where.solved = false;
  if (query.mode && query.mode !== "all") where.mode = query.mode;

  const [attempts, total, sessions] = await Promise.all([
    prisma.puzzleAttempt.findMany({
      where,
      orderBy: { attemptedAt: "desc" },
      take: limit,
      include: {
        puzzle: {
          select: { externalId: true, rating: true, difficulty: true, themes: true },
        },
      },
    }),
    prisma.puzzleAttempt.count({ where }),
    prisma.puzzleSession.findMany({
      where: { userId, endedAt: { not: null } },
      orderBy: { startedAt: "desc" },
      take: 12,
      select: {
        id: true,
        mode: true,
        startedAt: true,
        endedAt: true,
        durationSeconds: true,
        score: true,
        attempted: true,
        solved: true,
        bestStreak: true,
      },
    }),
  ]);

  return {
    total,
    attempts: attempts.map(toAttemptHistoryItem),
    sessions: sessions.map(
      (session): PuzzleSessionHistoryItem => ({
        id: session.id,
        mode: session.mode,
        startedAt: session.startedAt.toISOString(),
        endedAt: session.endedAt ? session.endedAt.toISOString() : null,
        durationSeconds: session.durationSeconds,
        score: session.score,
        attempted: session.attempted,
        solved: session.solved,
        bestStreak: session.bestStreak,
      }),
    ),
  };
}

export async function getPuzzleRatingData(userId: string) {
  const [stats, rows, attemptsCount] = await Promise.all([
    prisma.userStatistics.findUnique({ where: { userId } }),
    prisma.puzzleRatingHistory.findMany({
      where: { userId },
      orderBy: { recordedAt: "asc" },
      take: 500,
      include: { puzzle: { select: { externalId: true, rating: true } } },
    }),
    prisma.puzzleAttempt.count({ where: { userId, mode: "RATED" } }),
  ]);
  const ratedAttempts = stats?.puzzleRatedAttempts ?? 0;
  const ratedSolved = stats?.puzzleRatedSolved ?? 0;
  return {
    stats: {
      rating: stats?.puzzleRating ?? 1200,
      peakRating: stats?.puzzlePeakRating ?? 1200,
      ratedAttempts,
      ratedSolved,
      ratedAccuracy:
        ratedAttempts > 0 ? Math.round((ratedSolved / ratedAttempts) * 100) : 0,
      ratedAttemptTotal: attemptsCount,
    },
    history: rows.map(toRatingPoint),
  };
}

export async function getMistakePuzzles(userId: string) {
  const rows = await prisma.puzzleProgress.findMany({
    where: {
      userId,
      attempts: { gt: 0 },
      solved: false,
      puzzle: { isPublished: true },
    },
    orderBy: { lastAttemptedAt: "desc" },
    take: 50,
    include: { puzzle: { select: PUZZLE_CLIENT_SELECT } },
  });
  return rows.map((row) => ({
    puzzle: toPuzzleClientPayload(row.puzzle),
    attempts: row.attempts,
    lastAttemptedAt: row.lastAttemptedAt?.toISOString() ?? null,
    hintsUsed: row.hintsUsed,
  }));
}

export async function getPreviouslySolvedPuzzles(userId: string) {
  const rows = await prisma.puzzleProgress.findMany({
    where: { userId, solved: true, puzzle: { isPublished: true } },
    orderBy: { solvedAt: "desc" },
    take: 50,
    include: { puzzle: { select: PUZZLE_CLIENT_SELECT } },
  });
  return rows.map((row) => ({
    puzzle: toPuzzleClientPayload(row.puzzle),
    solvedAt: row.solvedAt?.toISOString() ?? null,
    attempts: row.attempts,
    bestTimeSeconds: row.bestTimeSeconds,
  }));
}

export { PUZZLE_MODE_LABELS, trainingModeToDb, summary as puzzleProgressSummary };
