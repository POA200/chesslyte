import { Chess } from "chess.js";
import { promotionToSymbol, type PromotionPiece } from "./game";
import type { PieceColor, Square } from "./types";

export type PremoveMode = "OFF" | "ONE" | "MULTI";

export const PREMOVE_MODES: readonly PremoveMode[] = ["OFF", "ONE", "MULTI"];

export const PREMOVE_MODE_LABELS: Record<PremoveMode, string> = {
  OFF: "Off",
  ONE: "One move",
  MULTI: "Multimove",
};

/** Upper bound on queued multimoves so a stray click cannot queue forever. */
export const MAX_PREMOVES = 5;

export interface Premove {
  from: Square;
  to: Square;
  promotion?: PromotionPiece;
}

export function isPremoveMode(value: unknown): value is PremoveMode {
  return value === "OFF" || value === "ONE" || value === "MULTI";
}

function colorChar(side: PieceColor): "w" | "b" {
  return side === "white" ? "w" : "b";
}

/**
 * Returns a FEN where `playerSide` is to move. When the opponent is on move
 * the side-to-move field is flipped and the en-passant target cleared so the
 * position can be used to generate move candidates for premoves.
 */
export function ensurePlayerTurnFen(
  fen: string,
  playerSide: PieceColor,
): string {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 6) return fen;
  const playerTurn = colorChar(playerSide);
  if (parts[1] === playerTurn) return fen;
  parts[1] = playerTurn;
  parts[3] = "-";
  return parts.join(" ");
}

function tryMove(chess: Chess, premove: Premove) {
  try {
    return chess.move({
      from: premove.from,
      to: premove.to,
      promotion: premove.promotion
        ? promotionToSymbol(premove.promotion)
        : undefined,
    });
  } catch {
    return null;
  }
}

export interface PremovePreview {
  /**
   * Virtual board position with every applicable premove applied and the
   * player to move. Drawn on the board while the bot is thinking so queued
   * premoves are visible and the next premove can be chosen from that
   * position.
   */
  fen: string;
  /** SAN of each premove that still applies in sequence. */
  sans: string[];
  /** Index of the first premove that no longer applies, or null. */
  rejectedIndex: number | null;
}

/**
 * Applies the queued premoves to a virtual board (as if the opponent passed)
 * so the UI can render the resulting position, label queued premoves, and
 * generate candidates for the next premove in multimove mode.
 */
export function computePremovePreview(
  fen: string,
  playerSide: PieceColor,
  premoves: readonly Premove[],
): PremovePreview {
  let currentFen = ensurePlayerTurnFen(fen, playerSide);
  const sans: string[] = [];
  let rejectedIndex: number | null = null;

  for (let index = 0; index < premoves.length; index += 1) {
    let chess: Chess;
    try {
      chess = new Chess(currentFen);
    } catch {
      rejectedIndex = index;
      break;
    }
    const premove = premoves[index];
    const move = premove ? tryMove(chess, premove) : null;
    // Capturing a king can only appear when the virtual position has the
    // opponent's king under attack; such moves are never playable premoves.
    if (!move || move.captured === "k") {
      rejectedIndex = index;
      break;
    }
    sans.push(move.san);
    currentFen = ensurePlayerTurnFen(chess.fen(), playerSide);
  }

  return { fen: currentFen, sans, rejectedIndex };
}

/**
 * Validates that a premove can be queued in the current virtual position.
 * Returns the SAN of the move when it is a legal premove candidate.
 */
export function premoveSanForPosition(
  virtualFen: string,
  premove: Premove,
): string | null {
  let chess: Chess;
  try {
    chess = new Chess(virtualFen);
  } catch {
    return null;
  }
  const move = tryMove(chess, premove);
  if (!move || move.captured === "k") return null;
  return move.san;
}

export interface ResolvedPremove {
  san: string;
  fen: string;
}

/**
 * Applies a queued premove to the real game position. Returns null when it is
 * not the player's turn or the move is no longer legal (in which case the
 * caller should discard the remaining premoves).
 */
export function applyPremove(
  fen: string,
  playerSide: PieceColor,
  premove: Premove,
): ResolvedPremove | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }
  const turn: PieceColor = chess.turn() === "w" ? "white" : "black";
  if (turn !== playerSide) return null;
  const move = tryMove(chess, premove);
  if (!move || move.captured === "k") return null;
  return { san: move.san, fen: chess.fen() };
}

export interface AddPremoveResult {
  premoves: Premove[];
  added: boolean;
}

export function addPremove(
  queue: readonly Premove[],
  premove: Premove,
  mode: PremoveMode,
  limit: number = MAX_PREMOVES,
): AddPremoveResult {
  if (mode === "OFF") return { premoves: [...queue], added: false };
  if (mode === "ONE") {
    if (queue.length >= 1) return { premoves: [...queue], added: false };
    return { premoves: [premove], added: true };
  }
  if (queue.length >= Math.max(1, limit)) {
    return { premoves: [...queue], added: false };
  }
  return { premoves: [...queue, premove], added: true };
}

/** Trims a queue when the premove mode changes (e.g. Multimove to One). */
export function limitPremovesForMode(
  premoves: readonly Premove[],
  mode: PremoveMode,
): Premove[] {
  if (mode === "OFF") return [];
  if (mode === "ONE") return premoves.slice(0, 1);
  return premoves.slice(0, MAX_PREMOVES);
}
