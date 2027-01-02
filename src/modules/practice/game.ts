import { Chess } from "chess.js";
import {
  STARTING_FEN,
  chessColorToColor,
  getCapturedMaterial,
  getGameStatus,
  recordFromChessJsMove,
  type CapturedMaterial,
  type GameMoveRecord,
  type GameStatus,
} from "@/modules/chess/game";
import type { PieceColor, Square } from "@/modules/chess/types";

export interface PracticeMoveEntry {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
}

export interface PracticeGameSnapshot {
  fen: string;
  turn: PieceColor;
  status: GameStatus;
  lastMove: { from: Square; to: Square } | null;
  checkSquare: Square | null;
  moves: PracticeMoveEntry[];
  records: GameMoveRecord[];
  captured: CapturedMaterial;
  plyCount: number;
}

function checkedKingSquare(chess: Chess): Square | null {
  if (!chess.isCheck()) return null;
  const kingColor = chess.turn();
  for (const row of chess.board()) {
    for (const piece of row) {
      if (piece && piece.type === "k" && piece.color === kingColor) {
        return piece.square as Square;
      }
    }
  }
  return null;
}

function replayChess(sans: readonly string[], startFen: string): Chess {
  const chess = new Chess(startFen);
  for (const san of sans) {
    chess.move(san);
  }
  return chess;
}

/**
 * Rebuilds the full position, status, move list, and captured material from a
 * SAN history starting at the initial position. Throws if a move is illegal.
 */
export function replayPracticeMoves(
  sans: readonly string[],
  startFen: string = STARTING_FEN,
): PracticeGameSnapshot {
  const chess = replayChess(sans, startFen);
  const records = chess
    .history({ verbose: true })
    .map((move, index) => recordFromChessJsMove(move, index));
  const status = getGameStatus(chess);
  const lastRecord = records[records.length - 1] ?? null;
  return {
    fen: chess.fen(),
    turn: chessColorToColor(chess.turn()),
    status,
    lastMove: lastRecord
      ? { from: lastRecord.from, to: lastRecord.to }
      : null,
    checkSquare: checkedKingSquare(chess),
    moves: records.map((record) => ({
      ply: record.ply,
      moveNumber: record.moveNumber,
      color: record.color,
      san: record.san,
    })),
    records,
    captured: getCapturedMaterial(records),
    plyCount: records.length,
  };
}

export type PracticeResultCode = "1-0" | "0-1" | "1/2-1/2" | "*";

export interface PracticePgnHeaders {
  white: string;
  black: string;
  result: PracticeResultCode;
  event?: string;
  site?: string;
  /** PGN date in `YYYY.MM.DD` form. Defaults to today's UTC date. */
  date?: string;
}

function defaultPgnDate(now: Date): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  return `${year}.${month}.${day}`;
}

export function buildPracticePgn(
  sans: readonly string[],
  headers: PracticePgnHeaders,
  now: Date = new Date(),
): string {
  const chess = replayChess(sans, STARTING_FEN);
  chess.setHeader("Event", headers.event ?? "Chesslyte Bot Practice");
  chess.setHeader("Site", headers.site ?? "Chesslyte");
  chess.setHeader("Date", headers.date ?? defaultPgnDate(now));
  chess.setHeader("White", headers.white);
  chess.setHeader("Black", headers.black);
  chess.setHeader("Result", headers.result);
  return chess.pgn({ maxWidth: 80, newline: "\n" });
}
