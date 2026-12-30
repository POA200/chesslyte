import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import {
  CLASSIFICATION_RULES_DESCRIPTION,
  DEFAULT_REVIEW_SETTINGS,
  classifyReviewMove,
  reviewGameMoves,
  type EvaluatedPosition,
  type PositionAnalyzer,
} from "@/modules/analysis/review";
import {
  identifyOpening,
  matchesOpeningBookPrefix,
  openingBookMatchedPlies,
} from "@/modules/analysis/openings";
import {
  PgnImportError,
  describePgnGame,
  parsePgnGame,
  validatePgn,
} from "@/modules/analysis/pgn";
import {
  REVIEW_CACHE_LIMIT,
  buildReviewCacheKey,
  readCachedReview,
  writeCachedReview,
  type ReviewCacheStorage,
} from "@/modules/analysis/cache";
import { ChessGame, STARTING_FEN, type MoveInput } from "@/modules/chess/game";
import type { EngineAnalysisResult, EngineScore } from "@/modules/engine/types";
import { sideToMoveFromFen } from "@/modules/engine/evaluation";

function movesFromSan(sans: readonly string[]): MoveInput[] {
  const chess = new Chess();
  return sans.map((san) => {
    const move = chess.move(san);
    return { from: move.from, to: move.to } as MoveInput;
  });
}

function analysisResult(
  fen: string,
  score: EngineScore,
  bestMove: string | null,
): EngineAnalysisResult {
  return {
    fen,
    sideToMove: sideToMoveFromFen(fen),
    depth: 12,
    seldepth: 14,
    nodes: 1200,
    nps: 12000,
    timeMs: 100,
    hashfull: 1,
    lines: [
      {
        multipv: 1,
        depth: 12,
        seldepth: 14,
        score,
        pv: bestMove ? [bestMove] : [],
        nodes: 1200,
        nps: 12000,
        timeMs: 100,
        hashfull: 1,
      },
    ],
    bestMove,
    ponder: null,
    cancelled: false,
    completed: true,
    elapsedMs: 100,
  };
}

function legalBestMove(fen: string): string | null {
  const chess = new Chess(fen);
  const move = chess.moves({ verbose: true })[0];
  return move ? `${move.from}${move.to}${move.promotion ?? ""}` : null;
}

describe("opening book prefix helpers", () => {
  it("reports the longest matched opening prefix and continuing book membership", () => {
    const inBook = ["e4", "e5", "Nf3", "Nc6", "Bb5"];
    expect(identifyOpening(inBook)?.matchedPlies).toBe(5);
    expect(openingBookMatchedPlies(inBook)).toBe(5);
    expect(matchesOpeningBookPrefix(inBook)).toBe(true);
    expect(
      matchesOpeningBookPrefix([...inBook, "a6", "Ba4", "Nf6"]),
    ).toBe(true);
    expect(
      matchesOpeningBookPrefix([...inBook, "Qf6", "Qxf6"]),
    ).toBe(false);
  });
});

describe("enhanced move classification", () => {
  function evaluated(
    fen: string,
    whiteCp: number,
    bestMove: string | null,
    scoreType: "cp" | "mate" = "cp",
  ): EvaluatedPosition {
    return {
      fen,
      score: { type: scoreType, value: whiteCp },
      whiteCp,
      bestMove,
      depth: 10,
      terminal: null,
      winner: null,
    };
  }

  function recordFrom(fen: string, from: string, to: string) {
    const game = new ChessGame(fen);
    const result = game.tryMove({ from, to } as MoveInput);
    if (!result.ok || !result.move) {
      throw new Error(result.error ?? "illegal test move");
    }
    return result.move;
  }

  const thresholds = {
    inaccuracyThresholdCp: 50,
    mistakeThresholdCp: 100,
    blunderThresholdCp: 250,
  };

  it("documents all classification rules", () => {
    expect(CLASSIFICATION_RULES_DESCRIPTION).toContain("Brilliant");
    expect(CLASSIFICATION_RULES_DESCRIPTION).toContain("Book");
    expect(CLASSIFICATION_RULES_DESCRIPTION).toContain("Missed win");
  });

  it("classifies book moves ahead of the engine best move", () => {
    const record = recordFrom(STARTING_FEN, "e2", "e4");
    const result = classifyReviewMove({
      cpLoss: 0,
      isBestMove: true,
      isBookMove: true,
      record,
      before: evaluated(record.fenBefore, 0, "e2e4"),
      after: evaluated(record.fenAfter, 0, "e7e5"),
      classificationThresholds: thresholds,
    });
    expect(result).toBe("book");
  });

  it("classifies sacrifices that turn a non-winning position into a win as brilliant", () => {
    const fen = "4k3/8/8/8/8/3p4/4r3/4Q2K w - - 0 1";
    const record = recordFrom(fen, "e1", "e2");
    expect(record.isCapture).toBe(true);
    const result = classifyReviewMove({
      cpLoss: 0,
      isBestMove: true,
      record,
      before: evaluated(record.fenBefore, 0, "e1e2"),
      after: evaluated(record.fenAfter, 400, "d3e2"),
      classificationThresholds: thresholds,
      winningThresholdCp: 200,
    });
    expect(result).toBe("brilliant");
  });

  it("classifies non-sacrifice winning breakthroughs as great", () => {
    const record = recordFrom(STARTING_FEN, "e2", "e4");
    const result = classifyReviewMove({
      cpLoss: 0,
      isBestMove: true,
      record,
      before: evaluated(record.fenBefore, 0, "e2e4"),
      after: evaluated(record.fenAfter, 350, "e7e5"),
      classificationThresholds: thresholds,
      winningThresholdCp: 200,
    });
    expect(result).toBe("great");
  });

  it("distinguishes best, excellent, good, inaccuracy, mistake, and blunder", () => {
    const record = recordFrom(STARTING_FEN, "e2", "e4");
    const before = evaluated(record.fenBefore, 300, "d2d4");
    const after = (cp: number) => evaluated(record.fenAfter, cp, "e7e5");
    expect(
      classifyReviewMove({
        cpLoss: 0,
        isBestMove: true,
        record,
        before,
        after: after(300),
        classificationThresholds: thresholds,
      }),
    ).toBe("best");
    expect(
      classifyReviewMove({
        cpLoss: 5,
        isBestMove: false,
        record,
        before,
        after: after(295),
        classificationThresholds: thresholds,
      }),
    ).toBe("excellent");
    expect(
      classifyReviewMove({
        cpLoss: 30,
        isBestMove: false,
        record,
        before,
        after: after(270),
        classificationThresholds: thresholds,
      }),
    ).toBe("good");
    expect(
      classifyReviewMove({
        cpLoss: 60,
        isBestMove: false,
        record,
        before,
        after: after(240),
        classificationThresholds: thresholds,
      }),
    ).toBe("inaccuracy");
    expect(
      classifyReviewMove({
        cpLoss: 150,
        isBestMove: false,
        record,
        before,
        after: after(150),
        classificationThresholds: thresholds,
      }),
    ).toBe("mistake");
    expect(
      classifyReviewMove({
        cpLoss: 300,
        isBestMove: false,
        record,
        before,
        after: after(0),
        classificationThresholds: thresholds,
      }),
    ).toBe("blunder");
  });

  it("streams partial reviews and marks verified book plies", async () => {
    const sans = ["e4", "e5", "Nf3", "Nc6", "Bb5"];
    const moves = movesFromSan(sans);
    const calls: string[] = [];
    const analyze: PositionAnalyzer = async (fen) => {
      calls.push(fen);
      return analysisResult(fen, { type: "cp", value: 0 }, legalBestMove(fen));
    };
    const updates: number[] = [];
    const review = await reviewGameMoves({
      moves,
      settings: { ...DEFAULT_REVIEW_SETTINGS, depth: 6 },
      analyze,
      onReviewUpdate: (partial) => updates.push(partial.moves.length),
    });
    expect(calls).toHaveLength(6);
    expect(review.moves).toHaveLength(5);
    expect(review.opening).toMatchObject({ name: "Ruy Lopez", matchedPlies: 5 });
    expect(review.moves.every((move) => move.isBookMove)).toBe(true);
    expect(review.white.counts.book).toBe(3);
    expect(review.black.counts.book).toBe(2);
    expect(updates[0]).toBe(1);
    expect(updates[updates.length - 1]).toBe(5);
    expect(updates).toEqual([1, 2, 3, 4, 5, 5]);
  });
});

describe("PGN import validation", () => {
  const samplePgn = `[Event "Test Game"]
[Site "Local"]
[Date "2024.01.02"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0`;

  it("parses complete PGN games with headers and move data", () => {
    const game = parsePgnGame(samplePgn);
    expect(game.initialFen).toBe(STARTING_FEN);
    expect(game.white).toBe("Alice");
    expect(game.black).toBe("Bob");
    expect(game.result).toBe("1-0");
    expect(game.event).toBe("Test Game");
    expect(game.moveCount).toBe(6);
    expect(game.sans).toEqual(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"]);
    expect(game.uciMoves).toHaveLength(6);
    expect(describePgnGame(game)).toContain("Alice vs Bob");
    expect(describePgnGame(game)).toContain("6 plies");
  });

  it("supports custom starting FEN PGNs", () => {
    const fen = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
    const pgn = `[SetUp "1"]
[FEN "${fen}"]

1. e4 Kd7 2. e5 1-0`;
    const game = parsePgnGame(pgn);
    expect(game.initialFen).toBe(fen);
    expect(game.sans).toEqual(["e4", "Kd7", "e5"]);
  });

  it("rejects empty, move-less, and illegal PGNs with readable errors", () => {
    expect(validatePgn("   ").ok).toBe(false);
    expect(validatePgn('[Event "Empty"]\n\n1-0').ok).toBe(false);
    const illegal = validatePgn("1. e4 e5 2. Ke3 1-0");
    expect(illegal.ok).toBe(false);
    if (!illegal.ok) expect(illegal.error).toMatch(/Could not read|illegal/i);
    expect(() => parsePgnGame("")).toThrow(PgnImportError);
  });
});

describe("review cache", () => {
  function memoryStorage(): ReviewCacheStorage & { map: Map<string, string> } {
    const map = new Map<string, string>();
    return {
      map,
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => {
        map.set(key, value);
      },
      removeItem: (key) => {
        map.delete(key);
      },
    };
  }

  const fakeReview = {
    initialFen: STARTING_FEN,
    moves: [],
    white: {
      moveCount: 0,
      accuracy: 0,
      averageCpLoss: 0,
      counts: {
        brilliant: 0,
        great: 0,
        best: 0,
        excellent: 0,
        good: 0,
        book: 0,
        inaccuracy: 0,
        mistake: 0,
        blunder: 0,
      },
      missedOpportunities: 0,
    },
    black: {
      moveCount: 0,
      accuracy: 0,
      averageCpLoss: 0,
      counts: {
        brilliant: 0,
        great: 0,
        best: 0,
        excellent: 0,
        good: 0,
        book: 0,
        inaccuracy: 0,
        mistake: 0,
        blunder: 0,
      },
      missedOpportunities: 0,
    },
    overallAccuracy: 0,
    opening: null,
    settings: DEFAULT_REVIEW_SETTINGS,
    accuracyMethod: "winprob-logistic-v1",
    accuracyMethodDescription: "test",
  } as const;

  it("builds stable keys that change with moves and settings", () => {
    const moves = movesFromSan(["e4", "e5"]);
    const base = buildReviewCacheKey({ initialFen: STARTING_FEN, moves });
    expect(buildReviewCacheKey({ initialFen: STARTING_FEN, moves })).toBe(base);
    expect(
      buildReviewCacheKey({
        initialFen: STARTING_FEN,
        moves,
        settings: { depth: 14 },
      }),
    ).not.toBe(base);
    expect(
      buildReviewCacheKey({
        initialFen: STARTING_FEN,
        moves: movesFromSan(["d4", "d5"]),
      }),
    ).not.toBe(base);
  });

  it("stores, reads, rejects corrupt entries, and prunes old entries", () => {
    const storage = memoryStorage();
    const key = buildReviewCacheKey({
      initialFen: STARTING_FEN,
      moves: movesFromSan(["e4"]),
    });
    writeCachedReview(key, fakeReview as never, storage);
    const restored = readCachedReview(key, storage);
    expect(restored?.initialFen).toBe(STARTING_FEN);
    expect(readCachedReview("missing-key", storage)).toBeNull();

    storage.setItem(key, "{not json");
    expect(readCachedReview(key, storage)).toBeNull();

    for (let index = 0; index <= REVIEW_CACHE_LIMIT; index += 1) {
      writeCachedReview(`key-${index}`, fakeReview as never, storage);
    }
    expect(readCachedReview("key-16", storage)).not.toBeNull();
    expect(readCachedReview("key-0", storage)).toBeNull();
  });
});
