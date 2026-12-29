import { Chess } from "chess.js";
import { replaySanLine, splitSanLine } from "./content-parse";
import type { MoveInput, PromotionPiece } from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import type { TrapContent, TrapSide } from "./types";

export interface TrapFrame {
  /** 1-based ply in the full trap line. */
  ply: number;
  moveNumber: number;
  color: "white" | "black";
  side: TrapSide;
  san: string;
  uci: string;
  input: MoveInput;
  fenBefore: string;
  fenAfter: string;
  explanation: string;
  isCriticalMistake: boolean;
  isPunishment: boolean;
  /** True when the move belongs to the side that sets the trap. */
  isTrapSideMove: boolean;
}

export function oppositeTrapSide(side: TrapSide): TrapSide {
  return side === "WHITE" ? "BLACK" : "WHITE";
}

export function colorFromSide(side: TrapSide): "white" | "black" {
  return side === "WHITE" ? "white" : "black";
}

function promotionFromSymbol(promotion: string | undefined): PromotionPiece | undefined {
  if (!promotion) return undefined;
  switch (promotion.toLowerCase()) {
    case "q": return "queen";
    case "r": return "rook";
    case "b": return "bishop";
    case "n": return "knight";
    default: return undefined;
  }
}

export function buildTrapFrames(
  moves: readonly string[],
  startFen?: string,
  criticalMistakePly = 0,
  trapSide?: TrapSide,
): TrapFrame[] {
  const chess = startFen ? new Chess(startFen) : new Chess();
  const frames: TrapFrame[] = [];
  for (const [index, san] of moves.entries()) {
    const fenBefore = chess.fen();
    const move = chess.move(san);
    const ply = index + 1;
    const side = move.color === "w" ? "WHITE" : "BLACK";
    frames.push({
      ply,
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
      fenAfter: chess.fen(),
      explanation: "",
      isCriticalMistake: ply === criticalMistakePly,
      isPunishment: criticalMistakePly > 0 && ply > criticalMistakePly,
      isTrapSideMove: trapSide ? side === trapSide : false,
    });
  }
  return frames;
}

export function buildTrapFramesForContent(
  trap: Pick<TrapContent, "moves" | "criticalMistakePly" | "side" | "moveExplanations">,
  startFen?: string,
): TrapFrame[] {
  const frames = buildTrapFrames(trap.moves, startFen, trap.criticalMistakePly, trap.side);
  const notes = new Map(trap.moveExplanations.map((note) => [note.ply, note.text]));
  return frames.map((frame) => ({
    ...frame,
    explanation: notes.get(frame.ply) ?? "",
  }));
}

export interface TrapPracticePlan {
  /** FEN after the victim's critical mistake, where practice begins. */
  initialFen: string;
  /** All frames of the full trap line for move history and display. */
  frames: TrapFrame[];
  /** Plies where the learner (trap side) must find the move. */
  userPlies: number[];
  targetKey: string;
}

export function buildTrapPracticePlan(
  trap: Pick<TrapContent, "slug" | "moves" | "criticalMistakePly" | "side" | "moveExplanations">,
): TrapPracticePlan {
  const frames = buildTrapFramesForContent(trap);
  const initialFrame = frames[trap.criticalMistakePly - 1];
  if (!initialFrame) {
    throw new Error(`Trap ${trap.slug} has no frame at critical mistake ply ${trap.criticalMistakePly}`);
  }
  const userPlies = frames
    .filter((frame) => frame.ply > trap.criticalMistakePly && frame.isTrapSideMove)
    .map((frame) => frame.ply);
  return {
    initialFen: initialFrame.fenAfter,
    frames,
    userPlies,
    targetKey: `trap:${trap.slug}`,
  };
}

export interface TrapDefensePlan {
  victimSide: TrapSide;
  frames: TrapFrame[];
  /** The trap line move at the critical ply (victim's blunder). */
  criticalMistakeSan: string;
  /** The documented safe move for the victim at the critical ply. */
  safeDefenseSan: string;
  safeDefenseInput: MoveInput;
  safeDefensePly: number;
  defenseFrames: TrapFrame[];
  targetKey: string;
}

export function buildTrapDefensePlan(
  trap: Pick<
    TrapContent,
    "slug" | "moves" | "defenseMoves" | "criticalMistakePly" | "side" | "moveExplanations"
  >,
): TrapDefensePlan {
  const frames = buildTrapFramesForContent(trap);
  const criticalFrame = frames[trap.criticalMistakePly - 1];
  if (!criticalFrame) {
    throw new Error(`Trap ${trap.slug} has no critical frame.`);
  }
  const defenseMoves = trap.defenseMoves;
  const safeSan = defenseMoves[trap.criticalMistakePly - 1];
  if (!safeSan) {
    throw new Error(`Trap ${trap.slug} defense line has no move at critical ply.`);
  }
  const chess = new Chess(criticalFrame.fenBefore);
  let safeMove;
  try {
    safeMove = chess.move(safeSan);
  } catch {
    throw new Error(`Trap ${trap.slug} safe defense move "${safeSan}" is illegal.`);
  }
  const defenseFrames = buildTrapFramesForContent({
    ...trap,
    moves: defenseMoves,
    criticalMistakePly: trap.criticalMistakePly,
    moveExplanations: [],
  });
  return {
    victimSide: oppositeTrapSide(trap.side ?? "WHITE"),
    frames,
    criticalMistakeSan: criticalFrame.san,
    safeDefenseSan: safeMove.san,
    safeDefenseInput: {
      from: safeMove.from as Square,
      to: safeMove.to as Square,
      ...(safeMove.promotion
        ? { promotion: promotionFromSymbol(safeMove.promotion) }
        : {}),
    },
    safeDefensePly: trap.criticalMistakePly,
    defenseFrames,
    targetKey: `trap:${trap.slug}`,
  };
}

export function trapFramesFromMoves(moves: string, startFen?: string): TrapFrame[] {
  return buildTrapFrames(splitSanLine(moves), startFen);
}

export function trapMoveInputForPly(
  moves: readonly string[],
  ply: number,
  startFen?: string,
): MoveInput | null {
  if (ply < 1 || ply > moves.length) return null;
  const fens = replaySanLine(moves.slice(0, ply - 1), startFen);
  const fenBefore = fens[fens.length - 1];
  const chess = new Chess(fenBefore);
  try {
    const move = chess.move(moves[ply - 1]);
    return {
      from: move.from as Square,
      to: move.to as Square,
      ...(move.promotion
        ? { promotion: promotionFromSymbol(move.promotion) }
        : {}),
    };
  } catch {
    return null;
  }
}

export function formatTrapMoveNumber(ply: number, san: string): string {
  const moveNumber = Math.ceil(ply / 2);
  return ply % 2 === 1 ? `${moveNumber}. ${san}` : `${moveNumber}... ${san}`;
}

export function compareMoveInput(
  a: MoveInput,
  b: MoveInput,
): boolean {
  if (a.from !== b.from || a.to !== b.to) return false;
  const promotionA = a.promotion ?? null;
  const promotionB = b.promotion ?? null;
  if (promotionA !== promotionB) return false;
  return true;
}
