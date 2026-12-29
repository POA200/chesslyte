"use client";

import { useCallback, useState } from "react";
import {
  ChessGame,
  STARTING_FEN,
  type CapturedMaterial,
  type GameMoveRecord,
  type GameStatus,
  type MoveAttemptResult,
  type MoveInput,
} from "@/modules/chess/game";
import type { PieceColor, Square } from "@/modules/chess/types";

export interface ChessGameSnapshot {
  fen: string;
  turn: PieceColor;
  status: GameStatus;
  history: GameMoveRecord[];
  captured: CapturedMaterial;
  lastMove: GameMoveRecord | null;
  checkedKingSquare: Square | null;
  canUndo: boolean;
  canRedo: boolean;
}

function buildSnapshot(game: ChessGame): ChessGameSnapshot {
  return {
    fen: game.fen,
    turn: game.turn,
    status: game.status,
    history: game.history(),
    captured: game.capturedPieces(),
    lastMove: game.lastMove(),
    checkedKingSquare: game.checkedKingSquare(),
    canUndo: game.canUndo(),
    canRedo: game.canRedo(),
  };
}

export function useChessGame(initialFen: string = STARTING_FEN) {
  const [state, setState] = useState(() => {
    const game = new ChessGame(initialFen);
    return { game, snapshot: buildSnapshot(game) };
  });
  const { game, snapshot } = state;

  const refresh = useCallback(() => {
    setState((previous) => ({
      game: previous.game,
      snapshot: buildSnapshot(previous.game),
    }));
  }, []);

  const move = useCallback(
    (input: MoveInput): MoveAttemptResult => {
      const result = game.tryMove(input);
      if (result.ok) refresh();
      return result;
    },
    [game, refresh],
  );

  const undo = useCallback(() => {
    const move = game.undo();
    if (move) refresh();
    return move;
  }, [game, refresh]);

  const redo = useCallback(() => {
    const move = game.redo();
    if (move) refresh();
    return move;
  }, [game, refresh]);

  const reset = useCallback(
    (fen: string = STARTING_FEN) => {
      game.reset(fen);
      refresh();
    },
    [game, refresh],
  );

  const loadFen = useCallback(
    (fen: string) => {
      game.loadFen(fen);
      refresh();
    },
    [game, refresh],
  );

  const loadPgn = useCallback(
    (pgn: string) => {
      game.loadPgn(pgn);
      refresh();
    },
    [game, refresh],
  );

  const exportFen = useCallback(() => game.fen, [game]);

  const exportPgn = useCallback(() => game.exportPgn(), [game]);

  return {
    ...snapshot,
    move,
    undo,
    redo,
    reset,
    loadFen,
    loadPgn,
    exportFen,
    exportPgn,
  };
}
