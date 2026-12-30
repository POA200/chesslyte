"use client";

import Link from "next/link";
import {
  ArrowLeft,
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
import { MoveHistory } from "@/components/chess/move-history";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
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
    segments.push(
      black ? `${moveNumber}. ${white} ${black}` : `${moveNumber}. ${white}`,
    );
    moveNumber += 1;
  }
  return segments.join(" ");
}

export interface PuzzleCompletedViewProps {
  outcome: PuzzleOutcome;
  headerSlot?: React.ReactNode;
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
  headerSlot,
  hasPrevious,
  onPrevious,
  onNext,
  nextLabel = "Next puzzle",
  nextDisabled = false,
  loadingNext = false,
  onRestart,
  showNavigation = true,
}: PuzzleCompletedViewProps) {
  const orientationState = useBoardOrientation(
    outcome.puzzle.sideToMove === "BLACK" ? "black" : "white",
  );
  const { puzzle, solution, rating } = outcome;

  const instruction = (
    <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {outcome.status === "solved" ? (
            <Badge
              variant="outline"
              className="shrink-0 gap-1 border-success/30 bg-success-soft text-success"
            >
              <CheckCircle2 className="size-3" aria-hidden="true" />
              Puzzle solved
            </Badge>
          ) : outcome.status === "incorrect" ? (
            <Badge
              variant="outline"
              className="shrink-0 gap-1 border-destructive/30 bg-destructive/10 text-destructive"
            >
              <XCircle className="size-3" aria-hidden="true" />
              Incorrect move
            </Badge>
          ) : (
            <Badge variant="outline" className="shrink-0 gap-1">
              <Eye className="size-3" aria-hidden="true" />
              Solution revealed
            </Badge>
          )}
          <p className="truncate text-sm font-semibold">{puzzle.objective}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
          <Clock className="size-3.5" aria-hidden="true" />
          {formatClock(outcome.timeSeconds)}
        </span>
      </div>
      <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
        {outcome.wrongMove
          ? `${outcome.wrongMove.san} was not the solution.`
          : outcome.status === "solved"
            ? "Well done — review the solution and continue to the next puzzle."
            : "The solution has been revealed. This attempt is recorded as not solved."}
      </p>
      <p className="text-[0.68rem] text-muted-foreground">
        {PUZZLE_SIDE_LABELS[puzzle.sideToMove]} to move ·{" "}
        {PUZZLE_DIFFICULTY_LABELS[puzzle.difficulty]} · Rating {puzzle.rating}
      </p>
    </div>
  );

  const resultPanel = (
    <div className="space-y-3 text-sm">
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
            <p className="mt-1 font-mono text-xs leading-relaxed">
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
        {outcome.wrongAttempts ? (
          <>
            <span>·</span>
            <span>{outcome.wrongAttempts} wrong tries</span>
          </>
        ) : null}
      </div>

      {showNavigation ? (
        <div className="flex flex-wrap gap-2 border-t border-border pt-3">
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
              title="Next puzzle (N)"
            >
              {loadingNext ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              {nextLabel}
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onRestart}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Restart
          </Button>
        </div>
      ) : null}
    </div>
  );

  const movesPanel = (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Moves played
      </p>
      <MoveHistory
        entries={outcome.history}
        emptyMessage="No moves were played before the solution was shown."
        scrollClassName="max-h-[42vh]"
      />
    </div>
  );

  const sidePanel = (
    <div className="space-y-4">
      {resultPanel}
      {movesPanel}
    </div>
  );

  return (
    <UniversalChessWorkspace
      fen={outcome.fen}
      orientation={orientationState.orientation}
      onFlip={orientationState.flip}
      isManualOrientation={orientationState.isManual}
      onReturnToAutoOrientation={orientationState.resetToAuto}
      interactive={false}
      lastMove={outcome.lastMove}
      evaluation={{
        score: null,
        engineUnavailable: true,
        unavailableLabel: "Hidden",
      }}
      instruction={instruction}
      topBar={
        <div className="flex min-w-0 items-center gap-2">
          <Button
            asChild
            variant="ghost"
            size="icon-sm"
            className="shrink-0 rounded-xl"
            title="Back to puzzle dashboard"
          >
            <Link href="/puzzles" aria-label="Back to puzzle dashboard">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
          </Button>
          <p className="truncate text-sm font-semibold">
            Puzzle review · #{puzzle.externalId ?? puzzle.id.slice(0, 8)}
          </p>
          {headerSlot}
        </div>
      }
      controls={{
        onReset: onRestart,
        resetLabel: "Restart puzzle",
      }}
      sidePanel={sidePanel}
      sidePanelTitle="Puzzle review"
      panels={[
        {
          id: "result",
          label: "Result & solution",
          description: "Rating change, solution, and navigation",
          content: resultPanel,
        },
        {
          id: "moves",
          label: "Moves played",
          description: "Every move played in this attempt",
          content: movesPanel,
        },
      ]}
      menuTitle="Puzzle review"
    />
  );
}
