"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Info,
  Keyboard,
  Lightbulb,
  Loader2,
  RotateCcw,
  Target,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BoardControls } from "@/components/chess/board-controls";
import { ChessBoardView } from "@/components/chess/chess-board-view";
import { MoveHistory } from "@/components/chess/move-history";
import {
  usePuzzleAttempt,
  type PuzzleOutcome,
} from "@/components/puzzles/use-puzzle-attempt";
import {
  PUZZLE_DIFFICULTY_LABELS,
  PUZZLE_SIDE_LABELS,
  type PuzzleAttemptMode,
  type PuzzleClientPayload,
} from "@/modules/puzzles/types";
import { cn } from "@/lib/utils";

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function formatSolutionLine(
  sans: readonly string[],
  fen: string,
): string {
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
      black
        ? `${moveNumber}. ${white} ${black}`
        : `${moveNumber}. ${white}`,
    );
    moveNumber += 1;
  }
  return segments.join(" ");
}

export interface PuzzlePlayProps {
  puzzle: PuzzleClientPayload;
  mode: PuzzleAttemptMode;
  sessionId?: string | null;
  onFinished: (outcome: PuzzleOutcome) => void;
  onCorrectStep?: () => void;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  onPrevious?: () => void;
  previousDisabled?: boolean;
  onRestart?: () => void;
  allowHint?: boolean;
  allowGiveUp?: boolean;
  showNavigation?: boolean;
  compactResult?: boolean;
  headerSlot?: React.ReactNode;
}

export function PuzzlePlay({
  puzzle,
  mode,
  sessionId = null,
  onFinished,
  onCorrectStep,
  onNext,
  nextLabel = "Next puzzle",
  nextDisabled = false,
  onPrevious,
  previousDisabled = false,
  onRestart,
  allowHint = true,
  allowGiveUp = true,
  showNavigation = true,
  compactResult = false,
  headerSlot,
}: PuzzlePlayProps) {
  const [orientation, setOrientation] = useState<"white" | "black">(
    puzzle.sideToMove === "BLACK" ? "black" : "white",
  );
  const {
    fen,
    lastMove,
    history,
    status,
    feedback,
    hint,
    hintsUsed,
    solution,
    outcome,
    elapsedSeconds,
    handleMove,
    requestHint,
    giveUp,
  } = usePuzzleAttempt({
    puzzle,
    mode,
    sessionId,
    onFinished,
    onCorrectStep,
  });

  const terminal =
    status === "solved" || status === "incorrect" || status === "revealed";
  const busy = status === "checking" || status === "auto";

  const handleRestart = useCallback(() => {
    onRestart?.();
  }, [onRestart]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "h" && allowHint && status === "ready" && !hint) {
        event.preventDefault();
        void requestHint();
        return;
      }
      if (key === "r" && onRestart) {
        event.preventDefault();
        onRestart();
        return;
      }
      if (terminal && showNavigation) {
        if (key === "n" && onNext && !nextDisabled) {
          event.preventDefault();
          onNext();
          return;
        }
        if (event.key === "ArrowLeft" && onPrevious && !previousDisabled) {
          event.preventDefault();
          onPrevious();
          return;
        }
        if (event.key === "ArrowRight" && onNext && !nextDisabled) {
          event.preventDefault();
          onNext();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    allowHint,
    hint,
    nextDisabled,
    onNext,
    onPrevious,
    onRestart,
    previousDisabled,
    requestHint,
    showNavigation,
    status,
    terminal,
  ]);

  const sourceLabel = puzzle.sourceName ?? "Lichess puzzle database";
  const sourceUrl = puzzle.sourceUrl ?? "https://database.lichess.org/#puzzles";
  const sourceLicense = puzzle.sourceLicense ?? "CC0 1.0 Universal (Public Domain)";

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-4">
        {headerSlot}
        <div className="mx-auto w-full max-w-[42rem]">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="default" className="text-xs">
                <Target className="size-3" aria-hidden="true" />
                {puzzle.objective}
              </Badge>
              <Badge variant="outline">
                {PUZZLE_SIDE_LABELS[puzzle.sideToMove]} to move
              </Badge>
              <Badge variant="outline">
                {PUZZLE_DIFFICULTY_LABELS[puzzle.difficulty]}
              </Badge>
            </div>
            <div className="flex items-center gap-2 text-sm tabular-nums text-muted-foreground">
              <Clock className="size-4" aria-hidden="true" />
              <span aria-label="Puzzle timer">{formatClock(elapsedSeconds)}</span>
            </div>
          </div>
          <ChessBoardView
            fen={fen}
            orientation={orientation}
            interactive={status === "ready"}
            onMove={handleMove}
            lastMove={lastMove}
            arrows={
              hint
                ? [
                    {
                      startSquare: hint.from,
                      endSquare: hint.to,
                      color: "#1f7a4d",
                    },
                  ]
                : undefined
            }
            boardTheme="forest"
            showAnimations
          />
        </div>
        <div className="mx-auto flex w-full max-w-[42rem] flex-wrap items-center gap-2">
          <BoardControls
            orientation={orientation}
            onFlip={() =>
              setOrientation((value) =>
                value === "white" ? "black" : "white",
              )
            }
            onReset={onRestart}
            className="flex-1"
          />
        </div>
        <div className="mx-auto w-full max-w-[42rem] rounded-xl border border-border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Moves played
          </p>
          <MoveHistory
            entries={history}
            emptyMessage={`Find the best move for ${PUZZLE_SIDE_LABELS[puzzle.sideToMove]}.`}
            scrollClassName="max-h-36"
          />
        </div>
      </div>

      <aside className="min-w-0 space-y-4">
        <Card size="sm" className="shadow-none">
          <CardHeader className="space-y-1">
            <CardTitle className="text-sm">
              {puzzle.objective}
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Puzzle #{puzzle.externalId ?? puzzle.id.slice(0, 8)} · Rating{" "}
              <span className="font-medium text-foreground tabular-nums">
                {puzzle.rating}
              </span>{" "}
              · {PUZZLE_DIFFICULTY_LABELS[puzzle.difficulty]}
            </p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-1.5">
              {puzzle.sideToMove === "WHITE" ? (
                <Badge variant="outline">White to move</Badge>
              ) : (
                <Badge variant="outline">Black to move</Badge>
              )}
              {puzzle.themeLabels.slice(0, 5).map((label) => (
                <Badge key={label} variant="secondary" className="font-normal">
                  {label}
                </Badge>
              ))}
              {puzzle.themeLabels.length > 5 ? (
                <Badge variant="outline">+{puzzle.themeLabels.length - 5}</Badge>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" aria-hidden="true" />
                {formatClock(elapsedSeconds)}
              </span>
              <span>·</span>
              <span>
                {hintsUsed} {hintsUsed === 1 ? "hint" : "hints"}
              </span>
              <span>·</span>
              <span>{history.length} plies played</span>
            </div>

            {feedback ? (
              <div
                role={feedback.kind === "error" ? "alert" : "status"}
                className={cn(
                  "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm",
                  feedback.kind === "error" &&
                    "border-destructive/30 bg-destructive/10 text-destructive",
                  feedback.kind === "success" &&
                    "border-success/30 bg-success-soft text-foreground",
                  feedback.kind === "info" &&
                    "border-border bg-muted/50 text-foreground",
                )}
              >
                {feedback.kind === "error" ? (
                  <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                ) : feedback.kind === "success" ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                ) : (
                  <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                )}
                <span>{feedback.text}</span>
              </div>
            ) : null}

            {busy ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                {status === "checking"
                  ? "Checking your move…"
                  : "Opponent is replying…"}
              </p>
            ) : null}

            {!terminal ? (
              <div className="flex flex-wrap gap-2">
                {allowHint ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void requestHint()}
                    disabled={status !== "ready" || Boolean(hint)}
                    title="Show a hint for the next move (H)"
                  >
                    <Lightbulb className="size-4" aria-hidden="true" />
                    {hint ? "Hint shown" : "Hint"}
                  </Button>
                ) : null}
                {allowGiveUp ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void giveUp()}
                    disabled={status !== "ready"}
                    title="End the attempt and show the solution"
                  >
                    <Eye className="size-4" aria-hidden="true" />
                    Give up
                  </Button>
                ) : null}
                {onRestart ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleRestart}
                    title="Restart this puzzle (R)"
                  >
                    <RotateCcw className="size-4" aria-hidden="true" />
                    Restart
                  </Button>
                ) : null}
              </div>
            ) : null}

            {hint && !terminal ? (
              <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
                Next move: <span className="font-mono font-medium">{hint.san}</span>{" "}
                ({hint.from} → {hint.to})
              </p>
            ) : null}
          </CardContent>
        </Card>

        {terminal && outcome ? (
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
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {outcome.rating ? (
                <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Puzzle rating
                    </span>
                    <span
                      className={cn(
                        "font-semibold tabular-nums",
                        outcome.rating.delta > 0 && "text-primary",
                        outcome.rating.delta < 0 && "text-destructive",
                      )}
                    >
                      {outcome.rating.rating}
                      {outcome.rating.delta !== 0
                        ? ` (${outcome.rating.delta > 0 ? "+" : ""}${outcome.rating.delta})`
                        : ""}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {outcome.rating.reason}
                  </p>
                </div>
              ) : null}

              {outcome.wrongMove ? (
                <p className="text-xs text-destructive">
                  Your move: <span className="font-mono">{outcome.wrongMove.san}</span>
                </p>
              ) : null}

              {solution && !compactResult ? (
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

              {showNavigation ? (
                <div className="flex flex-wrap gap-2">
                  {onPrevious ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={onPrevious}
                      disabled={previousDisabled}
                      title="Previous puzzle (←)"
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                      Previous
                    </Button>
                  ) : null}
                  {onNext ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={onNext}
                      disabled={nextDisabled}
                      title="Next puzzle (N)"
                    >
                      {nextLabel}
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </Button>
                  ) : null}
                  {onRestart ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={onRestart}
                    >
                      <RotateCcw className="size-4" aria-hidden="true" />
                      Restart
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>
        ) : null}

        {!compactResult ? (
          <div className="space-y-2 px-1 text-xs leading-relaxed text-muted-foreground">
            <p className="flex items-center gap-1.5">
              <Keyboard className="size-3.5" aria-hidden="true" />
              Keyboard: H hint · R restart · N next
            </p>
            <p>
              Source:{" "}
              <a
                href={sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-foreground"
              >
                {sourceLabel}
              </a>{" "}
              · {sourceLicense}
            </p>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
