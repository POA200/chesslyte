"use client";

import { useEffect, useMemo, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BoardControls } from "@/components/chess/board-controls";
import {
  BOARD_THEMES,
  boardThemeNameFromSetting,
} from "@/components/chess/board-theme";
import { useUserPreferences } from "@/components/providers/user-preferences-provider";
import { ChessBoardView } from "@/components/chess/chess-board-view";
import { MoveHistory, type MoveHistoryEntry } from "@/components/chess/move-history";
import { replayAcademyMoves } from "@/modules/academy/chess";
import type { AcademyExample } from "@/modules/academy/types";
import type { Square } from "@/modules/chess/types";

export interface AnnotatedExampleBoardProps {
  example: AcademyExample;
  index?: number;
}

export function AnnotatedExampleBoard({
  example,
  index = 0,
}: AnnotatedExampleBoardProps) {
  const preferences = useUserPreferences();
  const arrowColor =
    BOARD_THEMES[boardThemeNameFromSetting(preferences.boardTheme)]?.arrow ??
    BOARD_THEMES.forest.arrow;
  const replay = useMemo(
    () => replayAcademyMoves(example.startFen, example.moves),
    [example.startFen, example.moves],
  );
  const [ply, setPly] = useState(0);
  const [orientation, setOrientation] = useState<"white" | "black">(
    preferences.boardOrientation === "BLACK" ? "black" : "white",
  );
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing || ply >= example.moves.length) return;
    const timer = setTimeout(() => {
      if (ply + 1 >= example.moves.length) {
        setPly(example.moves.length);
        setPlaying(false);
      } else {
        setPly(ply + 1);
      }
    }, 1100);
    return () => clearTimeout(timer);
  }, [playing, ply, example.moves.length]);

  const safePly = Math.max(0, Math.min(replay.fens.length - 1, ply));
  const currentMove = safePly > 0 ? replay.moves[safePly - 1] : null;
  const currentAnnotation =
    safePly > 0
      ? example.annotations.find((annotation) => annotation.ply === safePly)
      : null;

  const arrows = useMemo(() => {
    if (!currentMove) return undefined;
    return [
      {
        startSquare: currentMove.from as Square,
        endSquare: currentMove.to as Square,
        color: arrowColor,
      },
    ];
  }, [arrowColor, currentMove]);

  const entries = useMemo<MoveHistoryEntry[]>(
    () =>
      replay.moves.map((move) => {
        const annotation = example.annotations.find(
          (item) => item.ply === move.ply,
        );
        return {
          ply: move.ply,
          moveNumber: move.moveNumber,
          color: move.color,
          san: move.san,
          title: annotation?.text,
        };
      }),
    [example.annotations, replay.moves],
  );

  return (
    <Card size="sm" className="shadow-none">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-muted-foreground">
              Annotated example {index + 1}
            </p>
            <CardTitle>{example.title}</CardTitle>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {example.description}
            </p>
          </div>
          <Badge variant="outline" className="shrink-0">
            Move {safePly} / {replay.moves.length}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="mx-auto w-full max-w-[32rem] space-y-3">
          <ChessBoardView
            fen={replay.fens[safePly]}
            orientation={orientation}
            interactive={false}
            lastMove={
              currentMove
                ? {
                    from: currentMove.from as Square,
                    to: currentMove.to as Square,
                  }
                : null
            }
            arrows={arrows}
            showAnimations
          />
          <BoardControls
            orientation={orientation}
            onFlip={() =>
              setOrientation((value) =>
                value === "white" ? "black" : "white",
              )
            }
            onReset={() => {
              setPlaying(false);
              setPly(0);
            }}
            onFirst={() => {
              setPlaying(false);
              setPly(0);
            }}
            onPrevious={() => {
              setPlaying(false);
              setPly((value) => Math.max(0, value - 1));
            }}
            onNext={() => {
              setPlaying(false);
              setPly((value) => Math.min(replay.moves.length, value + 1));
            }}
            onLast={() => {
              setPlaying(false);
              setPly(replay.moves.length);
            }}
            canGoPrevious={safePly > 0}
            canGoNext={safePly < replay.moves.length}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                if (ply >= replay.moves.length) {
                  setPly(0);
                  setPlaying(true);
                  return;
                }
                setPlaying((value) => !value);
              }}
              aria-label={playing ? "Pause demonstration" : "Play demonstration"}
            >
              {playing ? (
                <Pause className="size-3.5" aria-hidden="true" />
              ) : (
                <Play className="size-3.5" aria-hidden="true" />
              )}
              {playing ? "Pause" : "Play line"}
            </Button>
            <p className="min-w-[12rem] flex-1 text-xs text-muted-foreground">
              Use the controls or select any move to step through the line.
            </p>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-border bg-muted/30 p-3" aria-live="polite">
            <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-muted-foreground">
              {currentMove
                ? `Move ${currentMove.moveNumber}${
                    currentMove.color === "white" ? "" : "..."
                  } ${currentMove.san}`
                : "Starting position"}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-foreground">
              {currentAnnotation?.text ?? example.description}
            </p>
          </div>
          <div className="min-w-0 rounded-lg border border-border p-2">
            <MoveHistory
              entries={entries}
              currentPly={safePly > 0 ? safePly : null}
              onSelectPly={(target) => {
                setPlaying(false);
                setPly(target);
              }}
              emptyMessage="No moves in this example."
              scrollClassName="max-h-52"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
