import type { BoardSide } from "./orientation";
import type { Square } from "./types";

export type AnnotationTone =
  | "brilliant"
  | "great"
  | "best"
  | "excellent"
  | "good"
  | "book"
  | "inaccuracy"
  | "mistake"
  | "blunder"
  | "missed"
  | "info"
  | "success"
  | "warning"
  | "error";

export interface BoardArrow {
  id?: string;
  from: Square;
  to: Square;
  color?: string;
  width?: number;
  opacity?: number;
}

export interface BoardSquareHighlight {
  square: Square;
  color?: string;
  opacity?: number;
  label?: string;
}

export interface BoardPieceHighlight {
  square: Square;
  color?: string;
  style?: "ring" | "glow";
}

export interface BoardSquareBadge {
  square: Square;
  label: string;
  symbol?: string;
  icon?: "sparkles" | "star" | "check" | "book" | "alert" | "x" | "question" | "dots";
  tone?: AnnotationTone;
  color?: string;
  textColor?: string;
  position?: "top-right" | "top-left" | "bottom-right" | "bottom-left";
}

export interface BoardAnnotations {
  arrows?: BoardArrow[];
  highlights?: BoardSquareHighlight[];
  pieceHighlights?: BoardPieceHighlight[];
  badges?: BoardSquareBadge[];
  checkSquare?: Square | null;
}

export const ANNOTATION_COLORS: Record<AnnotationTone, string> = {
  brilliant: "#16a34a",
  great: "#2563eb",
  best: "#15803d",
  excellent: "#0d9488",
  good: "#64748b",
  book: "#a16207",
  inaccuracy: "#d97706",
  mistake: "#ea580c",
  blunder: "#dc2626",
  missed: "#b45309",
  info: "#2563eb",
  success: "#15803d",
  warning: "#d97706",
  error: "#dc2626",
};

export const LESSON_ARROW_COLOR = "#1f7a4d";
export const BEST_MOVE_ARROW_COLOR = "#2563eb";
export const PUZZLE_HINT_COLOR = "#1f7a4d";

export const DEFAULT_ANNOTATIONS: BoardAnnotations = {};

export function emptyAnnotations(): BoardAnnotations {
  return {};
}

export function mergeAnnotations(
  ...sets: Array<BoardAnnotations | null | undefined>
): BoardAnnotations {
  const merged: BoardAnnotations = {};
  const arrows: BoardArrow[] = [];
  const highlights: BoardSquareHighlight[] = [];
  const pieceHighlights: BoardPieceHighlight[] = [];
  const badges: BoardSquareBadge[] = [];
  let checkSquare: Square | null = null;
  for (const set of sets) {
    if (!set) continue;
    if (set.arrows) arrows.push(...set.arrows);
    if (set.highlights) highlights.push(...set.highlights);
    if (set.pieceHighlights) pieceHighlights.push(...set.pieceHighlights);
    if (set.badges) badges.push(...set.badges);
    if (set.checkSquare) checkSquare = set.checkSquare;
  }
  if (arrows.length > 0) merged.arrows = arrows;
  if (highlights.length > 0) merged.highlights = highlights;
  if (pieceHighlights.length > 0) merged.pieceHighlights = pieceHighlights;
  if (badges.length > 0) merged.badges = badges;
  if (checkSquare) merged.checkSquare = checkSquare;
  return merged;
}

export function isEmptyAnnotations(annotations: BoardAnnotations | null | undefined): boolean {
  if (!annotations) return true;
  return !(
    (annotations.arrows?.length ?? 0) > 0 ||
    (annotations.highlights?.length ?? 0) > 0 ||
    (annotations.pieceHighlights?.length ?? 0) > 0 ||
    (annotations.badges?.length ?? 0) > 0 ||
    Boolean(annotations.checkSquare)
  );
}

export interface GridPoint {
  /** File index from the left edge of the rendered board (0-7). */
  col: number;
  /** Rank index from the top edge of the rendered board (0-7). */
  row: number;
}

/**
 * Maps a chess square to its grid position for the given orientation. This is
 * the single source of truth for arrows, highlights and badges so every
 * annotation stays aligned when the board is flipped.
 */
export function squareToGrid(square: string, orientation: BoardSide): GridPoint {
  const file = square.charCodeAt(0) - 97; // a=0 ... h=7
  const rank = Number.parseInt(square[1] ?? "0", 10); // 1..8
  const safeFile = Number.isFinite(file) ? Math.min(7, Math.max(0, file)) : 0;
  const safeRank = Number.isFinite(rank) ? Math.min(8, Math.max(1, rank)) : 1;
  if (orientation === "white") {
    return { col: safeFile, row: 8 - safeRank };
  }
  return { col: 7 - safeFile, row: safeRank - 1 };
}

/** Centre of a square in a 0-100 percentage coordinate space. */
export function squareCenterPercent(
  square: string,
  orientation: BoardSide,
): { x: number; y: number } {
  const { col, row } = squareToGrid(square, orientation);
  return { x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5 };
}

export interface ArrowGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  headPoints: string;
}

/** Computes arrow shaft and arrowhead geometry in an 8x8 board grid. */
export function arrowGeometry(
  from: Square,
  to: Square,
  orientation: BoardSide,
): ArrowGeometry {
  const start = squareToGrid(from, orientation);
  const end = squareToGrid(to, orientation);
  const sx = start.col + 0.5;
  const sy = start.row + 0.5;
  const ex = end.col + 0.5;
  const ey = end.row + 0.5;
  const dx = ex - sx;
  const dy = ey - sy;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  // Start just outside the centre and stop short of the destination so the
  // arrowhead sits neatly near the target square without hiding pieces.
  const startOffset = 0.16;
  const endOffset = 0.34;
  const x1 = sx + ux * startOffset;
  const y1 = sy + uy * startOffset;
  const tipX = ex - ux * endOffset;
  const tipY = ey - uy * endOffset;
  const headLength = 0.32;
  const headWidth = 0.17;
  const baseX = tipX - ux * headLength;
  const baseY = tipY - uy * headLength;
  const perpX = -uy;
  const perpY = ux;
  const leftX = baseX + perpX * headWidth;
  const leftY = baseY + perpY * headWidth;
  const rightX = baseX - perpX * headWidth;
  const rightY = baseY - perpY * headWidth;
  return {
    x1,
    y1,
    x2: baseX,
    y2: baseY,
    headPoints: `${tipX},${tipY} ${leftX},${leftY} ${rightX},${rightY}`,
  };
}
