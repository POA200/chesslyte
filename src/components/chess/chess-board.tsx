"use client";

import { useUserPreferences } from "@/components/providers/user-preferences-provider";
import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useChessGame } from "@/hooks/use-chess-game";
import { STARTING_FEN } from "@/modules/chess/game";
import { cn } from "@/lib/utils";
import type { MoveHistoryEntry } from "./move-history";
import { BoardControls } from "./board-controls";
import { CapturedPieces } from "./captured-pieces";
import { ChessBoardView } from "./chess-board-view";
import { MoveHistory } from "./move-history";
import { PositionIo, type LoadResult } from "./position-io";
import type { BoardThemeName } from "./board-theme";

export interface ChessBoardProps {
  /** Starting position. Reset returns to this position (defaults to startpos). */
  initialFen?: string;
  initialOrientation?: "white" | "black";
  boardTheme?: BoardThemeName;
  showCoordinates?: boolean;
  showAnimations?: boolean;
  showHistory?: boolean;
  showCapturedPieces?: boolean;
  showControls?: boolean;
  showImportExport?: boolean;
  className?: string;
  boardClassName?: string;
}

/**
 * Reusable, self-contained chess board with legal move validation, drag and
 * click-to-move, promotion selection, highlights, board flip/reset, undo/redo,
 * move history, captured pieces, and FEN/PGN import/export.
 */
export function ChessBoard({
  initialFen = STARTING_FEN,
  initialOrientation,
  boardTheme,
  showCoordinates,
  showAnimations,
  showHistory = true,
  showCapturedPieces = true,
  showControls = true,
  showImportExport = true,
  className,
  boardClassName,
}: ChessBoardProps) {
  const preferences = useUserPreferences();
  const game = useChessGame(initialFen);
  const [orientation, setOrientation] = useState<"white" | "black">(
    initialOrientation ??
      (preferences.boardOrientation === "BLACK" ? "black" : "white"),
  );

  const historyEntries = useMemo<MoveHistoryEntry[]>(
    () =>
      game.history.map((move) => ({
        ply: move.ply,
        moveNumber: move.moveNumber,
        color: move.color,
        san: move.san,
      })),
    [game.history],
  );

  const pgn = game.exportPgn();

  const handleLoadFen = (fen: string): LoadResult => {
    if (!fen) return { ok: false, error: "Enter a FEN to load." };
    try {
      game.loadFen(fen);
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Could not load that FEN.",
      };
    }
  };

  const handleLoadPgn = (rawPgn: string): LoadResult => {
    if (!rawPgn) return { ok: false, error: "Paste a PGN to import." };
    try {
      game.loadPgn(rawPgn);
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Could not load that PGN.",
      };
    }
  };

  const handleReset = () => {
    game.reset(initialFen);
    toast.success("Board reset");
  };

  return (
    <div
      className={cn(
        "grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]",
        className,
      )}
    >
      <div className="space-y-3">
        <div className={cn("mx-auto w-full max-w-[40rem]", boardClassName)}>
          <ChessBoardView
            fen={game.fen}
            orientation={orientation}
            boardTheme={boardTheme}
            showCoordinates={showCoordinates}
            showAnimations={showAnimations}
            lastMove={
              game.lastMove
                ? { from: game.lastMove.from, to: game.lastMove.to }
                : null
            }
            checkSquare={game.checkedKingSquare}
            onMove={(input) => {
              const result = game.move(input);
              if (!result.ok) {
                toast.error(result.error ?? "That move is not legal.");
                return false;
              }
              return true;
            }}
          />
        </div>
        {showControls ? (
          <BoardControls
            orientation={orientation}
            onFlip={() =>
              setOrientation((value) =>
                value === "white" ? "black" : "white",
              )
            }
            onReset={handleReset}
            onUndo={game.undo}
            onRedo={game.redo}
            canUndo={game.canUndo}
            canRedo={game.canRedo}
            className="mx-auto w-full max-w-[40rem]"
          />
        ) : null}
      </div>

      <div className="space-y-4">
        <Card size="sm" className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2">
              <span>Position</span>
              <Badge
                variant="outline"
                className={cn(
                  "rounded-full text-[0.68rem]",
                  game.status.isGameOver
                    ? "border-primary/30 bg-primary/10 text-primary"
                    : "border-border text-muted-foreground",
                )}
              >
                {game.status.isGameOver
                  ? "Game over"
                  : game.turn === "white"
                    ? "White to move"
                    : "Black to move"}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="text-sm text-muted-foreground">{game.status.label}</p>
            {game.status.isCheck && !game.status.isCheckmate ? (
              <p className="text-sm font-medium text-destructive">
                Check — the king is in danger.
              </p>
            ) : null}
            {showCapturedPieces ? (
              <div className="border-t border-border pt-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Captured pieces
                </p>
                <CapturedPieces captured={game.captured} />
              </div>
            ) : null}
          </CardContent>
        </Card>

        {showHistory ? (
          <Card size="sm" className="shadow-none">
            <CardHeader>
              <CardTitle>Move history</CardTitle>
            </CardHeader>
            <CardContent>
              <MoveHistory
                entries={historyEntries}
                currentPly={game.history.length}
                emptyMessage="No moves yet. Drag a piece or click a square to begin."
                scrollClassName="max-h-56"
              />
            </CardContent>
          </Card>
        ) : null}

        {showImportExport ? (
          <PositionIo
            fen={game.fen}
            pgn={pgn}
            onLoadFen={handleLoadFen}
            onLoadPgn={handleLoadPgn}
            trigger={
              <Button type="button" variant="outline" size="sm" className="w-full">
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Import / export FEN & PGN
              </Button>
            }
          />
        ) : null}
      </div>
    </div>
  );
}
