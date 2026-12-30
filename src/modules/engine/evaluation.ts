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

/**
 * Compact display used by the universal evaluation bar. Positive values
 * always favour White, negative values favour Black. Mate scores include an
 * explicit leading sign: +M3 for White, -M2 for Black.
 */
export function formatCompactEvaluation(score: EngineScore): string {
  if (score.type === "mate") {
    const moves = Math.abs(score.value);
    if (moves === 0) return "0.00";
    return `${score.value > 0 ? "+" : "-"}M${moves}`;
  }
  const pawns = score.value / 100;
  if (Math.abs(pawns) < 0.005) return "0.00";
  return `${pawns > 0 ? "+" : "-"}${Math.abs(pawns).toFixed(2)}`;
}

/** Converts a White-perspective score to White's share of the evaluation bar. */
export function evaluationBarWhitePercentage(score: EngineScore | null): number {
  if (!score) return 50;
  if (score.type === "mate") {
    if (score.value > 0) return 100;
    if (score.value < 0) return 0;
    return 50;
  }
  const clamped = Math.max(-MATE_SCORE_CP, Math.min(MATE_SCORE_CP, score.value));
  return 100 / (1 + Math.exp(-0.00368208 * clamped));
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
