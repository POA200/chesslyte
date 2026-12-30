import { readFileSync } from "node:fs";
import path from "node:path";
import { zstdDecompressSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import {
  PUZZLE_CATEGORY_DEFINITIONS,
  categorizePuzzleThemes,
  difficultyForRating,
  objectiveForPuzzle,
  primaryCategoryForThemes,
  puzzleThemeLabel,
} from "@/modules/puzzles/categories";
import {
  parsePuzzleCsvHeader,
  parsePuzzleCsvLine,
  validatePuzzleImportRecord,
} from "@/modules/puzzles/content-parse";
import {
  INITIAL_PUZZLE_RATING,
  MAX_PUZZLE_RATING,
  MIN_PUZZLE_RATING,
  PUZZLE_RATING_METHOD,
  applyPuzzleRating,
  expectedPuzzleScore,
  kFactorForRatedAttempts,
} from "@/modules/puzzles/rating";
import {
  buildPuzzleExplanation,
  buildPuzzleLineSet,
  buildPuzzleSolution,
  lineMatchesPrefix,
  matchingLinesForMove,
  matchingLinesForPrefix,
  nextExpectedMove,
  parseAcceptedLinesJson,
  puzzleSolverColorFromFen,
  replayUciLine,
} from "@/modules/puzzles/solution";
import {
  getPuzzleHint,
  normalizePuzzlePrefix,
  validatePuzzleMove,
} from "@/modules/puzzles/validator";
import { importPuzzlesFromLines } from "@/server/content/import-puzzles";

const STARTING_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const SUBSET_PATH = path.join(
  process.cwd(),
  "content",
  "puzzles",
  "lichess-puzzles.csv.zst",
);

let cachedSubset: { header: string; rows: string[] } | null = null;

function loadSubsetLines(): { header: string; rows: string[] } {
  if (cachedSubset) return cachedSubset;
  const text = zstdDecompressSync(readFileSync(SUBSET_PATH)).toString("utf8");
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const [header, ...rows] = lines;
  cachedSubset = { header, rows };
  return cachedSubset;
}

describe("puzzle categories and metadata", () => {
  it("defines every required puzzle category", () => {
    const labels = PUZZLE_CATEGORY_DEFINITIONS.map((item) => item.id);
    expect(labels).toEqual(
      expect.arrayContaining([
        "mate-in-1",
        "mate-in-2",
        "mate-in-3",
        "mate-in-4-plus",
        "forks",
        "pins",
        "skewers",
        "discovered-attacks",
        "double-attacks",
        "deflection",
        "decoy",
        "clearance",
        "zwischenzug",
        "back-rank-tactics",
        "hanging-pieces",
        "trapped-pieces",
        "promotion-tactics",
        "sacrifices",
        "defensive-tactics",
        "endgame-tactics",
        "advanced-combinations",
      ]),
    );
    expect(PUZZLE_CATEGORY_DEFINITIONS).toHaveLength(21);
  });

  it("maps multiple Lichess themes and derives objectives", () => {
    expect(
      categorizePuzzleThemes([
        "mateIn2",
        "sacrifice",
        "fork",
        "endgame",
      ]),
    ).toEqual(
      expect.arrayContaining(["mate-in-2", "forks", "sacrifices", "endgame-tactics"]),
    );
    expect(primaryCategoryForThemes(["sacrifice", "deflection"])).toBe("deflection");
    expect(objectiveForPuzzle(["mateIn1"])).toBe("Mate in 1");
    expect(objectiveForPuzzle(["mateIn4"])).toBe("Mate in 4");
    expect(objectiveForPuzzle(["defensiveMove"])).toBe("Find the defensive resource");
    expect(objectiveForPuzzle(["fork"])).toBe("Find the best move");
    expect(categorizePuzzleThemes(["attraction"])).toContain("decoy");
    expect(categorizePuzzleThemes(["intermezzo"])).toContain("zwischenzug");
    expect(categorizePuzzleThemes(["veryLong"])).toContain("advanced-combinations");
    expect(categorizePuzzleThemes(["doubleCheck"])).toContain("double-attacks");
    expect(categorizePuzzleThemes(["backRankMate"])).toContain("back-rank-tactics");
    expect(puzzleThemeLabel("mateIn3")).toBe("Mate in 3");
    expect(puzzleThemeLabel("backRankMate")).toBe("Back-rank mate");
  });

  it("maps ratings to difficulty bands", () => {
    expect(difficultyForRating(900)).toBe("BEGINNER");
    expect(difficultyForRating(1199)).toBe("BEGINNER");
    expect(difficultyForRating(1200)).toBe("INTERMEDIATE");
    expect(difficultyForRating(1799)).toBe("INTERMEDIATE");
    expect(difficultyForRating(1800)).toBe("ADVANCED");
  });
});

describe("puzzle rating system", () => {
  it("uses an Elo-style expected score and documented method", () => {
    expect(expectedPuzzleScore(1200, 1200)).toBeCloseTo(0.5, 6);
    expect(expectedPuzzleScore(1200, 1500)).toBeLessThan(0.5);
    expect(expectedPuzzleScore(1200, 900)).toBeGreaterThan(0.5);
    expect(kFactorForRatedAttempts(0)).toBe(40);
    expect(kFactorForRatedAttempts(29)).toBe(40);
    expect(kFactorForRatedAttempts(30)).toBe(32);
    expect(kFactorForRatedAttempts(100)).toBe(24);
    expect(PUZZLE_RATING_METHOD).toContain("not an official");
    expect(PUZZLE_RATING_METHOD).toContain("first rated attempt");
  });

  it("raises rating for a win and lowers it for a loss, weighted by puzzle difficulty", () => {
    const win = applyPuzzleRating({
      currentRating: INITIAL_PUZZLE_RATING,
      puzzleRating: 1200,
      solved: true,
      ratedAttempts: 0,
    });
    expect(win.delta).toBeGreaterThan(0);
    expect(win.rating).toBeGreaterThan(INITIAL_PUZZLE_RATING);
    expect(win.peakRating).toBe(win.rating);

    const loss = applyPuzzleRating({
      currentRating: INITIAL_PUZZLE_RATING,
      puzzleRating: 1200,
      solved: false,
      ratedAttempts: 0,
    });
    expect(loss.delta).toBeLessThan(0);
    expect(loss.rating).toBeLessThan(INITIAL_PUZZLE_RATING);

    const hardWin = applyPuzzleRating({
      currentRating: 1200,
      puzzleRating: 1800,
      solved: true,
      ratedAttempts: 100,
    });
    const easyWin = applyPuzzleRating({
      currentRating: 1200,
      puzzleRating: 800,
      solved: true,
      ratedAttempts: 100,
    });
    expect(hardWin.delta).toBeGreaterThan(easyWin.delta);

    const easyLoss = applyPuzzleRating({
      currentRating: 1200,
      puzzleRating: 800,
      solved: false,
      ratedAttempts: 100,
    });
    const hardLoss = applyPuzzleRating({
      currentRating: 1200,
      puzzleRating: 1800,
      solved: false,
      ratedAttempts: 100,
    });
    expect(easyLoss.delta).toBeLessThan(hardLoss.delta);
  });

  it("clamps rating bounds and keeps the peak rating", () => {
    const atFloor = applyPuzzleRating({
      currentRating: MIN_PUZZLE_RATING,
      peakRating: 1500,
      puzzleRating: 3000,
      solved: false,
      ratedAttempts: 100,
    });
    expect(atFloor.rating).toBe(MIN_PUZZLE_RATING);
    expect(atFloor.peakRating).toBe(1500);
    expect(atFloor.delta).toBe(0);

    const atCeiling = applyPuzzleRating({
      currentRating: MAX_PUZZLE_RATING,
      peakRating: 2500,
      puzzleRating: 400,
      solved: true,
      ratedAttempts: 100,
    });
    expect(atCeiling.rating).toBe(MAX_PUZZLE_RATING);
    expect(atCeiling.peakRating).toBe(MAX_PUZZLE_RATING);
    expect(atCeiling.delta).toBe(0);
  });
});

describe("puzzle solution validation", () => {
  const sampleFen =
    "r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24";
  const sampleMoves = ["f2g3", "e6e7", "b2b1", "b3c1", "b1c1", "h6c1"];

  it("replays Lichess UCI lines and converts them to SAN", () => {
    const line = replayUciLine(sampleFen, sampleMoves);
    expect(line).not.toBeNull();
    expect(line!.moves).toHaveLength(6);
    expect(line!.moves[0].san).toBe("Bxg3");
    expect(line!.moves[0].color).toBe("black");
    expect(line!.moves[1].color).toBe("white");
    expect(line!.moves.every((move) => move.fenAfter.length > 0)).toBe(true);
    expect(replayUciLine(sampleFen, ["a1a8"])).toBeNull();
  });

  it("builds lines, prefixes, hints, and alternatives", () => {
    const lineSet = buildPuzzleLineSet(
      STARTING_FEN,
      ["e2e4", "e7e5", "g1f3", "b8c6"],
      [["d2d4", "d7d5", "c2c4"]],
    );
    expect(lineSet).not.toBeNull();
    expect(lineSet!.linesUci).toHaveLength(2);
    expect(lineSet!.mainLineSan).toEqual(["e4", "e5", "Nf3", "Nc6"]);
    expect(matchingLinesForMove(lineSet!.linesUci, [], "e2e4")).toHaveLength(1);
    expect(matchingLinesForMove(lineSet!.linesUci, [], "d2d4")).toHaveLength(1);
    expect(matchingLinesForMove(lineSet!.linesUci, [], "a2a3")).toHaveLength(0);
    expect(matchingLinesForPrefix(lineSet!.linesUci, ["e2e4", "e7e5", "g1f3"])).toHaveLength(1);
    expect(nextExpectedMove(lineSet!.linesUci, ["e2e4", "e7e5"])).toBe("g1f3");
    expect(lineMatchesPrefix(["e2e4", "e7e5"], ["e2e4"])).toBe(true);
    expect(lineMatchesPrefix(["e2e4", "e7e5"], ["e2e4", "e7e5", "g1f3"])).toBe(false);
    expect(parseAcceptedLinesJson([["a1a2"], ["bad"], "nope"])).toEqual([["a1a2"]]);
  });

  it("builds a solution and explanation from real puzzle data", () => {
    const solution = buildPuzzleSolution({
      fen: sampleFen,
      movesUci: sampleMoves,
      themes: ["crushing", "hangingPiece", "long", "middlegame"],
      sourceName: "Lichess puzzle database",
      sourceLicense: "CC0 1.0 Universal (Public Domain)",
    });
    expect(solution).not.toBeNull();
    expect(solution!.mainLineSan).toHaveLength(6);
    expect(solution!.explanation).toContain(solution!.mainLineSan[0]);
    expect(solution!.explanation).toContain("Hanging pieces");
    expect(solution!.sourceLicense).toContain("CC0");
    expect(
      buildPuzzleExplanation({
        themes: ["mateIn1"],
        mainLineSan: ["Qh7#"],
      }),
    ).toContain("Mate in 1");
  });
});

describe("Lichess puzzle CSV parsing and vendored dataset", () => {
  it(
    "contains 29,013 unique real puzzles covering every category",
    () => {
    const { header, rows } = loadSubsetLines();
    expect(rows).toHaveLength(29013);
    const parsedHeader = parsePuzzleCsvHeader(header);
    const ids = new Set<string>();
    const categoryCounts = new Map<string, number>();
    const themeSet = new Set<string>();
    let ratingMin = Infinity;
    let ratingMax = -Infinity;
    let duplicateId: string | null = null;
    let shortRow: number | null = null;
    for (const raw of rows) {
      const values = raw.split(",");
      if (values.length < 11) {
        shortRow ??= raw.length;
        continue;
      }
      const id = values[parsedHeader.index.puzzleid];
      if (ids.has(id)) duplicateId ??= id;
      ids.add(id);
      const rating = Number(values[parsedHeader.index.rating]);
      ratingMin = Math.min(ratingMin, rating);
      ratingMax = Math.max(ratingMax, rating);
      const themes = values[parsedHeader.index.themes].split(" ").filter(Boolean);
      for (const theme of themes) themeSet.add(theme);
      for (const category of categorizePuzzleThemes(themes)) {
        categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
      }
    }
    expect(shortRow).toBeNull();
    expect(duplicateId).toBeNull();
    expect(ids.size).toBe(29013);
    for (const category of PUZZLE_CATEGORY_DEFINITIONS) {
      expect(
        categoryCounts.get(category.id) ?? 0,
        `category ${category.id} must have real puzzles`,
      ).toBeGreaterThan(0);
    }
    for (const theme of [
      "mateIn1",
      "mateIn2",
      "mateIn3",
      "mateIn4",
      "mateIn5",
      "fork",
      "pin",
      "skewer",
      "discoveredAttack",
      "doubleCheck",
      "deflection",
      "attraction",
      "clearance",
      "intermezzo",
      "backRankMate",
      "hangingPiece",
      "trappedPiece",
      "promotion",
      "sacrifice",
      "defensiveMove",
      "endgame",
    ]) {
      expect(themeSet.has(theme), `theme ${theme} must be present`).toBe(true);
    }
    expect(ratingMin).toBeLessThanOrEqual(450);
    expect(ratingMax).toBeGreaterThanOrEqual(2800);

    // Validate a spread of rows end-to-end with chess.js during unit tests;
    // the importer validates every row during content import.
    for (let index = 0; index < rows.length; index += 53) {
      const record = parsePuzzleCsvLine(rows[index], parsedHeader);
      expect(validatePuzzleImportRecord(record).valid).toBe(true);
    }
    },
    30000,
  );

  it("rejects invalid FENs and illegal solution moves", () => {
    const { header } = loadSubsetLines();
    const parsedHeader = parsePuzzleCsvHeader(header);
    const valid = parsePuzzleCsvLine(
      "00008,r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24,f2g3 e6e7 b2b1 b3c1 b1c1 h6c1,1866,76,95,10675,crushing hangingPiece long middlegame,https://lichess.org/game/787zsVup/black#48,,",
      parsedHeader,
    );
    expect(valid.externalId).toBe("00008");
    expect(valid.sideToMove).toBe("WHITE");
    expect(valid.solutionSan).toHaveLength(6);
    expect(valid.sourceLicense).toContain("CC0");

    expect(() =>
      parsePuzzleCsvLine(
        "bad1,not-a-fen,f2g3 e6e7,1500,75,90,10,fork,,,",
        parsedHeader,
      ),
    ).toThrow(/Invalid FEN/);
    expect(() =>
      parsePuzzleCsvLine(
        "bad2,r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24,a1a8 e6e7,1500,75,90,10,fork,,,",
        parsedHeader,
      ),
    ).toThrow(/illegal/);
    expect(() =>
      parsePuzzleCsvLine(
        "bad3,r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24,f2g3,1500,75,90,10,fork,,,",
        parsedHeader,
      ),
    ).toThrow(/at least two plies/);
  });

  it("supports optional accepted lines and daily dates", () => {
    const { header, rows } = loadSubsetLines();
    const parsedHeader = parsePuzzleCsvHeader(`${header},AcceptedLines`);
    const row = rows[0];
    // Add an alternative legal line only if it works from the same FEN; use a
    // known custom position for deterministic validation instead.
    const customHeader = parsePuzzleCsvHeader(
      "PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate,AcceptedLines",
    );
    const record = parsePuzzleCsvLine(
      `custom1,${STARTING_FEN},e2e4 e7e5 g1f3 b8c6,900,80,95,50,fork opening,,,1608212987765,d2d4 d7d5 c2c4`,
      customHeader,
    );
    expect(record.acceptedLines).toEqual([["d2d4", "d7d5", "c2c4"]]);
    expect(record.dailyDate?.toISOString().slice(0, 10)).toBe("2020-12-17");
    expect(record.categories).toContain("forks");
    expect(record.difficulty).toBe("BEGINNER");
    expect(validatePuzzleImportRecord(record).valid).toBe(true);
    void parsedHeader;
    void row;
  });
});

describe("incremental puzzle import", () => {
  it("inserts new records, skips existing ones, and avoids duplicates", async () => {
    const { header, rows } = loadSubsetLines();
    const sampleLines = [header, rows[0], rows[1], rows[2]];
    const store = new Map<string, Record<string, unknown>>();
    let createCalls = 0;
    const fakePrisma = {
      puzzle: {
        findMany: async ({
          where,
        }: {
          where: { externalId: { in: string[] } };
        }) => {
          return where.externalId.in
            .filter((id) => store.has(id))
            .map((externalId) => ({ externalId }));
        },
        createMany: async ({
          data,
          skipDuplicates,
        }: {
          data: Array<Record<string, unknown>>;
          skipDuplicates?: boolean;
        }) => {
          createCalls += 1;
          let count = 0;
          for (const item of data) {
            const id = String(item.externalId);
            if (store.has(id)) {
              if (!skipDuplicates) throw new Error("duplicate");
              continue;
            }
            store.set(id, item);
            count += 1;
          }
          return { count };
        },
      },
    } as unknown as PrismaClient;

    const first = await importPuzzlesFromLines(
      fakePrisma,
      (async function* () {
        for (const line of [...sampleLines, rows[0]]) yield line;
      })(),
      { batchSize: 2, sourceRetrievedAt: new Date("2026-12-29T00:00:00Z") },
    );
    expect(first.inserted).toBe(3);
    expect(first.existing).toBe(1);
    expect(first.invalid).toBe(0);
    expect(store.size).toBe(3);
    expect(createCalls).toBeGreaterThan(0);
    const stored = [...store.values()][0];
    expect(stored.sourceName).toBe("Lichess puzzle database");
    expect(stored.sourceLicense).toContain("CC0");
    expect(Array.isArray(stored.movesUci)).toBe(true);
    expect(Array.isArray(stored.solution)).toBe(true);

    const second = await importPuzzlesFromLines(
      fakePrisma,
      (async function* () {
        for (const line of sampleLines) yield line;
      })(),
      { batchSize: 2 },
    );
    expect(second.inserted).toBe(0);
    expect(second.existing).toBe(3);
    expect(store.size).toBe(3);
  });
});

describe("Lichess puzzle setup move and solver side", () => {
  const sampleFen =
    "r6k/pp2r2p/4Rp1Q/3p4/8/1N1P2R1/PqP2bPP/7K b - - 0 24";
  const sampleMoves = ["f2g3", "e6e7", "b2b1", "b3c1", "b1c1", "h6c1"];
  const puzzleInput = { fen: sampleFen, movesUci: sampleMoves };

  it("treats the first Lichess move as the opponent setup move", () => {
    const lineSet = buildPuzzleLineSet(sampleFen, sampleMoves);
    expect(lineSet).not.toBeNull();
    expect(lineSet!.hasSetup).toBe(true);
    expect(lineSet!.setupUci).toBe("f2g3");
    expect(lineSet!.setupMove?.san).toBe("Bxg3");
    expect(lineSet!.setupFen).not.toBe(sampleFen);
    expect(lineSet!.solverSide).toBe("white");
    expect(lineSet!.solverColor).toBe("WHITE");
    expect(puzzleSolverColorFromFen(sampleFen)).toBe("WHITE");
  });

  it("auto-applies the setup move and validates the solver's first move", () => {
    const prefix = normalizePuzzlePrefix(puzzleInput, []);
    expect(prefix.ok).toBe(true);
    if (!prefix.ok) return;
    expect(prefix.prefix).toEqual(["f2g3"]);

    const hint = getPuzzleHint({ puzzle: puzzleInput, playedMoves: [] });
    expect(hint.ok).toBe(true);
    if (hint.ok) {
      expect(hint.data.uci).toBe("e6e7");
      expect(hint.data.from).toBe("e6");
      expect(hint.data.to).toBe("e7");
    }

    const result = validatePuzzleMove({
      puzzle: puzzleInput,
      playedMoves: [],
      move: "e6e7",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.result).toBe("correct");
    if (result.data.result === "incorrect") return;
    expect(result.data.userMove.uci).toBe("e6e7");
    expect(result.data.opponentReply?.uci).toBe("b2b1");
    expect(result.data.history).toEqual(["f2g3", "e6e7", "b2b1"]);
  });

  it("marks wrong moves retryable by default and final when requested", () => {
    const retry = validatePuzzleMove({
      puzzle: puzzleInput,
      playedMoves: ["f2g3"],
      move: "a2a3",
    });
    expect(retry.ok).toBe(true);
    if (!retry.ok) return;
    expect(retry.data.result).toBe("incorrect");
    if (retry.data.result !== "incorrect") return;
    expect(retry.data.retryable).toBe(true);

    const final = validatePuzzleMove({
      puzzle: puzzleInput,
      playedMoves: ["f2g3"],
      move: "a2a3",
      finalizeIncorrect: true,
    });
    expect(final.ok).toBe(true);
    if (!final.ok) return;
    expect(final.data.result).toBe("incorrect");
    if (final.data.result !== "incorrect") return;
    expect(final.data.retryable).toBe(false);
  });

  it("solves the full line and rejects prefixes without the setup move", () => {
    const solved = validatePuzzleMove({
      puzzle: puzzleInput,
      playedMoves: ["f2g3", "e6e7", "b2b1", "b3c1", "b1c1"],
      move: "h6c1",
    });
    expect(solved.ok).toBe(true);
    if (!solved.ok) return;
    expect(solved.data.result).toBe("solved");
    if (solved.data.result === "incorrect") return;
    expect(solved.data.history).toEqual(sampleMoves);

    const desynced = normalizePuzzlePrefix(
      { fen: sampleFen, movesUci: sampleMoves },
      ["e6e7"],
    );
    expect(desynced.ok).toBe(false);
    if (!desynced.ok) expect(desynced.error).toMatch(/out of sync/i);
  });

  it("supports direct non-setup positions with a single solver move", () => {
    const direct = { fen: STARTING_FEN, movesUci: ["e2e4"] };
    const lineSet = buildPuzzleLineSet(direct.fen, direct.movesUci);
    expect(lineSet?.hasSetup).toBe(false);
    expect(lineSet?.solverSide).toBe("white");
    const result = validatePuzzleMove({
      puzzle: direct,
      playedMoves: [],
      move: "e2e4",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.result).toBe("solved");
  });
});
