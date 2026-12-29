"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Lightbulb,
  Loader2,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BoardControls } from "@/components/chess/board-controls";
import { ChessBoardView } from "@/components/chess/chess-board-view";
import { MoveHistory } from "@/components/chess/move-history";
import type { PuzzleOutcome } from "@/components/puzzles/use-puzzle-attempt";
import {
  PUZZLE_DIFFICULTY_LABELS,
  PUZZLE_SIDE_LABELS,
} from "@/modules/puzzles/types";
import { cn } from "@/lib/utils";

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function formatSolutionLine(sans: readonly string[], fen: string): string {
  const parts = fen.split(" ");
  const startingBlack = parts[1] === "b";
  let moveNumber = Number.parseInt(parts[5] ?? "1", 10) || 1;
  const segments: string[] = [];
  let index = 0;
  if (startingBlack && sans.length > 0) {
    segments.push(`${moveNumber}... ${sans[0]}`);
    index = 1;
    moveNumber += 1;
  }
  for (; index < sans.length; index += 2) {
    const white = sans[index];
    const black = sans[index + 1];
    segments.push(black ? `${moveNumber}. ${white} ${black}` : `${moveNumber}. ${white}`);
    moveNumber += 1;
  }
  return segments.join(" ");
}

export interface PuzzleCompletedViewProps {
  outcome: PuzzleOutcome;
  hasPrevious: boolean;
  onPrevious: () => void;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  loadingNext?: boolean;
  onRestart: () => void;
  showNavigation?: boolean;
}

export function PuzzleCompletedView({
  outcome,
  hasPrevious,
  onPrevious,
  onNext,
  nextLabel = "Next puzzle",
  nextDisabled = false,
  loadingNext = false,
  onRestart,
  showNavigation = true,
}: PuzzleCompletedViewProps) {
  const [orientation, setOrientation] = useState<"white" | "black">(
    outcome.puzzle.sideToMove === "BLACK" ? "black" : "white",
  );
  const { puzzle, solution, rating } = outcome;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-4">
        <div className="mx-auto w-full max-w-[42rem]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="default" className="text-xs">
                {puzzle.objective}
              </Badge>
              <Badge variant="outline">
                {PUZZLE_SIDE_LABELS[puzzle.sideToMove]} to move
              </Badge>
              <Badge variant="outline">
                {PUZZLE_DIFFICULTY_LABELS[puzzle.difficulty]}
              </Badge>
              <Badge variant="outline">{puzzle.rating}</Badge>
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm tabular-nums text-muted-foreground">
              <Clock className="size-4" aria-hidden="true" />
              {formatClock(outcome.timeSeconds)}
            </span>
          </div>
          <ChessBoardView
            fen={outcome.fen}
            orientation={orientation}
            interactive={false}
            lastMove={outcome.lastMove}
            boardTheme="forest"
            showAnimations={false}
          />
        </div>
        <div className="mx-auto flex w-full max-w-[42rem] items-center gap-2">
          <BoardControls
            orientation={orientation}
            onFlip={() =>
              setOrientation((value) =>
                value === "white" ? "black" : "white",
              )
            }
            className="flex-1"
          />
        </div>
        <div className="mx-auto w-full max-w-[42rem] rounded-xl border border-border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Moves played
          </p>
          <MoveHistory
            entries={outcome.history}
            emptyMessage="No moves were played before the solution was shown."
            scrollClassName="max-h-36"
          />
        </div>
      </div>

      <aside className="min-w-0 space-y-4">
        <Card
          size="sm"
          className={cn(
            "shadow-none",
            outcome.status === "solved"
              ? "border-success/30"
              : "border-destructive/30",
          )}
        >
          <CardHeader className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-sm">
              {outcome.status === "solved" ? (
                <>
                  <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
                  Puzzle solved
                </>
              ) : outcome.status === "incorrect" ? (
                <>
                  <XCircle className="size-4 text-destructive" aria-hidden="true" />
                  Incorrect move
                </>
              ) : (
                <>
                  <Eye className="size-4 text-muted-foreground" aria-hidden="true" />
                  Solution revealed
                </>
              )}
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Puzzle #{puzzle.externalId ?? puzzle.id.slice(0, 8)} · position
              rating {puzzle.rating}
            </p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {outcome.status === "incorrect" && outcome.wrongMove ? (
              <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {outcome.wrongMove.san} was not the solution.
              </p>
            ) : null}

            {rating ? (
              <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Puzzle rating
                  </span>
                  <span
                    className={cn(
                      "font-semibold tabular-nums",
                      rating.delta > 0 && "text-primary",
                      rating.delta < 0 && "text-destructive",
                    )}
                  >
                    {rating.rating}
                    {rating.delta !== 0
                      ? ` (${rating.delta > 0 ? "+" : ""}${rating.delta})`
                      : ""}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {rating.reason}
                </p>
              </div>
            ) : null}

            {solution ? (
              <div className="space-y-2">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Solution
                  </p>
                  <p className="mt-1 font-mono text-sm leading-relaxed">
                    {formatSolutionLine(solution.mainLineSan, puzzle.fen)}
                  </p>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {solution.explanation}
                </p>
                {solution.linesSan.length > 1 ? (
                  <div className="space-y-1">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Alternative accepted lines
                    </p>
                    {solution.linesSan.slice(1).map((line, index) => (
                      <p key={index} className="font-mono text-xs">
                        {formatSolutionLine(line, puzzle.fen)}
                      </p>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-1.5">
              {puzzle.themeLabels.slice(0, 6).map((label) => (
                <Badge key={label} variant="secondary" className="font-normal">
                  {label}
                </Badge>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Lightbulb className="size-3.5" aria-hidden="true" />
                {outcome.hintsUsed} {outcome.hintsUsed === 1 ? "hint" : "hints"}
              </span>
              <span>·</span>
              <span>{formatClock(outcome.timeSeconds)}</span>
            </div>

            {showNavigation ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onPrevious}
                  disabled={!hasPrevious}
                  title="Previous puzzle (←)"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Previous
                </Button>
                {onNext ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={onNext}
                    disabled={nextDisabled || loadingNext}
                    title="Next puzzle (N or →)"
                  >
                    {loadingNext ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : null}
                    {nextLabel}
                    {!loadingNext ? (
                      <ChevronRight className="size-4" aria-hidden="true" />
                    ) : null}
                  </Button>
                ) : null}
                <Button type="button" variant="ghost" size="sm" onClick={onRestart}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Restart
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <div className="space-y-2 px-1 text-xs leading-relaxed text-muted-foreground">
          <p>
            Keyboard: ← previous · → / N next puzzle · R restart
          </p>
          <p>
            Source:{" "}
            <a
              href={puzzle.sourceUrl ?? "https://database.lichess.org/#puzzles"}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              {puzzle.sourceName ?? "Lichess puzzle database"}
            </a>{" "}
            · {puzzle.sourceLicense ?? "CC0 1.0 Universal (Public Domain)"}
          </p>
        </div>
      </aside>
    </div>
  );
}
