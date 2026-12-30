import type { MoveInput } from "@/modules/chess/game";
import {
  buildPuzzleLineSet,
  matchingLinesForMove,
  matchingLinesForPrefix,
  moveToLineMove,
  replayUciLine,
  type PuzzleLineSet,
} from "./solution";
import type { PuzzleLineMove } from "./types";

export interface PuzzleValidationInput {
  fen: string;
  movesUci: readonly string[];
  acceptedLines?: readonly string[][];
}

export interface PuzzleCorrectResult {
  result: "correct" | "solved";
  userMove: PuzzleLineMove;
  opponentReply?: PuzzleLineMove;
  /** All moves including the opponent setup move, user move and replies. */
  history: string[];
  fenAfterUser: string;
  fen: string;
  lastMove: { from: string; to: string };
  line: string[];
}

export interface PuzzleIncorrectResult {
  result: "incorrect";
  userMove: PuzzleLineMove;
  fenAfterUser: string;
  fen: string;
  lastMove: { from: string; to: string };
  /** True when the wrong move does not end the attempt. */
  retryable: boolean;
}

export type PuzzleMoveValidation =
  | { ok: true; data: PuzzleCorrectResult | PuzzleIncorrectResult }
  | { ok: false; error: string };

export type PuzzleHintValidation =
  | { ok: true; data: { uci: string; san: string; from: string; to: string } }
  | { ok: false; error: string };

export type PuzzlePrefixValidation =
  | { ok: true; lineSet: PuzzleLineSet; prefix: string[]; fen: string }
  | { ok: false; error: string };

/**
 * Normalises the played-move prefix and verifies it is the solver's turn.
 * Prefixes always include the opponent setup move when the puzzle uses the
 * Lichess format, so it contains an odd number of plies on the solver's turn.
 */
export function normalizePuzzlePrefix(
  input: PuzzleValidationInput,
  playedMoves: readonly string[],
): PuzzlePrefixValidation {
  const lineSet = buildPuzzleLineSet(
    input.fen,
    input.movesUci,
    input.acceptedLines ?? [],
  );
  if (!lineSet) {
    return { ok: false, error: "This puzzle has invalid solution data." };
  }
  let prefix = [...playedMoves];
  if (lineSet.hasSetup && prefix.length === 0 && lineSet.setupUci) {
    prefix = [lineSet.setupUci];
  }
  if (lineSet.hasSetup) {
    if (prefix.length < 1 || prefix[0] !== lineSet.setupUci) {
      return {
        ok: false,
        error: "This puzzle state is out of sync. Restart the puzzle.",
      };
    }
    if (prefix.length % 2 === 0) {
      return { ok: false, error: "Wait for the opponent's reply." };
    }
  } else {
    if (prefix.length % 2 !== 0) {
      return { ok: false, error: "Wait for the opponent's reply." };
    }
  }
  if (matchingLinesForPrefix(lineSet.linesUci, prefix).length === 0) {
    return {
      ok: false,
      error: "This puzzle state is out of sync. Restart the puzzle.",
    };
  }
  const replay = replayUciLine(input.fen, prefix);
  if (!replay) {
    return {
      ok: false,
      error: "This puzzle state is out of sync. Restart the puzzle.",
    };
  }
  return { ok: true, lineSet, prefix, fen: replay.finalFen };
}

/**
 * Validates a solver move against the accepted solution lines. Wrong moves are
 * reported without ending the attempt by default; the opponent's forced reply
 * is returned automatically after a correct move.
 */
export function validatePuzzleMove(input: {
  puzzle: PuzzleValidationInput;
  playedMoves: readonly string[];
  move: string;
  /** When true a wrong move finalizes the attempt (e.g. Puzzle Rush/Survival). */
  finalizeIncorrect?: boolean;
}): PuzzleMoveValidation {
  const prefixCheck = normalizePuzzlePrefix(input.puzzle, input.playedMoves);
  if (!prefixCheck.ok) return prefixCheck;
  const { lineSet, prefix, fen: currentFen } = prefixCheck;
  const currentMove = moveToLineMove(currentFen, input.move);
  if (!currentMove) {
    return { ok: false, error: "That move is not legal in this position." };
  }

  const matchingLines = matchingLinesForMove(lineSet.linesUci, prefix, input.move);
  if (matchingLines.length === 0) {
    const retryable = !input.finalizeIncorrect;
    return {
      ok: true,
      data: {
        result: "incorrect",
        userMove: currentMove,
        fenAfterUser: currentFen,
        fen: currentFen,
        lastMove: {
          from: currentMove.from,
          to: currentMove.to,
        },
        retryable,
      },
    };
  }

  const line = matchingLines[0];
  const historyAfterUser = [...prefix, input.move];
  const replayAfterUser = replayUciLine(input.puzzle.fen, historyAfterUser);
  const userMove = replayAfterUser?.moves[replayAfterUser.moves.length - 1];
  if (!replayAfterUser || !userMove) {
    return { ok: false, error: "Could not apply the move." };
  }

  let opponentReply: PuzzleLineMove | undefined;
  let finalHistory = historyAfterUser;
  let finalFen = userMove.fenAfter;
  let lastMove = { from: userMove.from, to: userMove.to };

  if (historyAfterUser.length < line.length) {
    const opponentUci = line[historyAfterUser.length];
    finalHistory = [...historyAfterUser, opponentUci];
    const replayFinal = replayUciLine(input.puzzle.fen, finalHistory);
    if (!replayFinal || replayFinal.moves.length !== finalHistory.length) {
      return { ok: false, error: "Could not apply the opponent's reply." };
    }
    opponentReply = replayFinal.moves[replayFinal.moves.length - 1];
    finalFen = replayFinal.finalFen;
    lastMove = { from: opponentReply.from, to: opponentReply.to };
  }

  const solved = finalHistory.length >= line.length;
  return {
    ok: true,
    data: {
      result: solved ? "solved" : "correct",
      userMove,
      ...(opponentReply ? { opponentReply } : {}),
      history: finalHistory,
      fenAfterUser: userMove.fenAfter,
      fen: finalFen,
      lastMove,
      line,
    },
  };
}

export function getPuzzleHint(input: {
  puzzle: PuzzleValidationInput;
  playedMoves: readonly string[];
}): PuzzleHintValidation {
  const prefixCheck = normalizePuzzlePrefix(input.puzzle, input.playedMoves);
  if (!prefixCheck.ok) return prefixCheck;
  const { lineSet, prefix } = prefixCheck;
  const matching = matchingLinesForPrefix(lineSet.linesUci, prefix);
  if (matching.length === 0) {
    return {
      ok: false,
      error: "This puzzle state is out of sync. Restart the puzzle.",
    };
  }
  const line = matching[0];
  const nextUci = line[prefix.length];
  if (!nextUci) return { ok: false, error: "This puzzle is already complete." };
  const replay = replayUciLine(input.puzzle.fen, line.slice(0, prefix.length + 1));
  const move = replay?.moves[replay.moves.length - 1];
  if (!move) return { ok: false, error: "Could not calculate the hint." };
  return {
    ok: true,
    data: { uci: move.uci, san: move.san, from: move.from, to: move.to },
  };
}

export function uciMoveToInput(uci: string): MoveInput | null {
  const match = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(uci);
  if (!match) return null;
  const promotionMap: Record<string, MoveInput["promotion"]> = {
    q: "queen",
    r: "rook",
    b: "bishop",
    n: "knight",
  };
  return {
    from: match[1] as MoveInput["from"],
    to: match[2] as MoveInput["to"],
    ...(match[3] ? { promotion: promotionMap[match[3]] } : {}),
  };
}
