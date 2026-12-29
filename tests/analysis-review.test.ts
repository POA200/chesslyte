import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import {
  ACCURACY_METHOD_ID,
  DEFAULT_REVIEW_SETTINGS,
  ReviewCancelledError,
  ReviewError,
  moveAccuracyFromWinProbabilities,
  normalizeReviewSettings,
  reviewGameMoves,
  winProbabilityFromCp,
  type PositionAnalyzer,
} from "@/modules/analysis/review";
import {
  OPENING_BOOK,
  identifyOpening,
  normalizeSanForBook,
} from "@/modules/analysis/openings";
import {
  ChessGame,
  STARTING_FEN,
  symbolToPromotion,
  type MoveInput,
} from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import { sideToMoveFromFen } from "@/modules/engine/evaluation";
import type {
  EngineAnalysisResult,
  EngineScore,
} from "@/modules/engine/types";

function movesFromSan(sans: readonly string[], fen?: string): MoveInput[] {
  const chess = new Chess(fen);
  return sans.map((san) => {
    const move = chess.move(san);
    return {
      from: move.from as Square,
      to: move.to as Square,
      ...(move.promotion
        ? { promotion: symbolToPromotion(move.promotion) ?? undefined }
        : {}),
    };
  });
}

function lineFens(sans: readonly string[]): string[] {
  const chess = new Chess();
  const fens = [chess.fen()];
  for (const san of sans) {
    chess.move(san);
    fens.push(chess.fen());
  }
  return fens;
}

function analysisResult(
  fen: string,
  score: EngineScore,
  bestMove: string | null,
  pv?: string[],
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
        pv: pv ?? (bestMove ? [bestMove] : []),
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

function sequenceAnalyzer(
  responses: EngineAnalysisResult[],
): { analyze: PositionAnalyzer; calls: string[] } {
  const calls: string[] = [];
  let index = 0;
  return {
    calls,
    analyze: async (fen) => {
      calls.push(fen);
      const response = responses[index];
      index += 1;
      if (!response) {
        throw new Error(`Unexpected analyzer call ${index} for ${fen}`);
      }
      return { ...response, fen };
    },
  };
}

describe("opening identification", () => {
  it("validates every opening book line is legal", () => {
    for (const entry of OPENING_BOOK) {
      const chess = new Chess();
      for (const san of entry.moves) {
        expect(() => chess.move(san)).not.toThrow();
      }
    }
  });

  it("matches the longest book prefix", () => {
    const ruyLopez = identifyOpening([
      "e4",
      "e5",
      "Nf3",
      "Nc6",
      "Bb5",
    ]);
    expect(ruyLopez).toMatchObject({
      eco: "C60",
      name: "Ruy Lopez",
      matchedPlies: 5,
    });

    const closed = identifyOpening([
      "e4",
      "e5",
      "Nf3",
      "Nc6",
      "Bb5",
      "a6",
      "Ba4",
      "Nf6",
      "O-O",
      "Be7",
    ]);
    expect(closed?.name).toBe("Ruy Lopez, Closed");
    expect(closed?.matchedPlies).toBe(10);

    const italian = identifyOpening(["e4", "e5", "Nf3", "Nc6", "Bc4"]);
    expect(italian).toMatchObject({ eco: "C50", name: "Italian Game" });

    expect(identifyOpening(["e4"])).toBeNull();
    expect(identifyOpening([])).toBeNull();
    expect(identifyOpening(["d4", "d5", "c4", "e6"])).toMatchObject({
      eco: "D30",
      name: "Queen's Gambit Declined",
    });
  });

  it("normalizes check and annotation marks in SAN", () => {
    expect(normalizeSanForBook("Qh4#")).toBe("Qh4");
    expect(normalizeSanForBook("e4!")).toBe("e4");
    expect(normalizeSanForBook("Bb5+")).toBe("Bb5");
  });
});

describe("accuracy and evaluation math", () => {
  it("computes a monotonic win probability centered at 50%", () => {
    expect(winProbabilityFromCp(0)).toBeCloseTo(50, 5);
    expect(winProbabilityFromCp(100)).toBeGreaterThan(50);
    expect(winProbabilityFromCp(-100)).toBeLessThan(50);
    expect(winProbabilityFromCp(1000)).toBeGreaterThan(95);
    expect(winProbabilityFromCp(-1000)).toBeLessThan(5);
    expect(winProbabilityFromCp(5000)).toBeGreaterThan(
      winProbabilityFromCp(100),
    );
  });

  it("computes accuracy from win-probability drops with documented endpoints", () => {
    expect(
      moveAccuracyFromWinProbabilities(60, 60),
    ).toBeCloseTo(100, 1);
    expect(
      moveAccuracyFromWinProbabilities(60, 70),
    ).toBeCloseTo(100, 1);
    expect(
      moveAccuracyFromWinProbabilities(60, 40),
    ).toBeLessThan(moveAccuracyFromWinProbabilities(60, 55));
    expect(moveAccuracyFromWinProbabilities(100, 0)).toBe(0);
    expect(moveAccuracyFromWinProbabilities(0, 100)).toBe(100);
  });

  it("normalizes review settings and keeps thresholds ordered", () => {
    const normalized = normalizeReviewSettings({
      depth: 2.9,
      movetimeMs: 10,
      inaccuracyThresholdCp: 100,
      mistakeThresholdCp: 50,
      blunderThresholdCp: 20,
    });
    expect(normalized.depth).toBe(3);
    expect(normalized.movetimeMs).toBe(50);
    expect(normalized.inaccuracyThresholdCp).toBe(100);
    expect(normalized.mistakeThresholdCp).toBe(100);
    expect(normalized.blunderThresholdCp).toBe(100);
    expect(normalized.mateScoreCp).toBe(DEFAULT_REVIEW_SETTINGS.mateScoreCp);
  });
});

describe("reviewGameMoves", () => {
  it("marks engine-best moves and computes 100% accuracy when no win probability is lost", async () => {
    const moves = movesFromSan(["e4", "e5"]);
    const fens = lineFens(["e4", "e5"]);
    const analyzer = sequenceAnalyzer([
      analysisResult(fens[0], { type: "cp", value: 20 }, "e2e4"),
      analysisResult(fens[1], { type: "cp", value: -20 }, "e7e5"),
      analysisResult(fens[2], { type: "cp", value: 20 }, "g1f3"),
    ]);

    const review = await reviewGameMoves({
      moves,
      analyze: analyzer.analyze,
      settings: { depth: 10, movetimeMs: 300 },
    });

    expect(analyzer.calls).toEqual(fens);
    expect(review.settings.depth).toBe(10);
    expect(review.settings.movetimeMs).toBe(300);
    expect(review.accuracyMethod).toBe(ACCURACY_METHOD_ID);
    expect(review.accuracyMethodDescription).toContain("winProbBefore");
    expect(review.moves).toHaveLength(2);
    expect(review.moves[0]).toMatchObject({
      ply: 1,
      color: "white",
      san: "e4",
      uci: "e2e4",
      classification: "best",
      isBestMove: true,
      cpLoss: 0,
      missedOpportunity: false,
    });
    expect(review.moves[1]).toMatchObject({
      ply: 2,
      color: "black",
      san: "e5",
      classification: "best",
      isBestMove: true,
      cpLoss: 0,
    });
    expect(review.moves[0].accuracy).toBeCloseTo(100, 1);
    expect(review.moves[1].accuracy).toBeCloseTo(100, 1);
    expect(review.white.accuracy).toBeCloseTo(100, 1);
    expect(review.black.accuracy).toBeCloseTo(100, 1);
    expect(review.white.counts.best).toBe(1);
    expect(review.black.counts.best).toBe(1);
    expect(review.moves[0].bestMoveSan).toBe("e4");
    expect(review.opening).toBeNull();
  });

  it("classifies inaccuracies, mistakes, blunders, and missed opportunities by cp loss", async () => {
    const moves = movesFromSan(["e4", "e5"]);
    const fens = lineFens(["e4", "e5"]);
    const analyzer = sequenceAnalyzer([
      // White is +100 but plays e4 instead of d4: after e4 White is +20 -> 80 cp loss.
      analysisResult(fens[0], { type: "cp", value: 100 }, "d2d4"),
      // Black plays e5 instead of Nf6, dropping from -20 (Black POV) to -500: 480 cp loss.
      analysisResult(fens[1], { type: "cp", value: -20 }, "g8f6"),
      analysisResult(fens[2], { type: "cp", value: 500 }, "g1f3"),
    ]);

    const review = await reviewGameMoves({
      moves,
      analyze: analyzer.analyze,
      settings: {
        inaccuracyThresholdCp: 50,
        mistakeThresholdCp: 100,
        blunderThresholdCp: 250,
      },
    });

    const [whiteMove, blackMove] = review.moves;
    expect(whiteMove.classification).toBe("inaccuracy");
    expect(whiteMove.cpLoss).toBe(80);
    expect(whiteMove.isBestMove).toBe(false);
    expect(whiteMove.bestMove).toBe("d2d4");
    expect(whiteMove.bestMoveSan).toBe("d4");
    expect(whiteMove.missedOpportunity).toBe(false);
    expect(whiteMove.accuracy).toBeCloseTo(
      moveAccuracyFromWinProbabilities(
        winProbabilityFromCp(100),
        winProbabilityFromCp(20),
      ),
      5,
    );

    expect(blackMove.classification).toBe("blunder");
    expect(blackMove.cpLoss).toBe(480);
    expect(blackMove.bestMove).toBe("g8f6");
    expect(blackMove.bestMoveSan).toBe("Nf6");
    expect(blackMove.missedOpportunity).toBe(false);
    expect(blackMove.accuracy).toBeCloseTo(
      moveAccuracyFromWinProbabilities(
        winProbabilityFromCp(-20),
        winProbabilityFromCp(-500),
      ),
      5,
    );

    expect(review.white.counts.inaccuracy).toBe(1);
    expect(review.black.counts.blunder).toBe(1);
    expect(review.overallAccuracy).toBeCloseTo(
      (whiteMove.accuracy + blackMove.accuracy) / 2,
      5,
    );
    expect(review.white.averageCpLoss).toBe(80);
    expect(review.black.averageCpLoss).toBe(480);
  });

  it("flags missed opportunities from winning positions and lost forced mates", async () => {
    const moves = movesFromSan(["e4"]);
    const afterE4 = lineFens(["e4"])[1];

    const winningAnalyzer = sequenceAnalyzer([
      analysisResult(STARTING_FEN, { type: "cp", value: 600 }, "d2d4"),
      analysisResult(afterE4, { type: "cp", value: -100 }, "e7e5"),
    ]);
    const winningReview = await reviewGameMoves({
      moves,
      analyze: winningAnalyzer.analyze,
    });
    expect(winningReview.moves[0].classification).toBe("blunder");
    expect(winningReview.moves[0].missedOpportunity).toBe(true);
    expect(winningReview.white.missedOpportunities).toBe(1);

    const mateAnalyzer = sequenceAnalyzer([
      analysisResult(STARTING_FEN, { type: "mate", value: 2 }, "d2d4"),
      analysisResult(afterE4, { type: "cp", value: -50 }, "e7e5"),
    ]);
    const mateReview = await reviewGameMoves({
      moves,
      analyze: mateAnalyzer.analyze,
    });
    expect(mateReview.moves[0].classification).toBe("blunder");
    expect(mateReview.moves[0].missedOpportunity).toBe(true);
    expect(mateReview.moves[0].before.score).toEqual({
      type: "mate",
      value: 2,
    });
    expect(mateReview.moves[0].after.score).toEqual({
      type: "cp",
      value: 50,
    });
  });

  it("handles checkmate resulting positions without querying the engine and identifies best mating moves", async () => {
    const moves = movesFromSan(["f3", "e5", "g4", "Qh4#"]);
    const game = new ChessGame();
    for (const move of moves) {
      expect(game.tryMove(move).ok).toBe(true);
    }
    const history = game.history();
    const positions = [STARTING_FEN, ...history.map((move) => move.fenAfter)];
    const analyzer = sequenceAnalyzer([
      analysisResult(positions[0], { type: "cp", value: 10 }, "f2f3"),
      analysisResult(positions[1], { type: "cp", value: 50 }, "e7e5"),
      analysisResult(positions[2], { type: "cp", value: -50 }, "d2d4"),
      analysisResult(positions[3], { type: "mate", value: 1 }, "d8h4"),
    ]);

    const review = await reviewGameMoves({
      moves,
      analyze: analyzer.analyze,
      settings: { winningThresholdCp: 200 },
    });

    expect(analyzer.calls).toEqual(positions.slice(0, 4));
    expect(analyzer.calls).not.toContain(positions[4]);
    expect(review.moves).toHaveLength(4);

    expect(review.moves[0].classification).toBe("best");
    expect(review.moves[1].classification).toBe("best");
    expect(review.moves[2].classification).toBe("blunder");
    expect(review.moves[2].san).toBe("g4");
    expect(review.moves[2].missedOpportunity).toBe(false);
    expect(review.moves[2].after.terminal).toBeNull();
    expect(review.moves[2].after.score).toEqual({ type: "mate", value: -1 });

    expect(review.moves[3].san).toBe("Qh4#");
    expect(review.moves[3].classification).toBe("best");
    expect(review.moves[3].isBestMove).toBe(true);
    expect(review.moves[3].before.terminal).toBeNull();
    expect(review.moves[3].after).toMatchObject({
      terminal: "checkmate",
      winner: "black",
    });
    expect(review.moves[3].missedOpportunity).toBe(false);
    expect(review.white.counts.blunder).toBe(1);
    expect(review.black.counts.best).toBe(2);
  });

  it("identifies openings across a reviewed line", async () => {
    const moves = movesFromSan(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"]);
    const fens = [STARTING_FEN];
    const game = new ChessGame();
    for (const move of moves) {
      const result = game.tryMove(move);
      expect(result.ok).toBe(true);
      fens.push(result.move!.fenAfter);
    }
    const analyzer: PositionAnalyzer = async (fen) =>
      analysisResult(fen, { type: "cp", value: 20 }, "e2e4");
    const review = await reviewGameMoves({ moves, analyze: analyzer });
    expect(review.opening).toMatchObject({
      eco: "C78",
      name: "Ruy Lopez, Morphy Defense",
      matchedPlies: 6,
    });
  });

  it("cancels when the signal is aborted or the engine reports cancellation", async () => {
    const moves = movesFromSan(["e4"]);
    const preAborted = new AbortController();
    preAborted.abort();
    let called = false;
    const analyzer: PositionAnalyzer = async (fen) => {
      called = true;
      return analysisResult(fen, { type: "cp", value: 0 }, "e2e4");
    };
    await expect(
      reviewGameMoves({ moves, analyze: analyzer, signal: preAborted.signal }),
    ).rejects.toBeInstanceOf(ReviewCancelledError);
    expect(called).toBe(false);

    const cancelledAnalyzer: PositionAnalyzer = async (fen) => ({
      ...analysisResult(fen, { type: "cp", value: 0 }, "e2e4"),
      cancelled: true,
      completed: false,
    });
    await expect(
      reviewGameMoves({ moves, analyze: cancelledAnalyzer }),
    ).rejects.toBeInstanceOf(ReviewCancelledError);
  });

  it("reports progress and rejects invalid moves or positions", async () => {
    const moves = movesFromSan(["e4"]);
    const progress: Array<{ completed: number; total: number }> = [];
    const analyzer: PositionAnalyzer = async (fen) =>
      analysisResult(fen, { type: "cp", value: 0 }, "e2e4");
    await reviewGameMoves({
      moves,
      analyze: analyzer,
      onProgress: (update) => {
        if (update.phase === "analyzing") {
          progress.push({ completed: update.completed, total: update.total });
        }
      },
    });
    expect(progress).toEqual([
      { completed: 0, total: 2 },
      { completed: 1, total: 2 },
    ]);

    await expect(
      reviewGameMoves({
        moves: [{ from: "e2", to: "e5" }],
        analyze: analyzer,
      }),
    ).rejects.toBeInstanceOf(ReviewError);
    await expect(
      reviewGameMoves({
        initialFen: "not a fen",
        moves: [],
        analyze: analyzer,
      }),
    ).rejects.toBeInstanceOf(ReviewError);
  });

  it("raises a review error when the engine returns no evaluation", async () => {
    const moves = movesFromSan(["e4"]);
    const emptyAnalyzer: PositionAnalyzer = async (fen) => ({
      ...analysisResult(fen, { type: "cp", value: 0 }, null),
      lines: [],
      bestMove: null,
    });
    await expect(
      reviewGameMoves({ moves, analyze: emptyAnalyzer }),
    ).rejects.toBeInstanceOf(ReviewError);
  });
});
