import { Chess } from "chess.js";
import type { MoveInput, PromotionPiece } from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import { replaySanLine, splitSanLine } from "./content-parse";
import type { TrapSide } from "./types";

export interface PracticeSessionFrame {
  /** 1-based ply in the line. */
  ply: number;
  moveNumber: number;
  color: "white" | "black";
  side: TrapSide;
  san: string;
  uci: string;
  input: MoveInput;
  fenBefore: string;
  fenAfter: string;
  isUserMove: boolean;
}

function promotionFromSymbol(promotion: string | undefined): PromotionPiece | undefined {
  if (!promotion) return undefined;
  switch (promotion.toLowerCase()) {
    case "q":
      return "queen";
    case "r":
      return "rook";
    case "b":
      return "bishop";
    case "n":
      return "knight";
    default:
      return undefined;
  }
}

export function buildPracticeFrames(
  movesInput: string,
  startFen: string,
  trainedSide: TrapSide,
): PracticeSessionFrame[] {
  const moves = splitSanLine(movesInput);
  const fens = replaySanLine(moves, startFen);
  const chess = new Chess(startFen);
  const frames: PracticeSessionFrame[] = [];
  for (const [index, san] of moves.entries()) {
    const fenBefore = chess.fen();
    const move = chess.move(san);
    const side: TrapSide = move.color === "w" ? "WHITE" : "BLACK";
    frames.push({
      ply: index + 1,
      moveNumber: Number.parseInt(fenBefore.split(" ")[5] ?? "1", 10) || 1,
      color: move.color === "w" ? "white" : "black",
      side,
      san: move.san,
      uci: `${move.from}${move.to}${move.promotion ?? ""}`,
      input: {
        from: move.from as Square,
        to: move.to as Square,
        ...(move.promotion
          ? { promotion: promotionFromSymbol(move.promotion) }
          : {}),
      },
      fenBefore,
      fenAfter: fens[index + 1] ?? chess.fen(),
      isUserMove: side === trainedSide,
    });
  }
  return frames;
}

/** Skips any leading opponent moves so the learner is prompted on their turn. */
export function advanceAutoFrames(
  frames: readonly PracticeSessionFrame[],
  startPly: number,
  trainedSide: TrapSide,
): number {
  let cursor = startPly;
  while (cursor < frames.length && frames[cursor].side !== trainedSide) {
    cursor += 1;
  }
  return cursor;
}

export function moveInputsEqual(a: MoveInput, b: MoveInput): boolean {
  if (a.from !== b.from || a.to !== b.to) return false;
  return (a.promotion ?? null) === (b.promotion ?? null);
}

export function describeAttemptSan(fen: string, input: MoveInput): string {
  try {
    const chess = new Chess(fen);
    const move = chess.move({
      from: input.from,
      to: input.to,
      promotion: input.promotion
        ? input.promotion === "queen"
          ? "q"
          : input.promotion === "rook"
            ? "r"
            : input.promotion === "bishop"
              ? "b"
              : "n"
        : undefined,
    });
    return move.san;
  } catch {
    return `${input.from}-${input.to}`;
  }
}
