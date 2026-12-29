import { Chess } from "chess.js";
import { STARTING_FEN, sideToMoveFromFen } from "@/modules/chess/game";
import type { AcademyObjectiveEvaluation } from "./types";

export interface AcademyLineMove {
  ply: number;
  moveNumber: number;
  color: "white" | "black";
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion: string | null;
  fenBefore: string;
  fenAfter: string;
}

export function normalizeAcademySan(san: string): string {
  return san.trim().replace(/[!?]+$/g, "");
}

export function replayAcademyMoves(
  startFen: string | undefined,
  moves: readonly string[],
): { fens: string[]; moves: AcademyLineMove[] } {
  const chess = new Chess(startFen ?? STARTING_FEN);
  const fens: string[] = [chess.fen()];
  const played: AcademyLineMove[] = [];
  for (const [index, rawSan] of moves.entries()) {
    const san = normalizeAcademySan(rawSan);
    const fenBefore = chess.fen();
    let move;
    try {
      move = chess.move(san);
    } catch (error) {
      throw new Error(
        `Illegal move at ply ${index + 1} ("${rawSan}"): ${
          error instanceof Error ? error.message : "illegal move"
        }`,
      );
    }
    if (!move) {
      throw new Error(`Illegal move at ply ${index + 1} ("${rawSan}").`);
    }
    const fenAfter = chess.fen();
    const fullMove = Number.parseInt(fenBefore.split(/\s+/)[5] ?? "1", 10) || 1;
    played.push({
      ply: index + 1,
      moveNumber: fullMove,
      color: move.color === "w" ? "white" : "black",
      san: move.san,
      uci: `${move.from}${move.to}${move.promotion ?? ""}`,
      from: move.from,
      to: move.to,
      promotion: move.promotion ?? null,
      fenBefore,
      fenAfter,
    });
    fens.push(fenAfter);
  }
  return { fens, moves: played };
}

export function sanToUci(startFen: string, san: string): string {
  const chess = new Chess(startFen);
  const move = chess.move(normalizeAcademySan(san));
  if (!move) throw new Error(`Illegal move "${san}".`);
  return `${move.from}${move.to}${move.promotion ?? ""}`;
}

export function uciToSan(startFen: string, uci: string): string | null {
  const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci.trim());
  if (!match) return null;
  try {
    const chess = new Chess(startFen);
    const move = chess.move({
      from: match[1],
      to: match[2],
      promotion: match[3],
    });
    return move?.san ?? null;
  } catch {
    return null;
  }
}

export function legalMoveSans(fen: string): string[] {
  const chess = new Chess(fen);
  return chess.moves().map((item) => normalizeAcademySan(item));
}

export function exerciseUserColor(
  fen: string,
  userSide?: "WHITE" | "BLACK",
): "w" | "b" {
  if (userSide === "WHITE") return "w";
  if (userSide === "BLACK") return "b";
  return sideToMoveFromFen(fen) === "white" ? "w" : "b";
}

function sideName(color: "w" | "b"): "White" | "Black" {
  return color === "w" ? "White" : "Black";
}

export function evaluateAcademyObjective(
  exercise: {
    fen: string;
    objectiveType: AcademyObjectiveTypeLike;
    userSide?: "WHITE" | "BLACK";
    targetPlies?: number;
  },
  movesSan: readonly string[],
): AcademyObjectiveEvaluation {
  const userColor = exerciseUserColor(exercise.fen, exercise.userSide);
  const chess = new Chess(exercise.fen);
  let userPromoted = false;
  let lastMoveColor: "w" | "b" | null = null;

  for (const [index, rawSan] of movesSan.entries()) {
    let move;
    try {
      move = chess.move(normalizeAcademySan(rawSan));
    } catch (error) {
      throw new Error(
        `Illegal move at ply ${index + 1} ("${rawSan}"): ${
          error instanceof Error ? error.message : "illegal move"
        }`,
      );
    }
    if (!move) {
      throw new Error(`Illegal move at ply ${index + 1} ("${rawSan}").`);
    }
    lastMoveColor = move.color;
    if (move.color === userColor && move.promotion) userPromoted = true;
  }

  const finalFen = chess.fen();
  const terminal = chess.isGameOver();
  const isCheckmate = chess.isCheckmate();
  const isDraw = chess.isDraw();
  const userDeliveredMate = isCheckmate && lastMoveColor === userColor;
  const userGotMated = isCheckmate && lastMoveColor !== null && lastMoveColor !== userColor;
  const targetPlies =
    exercise.targetPlies ??
    (exercise.objectiveType === "SURVIVE"
      ? 12
      : exercise.objectiveType === "PRACTICE"
        ? 8
        : exercise.objectiveType === "DRAW"
          ? 12
          : undefined);
  const plies = movesSan.length;
  const userLabel = sideName(userColor);

  let achieved = false;
  let failed = false;
  let reason = "";

  switch (exercise.objectiveType) {
    case "CHECKMATE":
    case "WIN": {
      if (userDeliveredMate) {
        achieved = true;
        reason = `${userLabel} delivered checkmate.`;
      } else if (userGotMated) {
        failed = true;
        reason = `Your king was checkmated. Retry and convert the technique.`;
      } else if (terminal) {
        failed = true;
        reason = "The game ended without a checkmate. Retry the drill.";
      } else {
        reason = `Deliver checkmate with ${userLabel} against Stockfish.`;
      }
      break;
    }
    case "PROMOTION": {
      if (userPromoted) {
        achieved = true;
        reason = `${userLabel} promoted a pawn.`;
      } else if (userGotMated) {
        failed = true;
        reason = "Your king was checkmated before you could promote.";
      } else if (terminal) {
        failed = true;
        reason = "The game ended before a promotion. Retry the drill.";
      } else {
        reason = `Advance and promote a pawn with ${userLabel}.`;
      }
      break;
    }
    case "DRAW": {
      if (isDraw) {
        achieved = true;
        reason = "The game reached a draw — objective achieved.";
      } else if (userDeliveredMate) {
        achieved = true;
        reason = `${userLabel} won the position, exceeding the draw objective.`;
      } else if (userGotMated) {
        failed = true;
        reason = "Your king was checkmated. Try again and hold the draw.";
      } else if (targetPlies !== undefined && plies >= targetPlies) {
        achieved = true;
        reason = `You held the position for ${targetPlies} plies against Stockfish.`;
      } else {
        reason = `Hold the draw. The drill completes when the game is drawn or you survive ${
          targetPlies ?? 12
        } plies.`;
      }
      break;
    }
    case "SURVIVE": {
      const limit = targetPlies ?? 12;
      if (isDraw || userDeliveredMate) {
        achieved = true;
        reason = isDraw
          ? "The game reached a draw — objective achieved."
          : `${userLabel} delivered checkmate.`;
      } else if (userGotMated) {
        failed = true;
        reason = "Your king was checkmated before the survival target.";
      } else if (plies >= limit) {
        achieved = true;
        reason = `You survived ${limit} plies against Stockfish.`;
      } else {
        reason = `Hold the position for ${limit} plies against Stockfish.`;
      }
      break;
    }
    case "PRACTICE": {
      const limit = targetPlies ?? 8;
      if (userDeliveredMate || isDraw) {
        achieved = true;
        reason = userDeliveredMate
          ? `${userLabel} finished the practice sequence with checkmate.`
          : "The practice game reached a draw.";
      } else if (userGotMated) {
        failed = true;
        reason = "Your king was checkmated during the practice sequence. Retry the position.";
      } else if (plies >= limit) {
        achieved = true;
        reason = `Practice sequence complete: ${limit} plies played against Stockfish.`;
      } else {
        reason = `Play ${limit} plies from this position against Stockfish, then review the engine evaluation.`;
      }
      break;
    }
    default: {
      reason = "Unknown objective.";
      failed = true;
    }
  }

  return {
    achieved,
    failed,
    terminal,
    finalFen,
    plies,
    userColor,
    reason,
  };
}

type AcademyObjectiveTypeLike =
  | "CHECKMATE"
  | "WIN"
  | "PROMOTION"
  | "DRAW"
  | "SURVIVE"
  | "PRACTICE";
