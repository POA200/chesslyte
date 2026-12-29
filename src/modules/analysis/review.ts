import {
  ChessGame,
  getStatusForFen,
  uciToSan,
  type GameMoveRecord,
  type MoveInput,
  type PromotionPiece,
} from "@/modules/chess/game";
import type { PieceColor } from "@/modules/chess/types";
import {
  MATE_SCORE_CP,
  sideToMoveFromFen,
  toWhiteCentipawns,
  toWhitePerspective,
} from "@/modules/engine/evaluation";
import type {
  EngineAnalysisResult,
  EngineScore,
} from "@/modules/engine/types";
import { identifyOpening, type OpeningMatch } from "./openings";

export type MoveClassification =
  | "best"
  | "good"
  | "inaccuracy"
  | "mistake"
  | "blunder";

export interface ReviewSettings {
  /** Engine search depth (plies) for each reviewed position. */
  depth: number;
  /** Optional time cap in milliseconds per position. */
  movetimeMs: number;
  /** Centipawn loss at or above which a non-best move is an inaccuracy. */
  inaccuracyThresholdCp: number;
  /** Centipawn loss at or above which a non-best move is a mistake. */
  mistakeThresholdCp: number;
  /** Centipawn loss at or above which a non-best move is a blunder. */
  blunderThresholdCp: number;
  /** Advantage threshold used to flag missed winning opportunities. */
  winningThresholdCp: number;
  /** Centipawn value used to represent forced mates in comparisons. */
  mateScoreCp: number;
}

export const DEFAULT_REVIEW_SETTINGS: ReviewSettings = {
  depth: 12,
  movetimeMs: 500,
  inaccuracyThresholdCp: 50,
  mistakeThresholdCp: 100,
  blunderThresholdCp: 250,
  winningThresholdCp: 200,
  mateScoreCp: MATE_SCORE_CP,
};

export const ACCURACY_METHOD_ID = "winprob-logistic-v1";

export const ACCURACY_METHOD_DESCRIPTION =
  "Per-move win probability = 100 / (1 + exp(-0.00368208 × centipawns)) from the mover's perspective. Per-move accuracy = clamp(103.1668 × exp(-0.04354 × (winProbBefore - winProbAfter)) - 3.1669, 0, 100). Centipawn loss compares the engine score before the move with the score after the move (both from the mover's perspective); forced mates map to ±mateScoreCp. A side's accuracy is the arithmetic mean of its reviewed moves' accuracies.";

export class ReviewCancelledError extends Error {
  constructor() {
    super("Game review was cancelled.");
    this.name = "ReviewCancelledError";
  }
}

export class ReviewError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReviewError";
  }
}

export type PositionAnalyzer = (
  fen: string,
  options: { depth: number; movetimeMs: number; multiPV: number },
  signal?: AbortSignal,
) => Promise<EngineAnalysisResult>;

export interface EvaluatedPosition {
  fen: string;
  /** Engine score from White's perspective. */
  score: EngineScore;
  /** Centipawn value from White's perspective (mates mapped to ±mateScoreCp). */
  whiteCp: number;
  bestMove: string | null;
  depth: number;
  terminal: "checkmate" | "draw" | null;
  winner: PieceColor | null;
}

export interface GameMoveReview {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: MoveInput["from"];
  to: MoveInput["to"];
  promotion: PromotionPiece | null;
  fenBefore: string;
  fenAfter: string;
  before: EvaluatedPosition;
  after: EvaluatedPosition;
  bestMove: string | null;
  bestMoveSan: string | null;
  /** Centipawn loss from the mover's perspective (never negative). */
  cpLoss: number;
  /** Win-probability loss from the mover's perspective (0-100). */
  winProbabilityLoss: number;
  accuracy: number;
  classification: MoveClassification;
  isBestMove: boolean;
  /**
   * True when the mover was winning (>= winningThresholdCp or had a forced
   * mate) and chose a non-best move that dropped at least the inaccuracy
   * threshold or gave up the forced mate.
   */
  missedOpportunity: boolean;
}

export interface ReviewSummary {
  moveCount: number;
  /** Arithmetic mean of per-move accuracies (0-100). */
  accuracy: number;
  averageCpLoss: number;
  counts: Record<MoveClassification, number>;
  missedOpportunities: number;
}

export interface ReviewProgress {
  completed: number;
  total: number;
  phase: "analyzing" | "scoring";
  currentFen?: string;
}

export interface GameReview {
  initialFen: string;
  moves: GameMoveReview[];
  white: ReviewSummary;
  black: ReviewSummary;
  overallAccuracy: number;
  opening: OpeningMatch | null;
  settings: ReviewSettings;
  accuracyMethod: typeof ACCURACY_METHOD_ID;
  accuracyMethodDescription: string;
}

export interface ReviewGameOptions {
  initialFen?: string;
  moves: readonly MoveInput[];
  settings?: Partial<ReviewSettings>;
  analyze: PositionAnalyzer;
  onProgress?: (progress: ReviewProgress) => void;
  signal?: AbortSignal;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeReviewSettings(
  partial: Partial<ReviewSettings> = {},
): ReviewSettings {
  const merged = { ...DEFAULT_REVIEW_SETTINGS, ...partial };
  const inaccuracy = Math.max(0, Math.round(merged.inaccuracyThresholdCp));
  const mistake = Math.max(inaccuracy, Math.round(merged.mistakeThresholdCp));
  const blunder = Math.max(mistake, Math.round(merged.blunderThresholdCp));
  return {
    depth: clamp(Math.round(merged.depth), 1, 40),
    movetimeMs: clamp(Math.round(merged.movetimeMs), 50, 60_000),
    inaccuracyThresholdCp: inaccuracy,
    mistakeThresholdCp: mistake,
    blunderThresholdCp: blunder,
    winningThresholdCp: Math.max(0, Math.round(merged.winningThresholdCp)),
    mateScoreCp: Math.max(1000, Math.round(merged.mateScoreCp)),
  };
}

/**
 * Logistic win-probability curve mapping a centipawn value (from one player's
 * perspective) to an expected score percentage between 0 and 100.
 */
export function winProbabilityFromCp(cp: number): number {
  const clamped = clamp(cp, -MATE_SCORE_CP, MATE_SCORE_CP);
  return 100 / (1 + Math.exp(-0.00368208 * clamped));
}

/**
 * Lichess-style accuracy estimate derived from the drop in win probability.
 * See ACCURACY_METHOD_DESCRIPTION for the full documented definition.
 */
export function moveAccuracyFromWinProbabilities(
  winProbabilityBefore: number,
  winProbabilityAfter: number,
): number {
  const drop = winProbabilityBefore - winProbabilityAfter;
  const raw = 103.1668 * Math.exp(-0.04354 * drop) - 3.1669;
  return clamp(raw, 0, 100);
}

function terminalEvaluation(
  fen: string,
  mateScoreCp: number,
): EvaluatedPosition | null {
  const status = getStatusForFen(fen);
  if (!status.isGameOver) return null;
  if (status.isCheckmate) {
    const sideToMove = sideToMoveFromFen(fen);
    const whiteCp = sideToMove === "white" ? -mateScoreCp : mateScoreCp;
    return {
      fen,
      score: { type: "cp", value: whiteCp },
      whiteCp,
      bestMove: null,
      depth: 0,
      terminal: "checkmate",
      winner: status.winner,
    };
  }
  return {
    fen,
    score: { type: "cp", value: 0 },
    whiteCp: 0,
    bestMove: null,
    depth: 0,
    terminal: "draw",
    winner: null,
  };
}

async function evaluatePosition(
  fen: string,
  analyze: PositionAnalyzer,
  settings: ReviewSettings,
  signal: AbortSignal | undefined,
): Promise<EvaluatedPosition> {
  const terminal = terminalEvaluation(fen, settings.mateScoreCp);
  if (terminal) return terminal;

  if (signal?.aborted) throw new ReviewCancelledError();

  const result = await analyze(
    fen,
    {
      depth: settings.depth,
      movetimeMs: settings.movetimeMs,
      multiPV: 1,
    },
    signal,
  );

  if (signal?.aborted || result.cancelled) {
    throw new ReviewCancelledError();
  }

  const line = result.lines[0];
  if (!line && !result.bestMove) {
    throw new ReviewError(
      `The engine returned no evaluation for ${fen}.`,
    );
  }

  const sideToMove = sideToMoveFromFen(fen);
  const rawScore: EngineScore = line?.score ?? { type: "cp", value: 0 };
  const whiteScore = toWhitePerspective(rawScore, sideToMove);
  const whiteCp = toWhiteCentipawns(
    rawScore,
    sideToMove,
    settings.mateScoreCp,
  );

  return {
    fen,
    score: whiteScore,
    whiteCp,
    bestMove: result.bestMove ?? line?.pv[0] ?? null,
    depth: result.depth,
    terminal: null,
    winner: null,
  };
}

function classifyMove({
  cpLoss,
  isBestMove,
  classificationThresholds,
}: {
  cpLoss: number;
  isBestMove: boolean;
  classificationThresholds: Pick<
    ReviewSettings,
    "inaccuracyThresholdCp" | "mistakeThresholdCp" | "blunderThresholdCp"
  >;
}): MoveClassification {
  if (isBestMove) return "best";
  if (cpLoss >= classificationThresholds.blunderThresholdCp) return "blunder";
  if (cpLoss >= classificationThresholds.mistakeThresholdCp) return "mistake";
  if (cpLoss >= classificationThresholds.inaccuracyThresholdCp) {
    return "inaccuracy";
  }
  return "good";
}

function normalizeUci(uci: string | null): string | null {
  return uci ? uci.trim().toLowerCase() : null;
}

function buildSummary(
  moves: readonly GameMoveReview[],
  color: PieceColor,
): ReviewSummary {
  const forColor = moves.filter((move) => move.color === color);
  const counts: Record<MoveClassification, number> = {
    best: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };
  for (const move of forColor) {
    counts[move.classification] += 1;
  }
  const count = forColor.length;
  const accuracy =
    count > 0
      ? forColor.reduce((sum, move) => sum + move.accuracy, 0) / count
      : 0;
  const averageCpLoss =
    count > 0
      ? forColor.reduce((sum, move) => sum + move.cpLoss, 0) / count
      : 0;
  return {
    moveCount: count,
    accuracy,
    averageCpLoss,
    counts,
    missedOpportunities: forColor.filter((move) => move.missedOpportunity)
      .length,
  };
}

function replayMoves(
  initialFen: string | undefined,
  moves: readonly MoveInput[],
): { game: ChessGame; records: GameMoveRecord[]; fens: string[] } {
  let game: ChessGame;
  try {
    game = new ChessGame(initialFen);
  } catch (error) {
    throw new ReviewError(
      error instanceof Error ? error.message : "Invalid starting FEN.",
    );
  }
  const fens = [game.fen];
  const records: GameMoveRecord[] = [];
  for (const move of moves) {
    const attempt = game.tryMove(move);
    if (!attempt.ok || !attempt.move) {
      throw new ReviewError(
        `Could not replay the move ${move.from}${move.to}: ${attempt.error ?? "illegal move"}`,
      );
    }
    records.push(attempt.move);
    fens.push(attempt.move.fenAfter);
  }
  return { game, records, fens };
}

/**
 * Reviews a line of moves by comparing engine evaluations before and after
 * every move. Positions are analyzed once each (N + 1 positions for N moves).
 */
export async function reviewGameMoves(
  options: ReviewGameOptions,
): Promise<GameReview> {
  const settings = normalizeReviewSettings(options.settings);
  const { records, fens } = replayMoves(options.initialFen, options.moves);
  const signal = options.signal;
  const total = fens.length;
  const evaluations: EvaluatedPosition[] = [];

  for (let index = 0; index < fens.length; index += 1) {
    if (signal?.aborted) throw new ReviewCancelledError();
    const fen = fens[index];
    options.onProgress?.({
      completed: index,
      total,
      phase: "analyzing",
      currentFen: fen,
    });
    const evaluation = await evaluatePosition(fen, options.analyze, settings, signal);
    evaluations.push(evaluation);
  }

  options.onProgress?.({ completed: total, total, phase: "scoring" });

  const reviews: GameMoveReview[] = records.map((record, index) => {
    const before = evaluations[index];
    const after = evaluations[index + 1];
    const moverSign = record.color === "white" ? 1 : -1;
    const moverBeforeCp = before.whiteCp * moverSign;
    const moverAfterCp = after.whiteCp * moverSign;
    const cpLoss = Math.max(0, moverBeforeCp - moverAfterCp);
    const winBefore = winProbabilityFromCp(moverBeforeCp);
    const winAfter = winProbabilityFromCp(moverAfterCp);
    const winProbabilityLoss = Math.max(0, winBefore - winAfter);
    const accuracy = moveAccuracyFromWinProbabilities(winBefore, winAfter);
    const playedUci = normalizeUci(record.uci);
    const bestMoveUci = normalizeUci(before.bestMove);
    const isBestMove =
      playedUci !== null &&
      bestMoveUci !== null &&
      playedUci === bestMoveUci;
    const classification = classifyMove({
      cpLoss,
      isBestMove,
      classificationThresholds: settings,
    });

    const beforeMateForMover =
      before.score.type === "mate" && before.score.value * moverSign > 0;
    const afterMateForMover =
      (after.score.type === "mate" && after.score.value * moverSign > 0) ||
      (after.terminal === "checkmate" && after.winner === record.color);
    const wasClearlyWinning =
      beforeMateForMover ||
      before.whiteCp * moverSign >= settings.winningThresholdCp;
    const lostForcedMate = beforeMateForMover && !afterMateForMover;
    const missedOpportunity =
      !isBestMove &&
      wasClearlyWinning &&
      (cpLoss >= settings.inaccuracyThresholdCp || lostForcedMate);

    const bestMoveSan = before.bestMove
      ? uciToSan(before.fen, before.bestMove)
      : null;

    return {
      ply: index + 1,
      moveNumber: record.moveNumber,
      color: record.color,
      san: record.san,
      uci: record.uci,
      from: record.from,
      to: record.to,
      promotion: record.promotion,
      fenBefore: record.fenBefore,
      fenAfter: record.fenAfter,
      before,
      after,
      bestMove: before.bestMove,
      bestMoveSan,
      cpLoss,
      winProbabilityLoss,
      accuracy,
      classification,
      isBestMove,
      missedOpportunity,
    };
  });

  const white = buildSummary(reviews, "white");
  const black = buildSummary(reviews, "black");
  const overallAccuracy =
    reviews.length > 0
      ? reviews.reduce((sum, move) => sum + move.accuracy, 0) /
        reviews.length
      : 0;

  return {
    initialFen: fens[0],
    moves: reviews,
    white,
    black,
    overallAccuracy,
    opening: identifyOpening(records.map((record) => record.san)),
    settings,
    accuracyMethod: ACCURACY_METHOD_ID,
    accuracyMethodDescription: ACCURACY_METHOD_DESCRIPTION,
  };
}
