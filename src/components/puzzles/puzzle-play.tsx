"use client";

import { useAiContextPublisher } from "@/modules/ai-assistant/ui-context";

import { useCallback, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  ArrowLeft,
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
import { MoveHistory } from "@/components/chess/move-history";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
import {
  usePuzzleAttempt,
  type PuzzleNarrationEvent,
  type PuzzleOutcome,
} from "@/components/puzzles/use-puzzle-attempt";
import { VoiceCoachControl } from "@/components/voice/voice-coach-control";
import { useVoiceNarration } from "@/components/voice/use-voice-narration";
import {
  buildPuzzleFeedbackNarration,
  buildPuzzleIntroNarration,
} from "@/modules/voice-coach/narration";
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
  /** Allow retrying after a wrong move (disabled for timed rush modes). */
  retryOnIncorrect?: boolean;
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
  retryOnIncorrect = true,
}: PuzzlePlayProps) {
  useAiContextPublisher(`puzzle:${puzzle.id}`, {
    puzzle: {
      objective: puzzle.objective.slice(0, 240),
      ...(puzzle.categoryLabels[0] ?? puzzle.themeLabels[0]
        ? { theme: (puzzle.categoryLabels[0] ?? puzzle.themeLabels[0]).slice(0, 80) }
        : {}),
    },
  });

  const orientationState = useBoardOrientation(
    puzzle.sideToMove === "BLACK" ? "black" : "white",
  );
  const timedMode = mode === "rush" || mode === "survival";
  const conciseVoice = timedMode || compactResult;
  const puzzleIntro = useMemo(
    () =>
      buildPuzzleIntroNarration({
        objective: puzzle.objective,
        sideToMove: puzzle.sideToMove,
        setupMove: puzzle.setupMove,
        timed: timedMode,
      }),
    [puzzle.objective, puzzle.sideToMove, puzzle.setupMove, timedMode],
  );
  // Puzzles unmount PuzzlePlay as soon as the outcome is recorded; keep the
  // spoken feedback playing on the completed view, and let the parent puzzle
  // screens stop narration when they unmount.
  const voice = useVoiceNarration(puzzleIntro.text, {
    key: `puzzle:${puzzle.id}:${puzzleIntro.text}`,
    context: puzzleIntro.context,
    keepOnUnmount: true,
  });
  const speak = voice.speak;
  const handleNarrationEvent = useCallback(
    (event: PuzzleNarrationEvent) => {
      let cue: ReturnType<typeof buildPuzzleFeedbackNarration>;
      switch (event.type) {
        case "correct-step":
          cue = buildPuzzleFeedbackNarration({
            event: "correct-step",
            concise: conciseVoice,
          });
          break;
        case "solved":
          cue = buildPuzzleFeedbackNarration({
            event: "solved",
            explanation: event.explanation,
            solutionSan: event.solutionSan ?? undefined,
            concise: conciseVoice,
          });
          break;
        case "incorrect-retry":
          cue = buildPuzzleFeedbackNarration({
            event: "incorrect-retry",
            concise: conciseVoice,
          });
          break;
        case "incorrect-final":
          cue = buildPuzzleFeedbackNarration({
            event: "incorrect-final",
            explanation: event.explanation,
            solutionSan: event.solutionSan ?? undefined,
            concise: conciseVoice,
          });
          break;
        case "revealed":
          cue = buildPuzzleFeedbackNarration({
            event: "revealed",
            explanation: event.explanation,
            solutionSan: event.solutionSan ?? undefined,
            concise: conciseVoice,
          });
          break;
        case "hint":
          cue = buildPuzzleFeedbackNarration({
            event: "hint",
            hintSan: event.san,
          });
          break;
      }
      speak(cue.text, { context: cue.context });
    },
    [conciseVoice, speak],
  );

  const {
    fen,
    lastMove,
    history,
    status,
    feedback,
    hint,
    hintsUsed,
    wrongAttempts,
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
    onNarrationEvent: handleNarrationEvent,
    allowRetry: retryOnIncorrect,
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
        handleRestart();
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
    handleRestart,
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
  const sourceLicense =
    puzzle.sourceLicense ?? "CC0 1.0 Universal (Public Domain)";

  const annotations = useMemo(
    () =>
      hint
        ? {
            arrows: [
              {
                from: hint.from as never,
                to: hint.to as never,
                color: "#1f7a4d",
              },
            ],
            highlights: [
              { square: hint.from as never, color: "#facc15", opacity: 0.32 },
              { square: hint.to as never, color: "#22c55e", opacity: 0.32 },
            ],
          }
        : null,
    [hint],
  );

  const instruction = (
    <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Badge variant="default" className="shrink-0 text-[0.65rem]">
            <Target className="mr-1 size-3" aria-hidden="true" />
            {puzzle.objective}
          </Badge>
          <Badge variant="outline" className="shrink-0 text-[0.65rem]">
            {PUZZLE_SIDE_LABELS[puzzle.sideToMove]} to move
          </Badge>
          <Badge variant="outline" className="hidden shrink-0 text-[0.65rem] sm:inline-flex">
            {PUZZLE_DIFFICULTY_LABELS[puzzle.difficulty]}
          </Badge>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-xs tabular-nums text-muted-foreground">
          {wrongAttempts > 0 ? (
            <span className="text-destructive">{wrongAttempts} wrong</span>
          ) : null}
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" aria-hidden="true" />
            <span aria-label="Puzzle timer">{formatClock(elapsedSeconds)}</span>
          </span>
        </div>
      </div>
      <p
        role={
          feedback?.kind === "error" ? "alert" : feedback ? "status" : undefined
        }
        className={cn(
          "line-clamp-2 text-xs leading-relaxed",
          feedback?.kind === "error"
            ? "text-destructive"
            : feedback?.kind === "success"
              ? "text-success"
              : "text-foreground/90",
        )}
      >
        {feedback
          ? feedback.text
          : `Find the best move for ${PUZZLE_SIDE_LABELS[puzzle.sideToMove]}.${
              puzzle.setupMove ? ` Opponent played ${puzzle.setupMove.san} first.` : ""
            }`}
      </p>
      {busy ? (
        <p className="flex items-center gap-1.5 text-[0.68rem] text-muted-foreground">
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          {status === "checking"
            ? "Checking your move…"
            : "Opponent is replying…"}
        </p>
      ) : null}
    </div>
  );

  const movesPanel = (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Moves played
      </p>
      <MoveHistory
        entries={history}
        currentPly={history.length > 0 ? history.length : null}
        emptyMessage={`Find the best move for ${PUZZLE_SIDE_LABELS[puzzle.sideToMove]}.`}
        scrollClassName="max-h-[42vh]"
      />
    </div>
  );

  const infoPanel = (
    <div className="space-y-3 text-sm">
      <div className="space-y-1">
        <p className="font-medium">{puzzle.objective}</p>
        <p className="text-xs text-muted-foreground">
          Puzzle #{puzzle.externalId ?? puzzle.id.slice(0, 8)} · Rating{" "}
          <span className="font-medium text-foreground tabular-nums">
            {puzzle.rating}
          </span>{" "}
          · {PUZZLE_DIFFICULTY_LABELS[puzzle.difficulty]}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge variant="outline">
          {PUZZLE_SIDE_LABELS[puzzle.sideToMove]} to move
        </Badge>
        {puzzle.themeLabels.slice(0, 5).map((label) => (
          <Badge key={label} variant="secondary" className="font-normal">
            {label}
          </Badge>
        ))}
        {puzzle.themeLabels.length > 5 ? (
          <Badge variant="outline">+{puzzle.themeLabels.length - 5}</Badge>
        ) : null}
      </div>
      {puzzle.setupMove ? (
        <p className="rounded-lg border border-border bg-muted/20 px-2.5 py-2 text-xs text-muted-foreground">
          Opponent setup move:{" "}
          <span className="font-mono font-medium text-foreground">
            {puzzle.setupMove.san}
          </span>{" "}
          ({puzzle.setupMove.from} → {puzzle.setupMove.to}) — applied
          automatically before your move.
        </p>
      ) : null}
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
        {wrongAttempts > 0 ? (
          <>
            <span>·</span>
            <span className="text-destructive">
              {wrongAttempts} incorrect {wrongAttempts === 1 ? "try" : "tries"}
            </span>
          </>
        ) : null}
      </div>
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
          Next move:{" "}
          <span className="font-mono font-medium">{hint.san}</span> ({hint.from}{" "}
          → {hint.to})
        </p>
      ) : null}
      {!terminal && retryOnIncorrect ? (
        <p className="flex items-center gap-1.5 text-[0.68rem] text-muted-foreground">
          <Info className="size-3.5" aria-hidden="true" />
          Wrong moves snap back and can be retried without ending the puzzle.
        </p>
      ) : null}
    </div>
  );

  const resultPanel = outcome ? (
    <div
      className={cn(
        "space-y-3 rounded-lg border p-3 text-sm",
        outcome.status === "solved"
          ? "border-success/30 bg-success-soft/30"
          : "border-destructive/30 bg-destructive/5",
      )}
    >
      <p className="flex items-center gap-2 font-medium">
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
      </p>
      {outcome.rating ? (
        <div className="rounded-lg border border-border bg-card px-3 py-2">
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
          Your move:{" "}
          <span className="font-mono">{outcome.wrongMove.san}</span>
        </p>
      ) : null}
      {solution && !compactResult ? (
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
              onClick={handleRestart}
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Restart
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  ) : null;

  const sourcePanel = (
    <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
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
  );

  const sidePanel = (
    <div className="space-y-4">
      {infoPanel}
      {resultPanel ? <div className="border-t border-border pt-3">{resultPanel}</div> : null}
      {movesPanel}
      {sourcePanel}
    </div>
  );

  return (
    <UniversalChessWorkspace
      fen={fen}
      orientation={orientationState.orientation}
      onFlip={orientationState.flip}
      isManualOrientation={orientationState.isManual}
      onReturnToAutoOrientation={orientationState.resetToAuto}
      onMove={handleMove}
      interactive={status === "ready"}
      lastMove={lastMove}
      annotations={annotations}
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
            {puzzle.objective} · #{puzzle.externalId ?? puzzle.id.slice(0, 8)}
          </p>
          {headerSlot}
        </div>
      }
      topBarActions={
        <VoiceCoachControl
          narrationText={puzzleIntro.text}
          context={puzzleIntro.context}
        />
      }
      controls={{
        onReset: onRestart ? handleRestart : undefined,
        resetLabel: "Restart puzzle",
      }}
      sidePanel={sidePanel}
      sidePanelTitle="Puzzle workspace"
      panels={[
        {
          id: "puzzle",
          label: "Puzzle info & hints",
          description: "Objective, themes, timer, hints, and actions",
          content: infoPanel,
        },
        {
          id: "moves",
          label: "Moves played",
          description: "Setup move, your moves, and forced replies",
          content: movesPanel,
        },
        ...(resultPanel
          ? [
              {
                id: "result",
                label: "Result & solution",
                description: "Rating change, solution, and next actions",
                content: resultPanel,
              },
            ]
          : []),
        {
          id: "source",
          label: "Source & shortcuts",
          description: "Keyboard shortcuts and dataset attribution",
          content: sourcePanel,
        },
      ]}
      menuTitle="Puzzle menu"
    />
  );
}
