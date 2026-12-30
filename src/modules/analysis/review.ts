import { Chess } from "chess.js";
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
  | "brilliant"
  | "great"
  | "best"
  | "excellent"
  | "good"
  | "book"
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

/**
 * Documented move classification rules. All evaluation comparisons use the
 * mover's perspective, with mate scores mapped to +/-mateScoreCp.
 *
 * 1. Book: the move is inside the longest named opening line matched by the
 *    game (verified opening book prefix, never guessed from move number).
 * 2. Brilliant (!!): engine-best move that sacrifices material (moved piece
 *    value exceeds captured value by at least 2 points and lands on a square
 *    attacked by the opponent), turning a non-winning position into a clearly
 *    winning one.
 * 3. Great (!): engine-best move that turns a non-winning position into a
 *    clearly winning one (>= 150 cp or a forced mate) without a sacrifice.
 * 4. Best (star): the engine's top choice.
 * 5. Excellent (check): a non-best move losing at most 10 cp.
 * 6. Good: a non-best move below the inaccuracy threshold.
 * 7. Inaccuracy (?!) / Mistake (?) / Blunder (??): centipawn loss at or above
 *    the configured thresholds.
 * 8. Missed win: flag on a non-best move from a winning position (>= 150 cp
 *    or forced mate) that drops at least the inaccuracy threshold or loses the
 *    forced mate. It is shown alongside the move's classification.
 */
export const CLASSIFICATION_RULES_DESCRIPTION =
  "Book moves come from the verified opening book. Brilliant moves are sound material sacrifices that turn a non-winning position into a winning one. Great moves are engine-best moves that turn a non-winning position into a clearly winning one without sacrificing material. Best is the engine top choice; Excellent loses at most 10 cp; Good stays below the inaccuracy threshold. Inaccuracy, Mistake, and Blunder follow the configured centipawn-loss thresholds from the mover's perspective. A Missed win flags a winning position that was let slip.";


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
  isBookMove: boolean;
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
  /** Called after each scored move so the UI can show partial results. */
  onReviewUpdate?: (review: GameReview) => void;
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

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

function isMaterialSacrifice(record: GameMoveRecord): boolean {
  try {
    const before = new Chess(record.fenBefore);
    const source = before.get(record.from);
    const target = before.get(record.to);
    const movedValue = source ? PIECE_VALUES[source.type] ?? 0 : 0;
    const capturedValue = target ? PIECE_VALUES[target.type] ?? 0 : 0;
    if (movedValue - capturedValue < 2) return false;
    const after = new Chess(record.fenAfter);
    const opponent = record.color === "white" ? "b" : "w";
    return after.isAttacked(record.to, opponent);
  } catch {
    return false;
  }
}

export function classifyReviewMove({
  cpLoss,
  isBestMove,
  isBookMove = false,
  record,
  before,
  after,
  classificationThresholds,
  winningThresholdCp = 150,
}: {
  cpLoss: number;
  isBestMove: boolean;
  isBookMove?: boolean;
  record: GameMoveRecord;
  before: EvaluatedPosition;
  after: EvaluatedPosition;
  classificationThresholds: Pick<
    ReviewSettings,
    "inaccuracyThresholdCp" | "mistakeThresholdCp" | "blunderThresholdCp"
  >;
  winningThresholdCp?: number;
}): MoveClassification {
  if (isBookMove) return "book";
  if (isBestMove) {
    const moverSign = record.color === "white" ? 1 : -1;
    const beforeMateForMover =
      before.score.type === "mate" && before.score.value * moverSign > 0;
    const afterMateForMover =
      (after.score.type === "mate" && after.score.value * moverSign > 0) ||
      (after.terminal === "checkmate" && after.winner === record.color);
    const beforeCp = before.whiteCp * moverSign;
    const afterCp = after.whiteCp * moverSign;
    const wasWinning = beforeMateForMover || beforeCp >= winningThresholdCp;
    const nowWinning = afterMateForMover || afterCp >= winningThresholdCp;
    if (!wasWinning && nowWinning) {
      return isMaterialSacrifice(record) ? "brilliant" : "great";
    }
    return "best";
  }
  if (cpLoss <= 10) return "excellent";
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
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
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

function buildMoveReviews(input: {
  records: readonly GameMoveRecord[];
  evaluations: readonly EvaluatedPosition[];
  bookMatchedPlies: number;
  settings: ReviewSettings;
}): GameMoveReview[] {
  const { records, evaluations, bookMatchedPlies, settings } = input;
  const reviews: GameMoveReview[] = [];
  const moveCount = Math.min(records.length, Math.max(0, evaluations.length - 1));
  for (let index = 0; index < moveCount; index += 1) {
    const record = records[index];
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
      playedUci !== null && bestMoveUci !== null && playedUci === bestMoveUci;
    const isBookMove = index < bookMatchedPlies;
    const classification = classifyReviewMove({
      cpLoss,
      isBestMove,
      isBookMove,
      record,
      before,
      after,
      classificationThresholds: settings,
      winningThresholdCp: Math.max(150, settings.winningThresholdCp),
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

    reviews.push({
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
      isBookMove,
      missedOpportunity,
    });
  }
  return reviews;
}

function buildGameReview(input: {
  initialFen: string;
  reviews: readonly GameMoveReview[];
  opening: OpeningMatch | null;
  settings: ReviewSettings;
}): GameReview {
  const { initialFen, reviews, opening, settings } = input;
  const white = buildSummary(reviews, "white");
  const black = buildSummary(reviews, "black");
  const overallAccuracy =
    reviews.length > 0
      ? reviews.reduce((sum, move) => sum + move.accuracy, 0) / reviews.length
      : 0;
  return {
    initialFen,
    moves: [...reviews],
    white,
    black,
    overallAccuracy,
    opening,
    settings,
    accuracyMethod: ACCURACY_METHOD_ID,
    accuracyMethodDescription: ACCURACY_METHOD_DESCRIPTION,
  };
}

/**
 * Reviews a line of moves by comparing engine evaluations before and after
 * every move. Positions are analyzed once each (N + 1 positions for N moves).
 * Optional `onReviewUpdate` streams partial reviews as positions complete.
 */
export async function reviewGameMoves(
  options: ReviewGameOptions,
): Promise<GameReview> {
  const settings = normalizeReviewSettings(options.settings);
  const { records, fens } = replayMoves(options.initialFen, options.moves);
  const opening = identifyOpening(records.map((record) => record.san));
  const bookMatchedPlies = opening?.matchedPlies ?? 0;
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
    if (options.onReviewUpdate && index >= 1) {
      const partialReviews = buildMoveReviews({
        records,
        evaluations,
        bookMatchedPlies,
        settings,
      });
      options.onReviewUpdate(
        buildGameReview({
          initialFen: fens[0],
          reviews: partialReviews,
          opening,
          settings,
        }),
      );
    }
  }

  options.onProgress?.({ completed: total, total, phase: "scoring" });

  const reviews = buildMoveReviews({
    records,
    evaluations,
    bookMatchedPlies,
    settings,
  });
  const review = buildGameReview({
    initialFen: fens[0],
    reviews,
    opening,
    settings,
  });
  options.onReviewUpdate?.(review);
  return review;
}
