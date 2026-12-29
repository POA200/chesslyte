import type { EngineScore, EngineSide } from "./types";

/** Default centipawn magnitude used when mapping mate scores for comparisons. */
export const MATE_SCORE_CP = 10000;

export function oppositeSide(side: EngineSide): EngineSide {
  return side === "white" ? "black" : "white";
}

export function sideToMoveFromFen(fen: string): EngineSide {
  return fen.trim().split(/\s+/)[1] === "b" ? "black" : "white";
}

/**
 * Converts a UCI score (from the side-to-move's perspective) into White's
 * perspective. Positive values always favour White; for mate scores a positive
 * value means White delivers mate.
 */
export function toWhitePerspective(
  score: EngineScore,
  sideToMove: EngineSide,
): EngineScore {
  const sign = sideToMove === "white" ? 1 : -1;
  return { type: score.type, value: score.value * sign };
}

export function flipScore(score: EngineScore): EngineScore {
  return { type: score.type, value: -score.value };
}

/**
 * Converts any engine score to a centipawn value from White's perspective.
 * Mate scores map to ±MATE_SCORE_CP so they can be compared and plotted.
 */
export function toWhiteCentipawns(
  score: EngineScore,
  sideToMove: EngineSide,
  mateScoreCp: number = MATE_SCORE_CP,
): number {
  const white = toWhitePerspective(score, sideToMove);
  if (white.type === "cp") {
    return Math.max(-mateScoreCp, Math.min(mateScoreCp, white.value));
  }
  return white.value >= 0 ? mateScoreCp : -mateScoreCp;
}

/** Converts a White-perspective score to displayed text such as +0.35 or M4. */
export function formatWhiteScore(whiteScore: EngineScore): string {
  if (whiteScore.type === "mate") {
    const moves = Math.abs(whiteScore.value);
    if (moves === 0) return "M0";
    return whiteScore.value > 0 ? `M${moves}` : `-M${moves}`;
  }
  const pawns = whiteScore.value / 100;
  if (Math.abs(pawns) < 0.005) return "0.00";
  return `${pawns > 0 ? "+" : "-"}${Math.abs(pawns).toFixed(2)}`;
}

export function formatScoreForSideToMove(score: EngineScore): string {
  return formatWhiteScore(score);
}

export function formatWhiteEvaluation(
  score: EngineScore,
  sideToMove: EngineSide,
): string {
  return formatWhiteScore(toWhitePerspective(score, sideToMove));
}

/**
 * Formats a score for display in the UI. All UI displays use White's
 * perspective so the evaluation bar and numeric score always agree.
 */
export function formatEngineScore(
  score: EngineScore,
  sideToMove: EngineSide,
): string {
  return formatWhiteEvaluation(score, sideToMove);
}
