"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, Puzzle, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { PuzzlePlay } from "@/components/puzzles/puzzle-play";
import { PuzzleCompletedView } from "@/components/puzzles/puzzle-completed-view";
import type { PuzzleOutcome } from "@/components/puzzles/use-puzzle-attempt";
import { getPuzzleCategory } from "@/modules/puzzles/categories";
import {
  PUZZLE_DIFFICULTY_LABELS,
  PUZZLE_MODE_DESCRIPTIONS,
  PUZZLE_MODE_LABELS,
  type PuzzleClientPayload,
  type PuzzleTrainingMode,
} from "@/modules/puzzles/types";
import type { Difficulty } from "@/generated/prisma/enums";
import { getNextPuzzleAction } from "@/server/actions/puzzles";

export interface PuzzleTrainerFilters {
  theme?: string | null;
  difficulty?: Difficulty | null;
  ratingMin?: number | null;
  ratingMax?: number | null;
  count?: number | null;
  puzzleId?: string | null;
}

interface PuzzleTrainerProps {
  initialPuzzle: PuzzleClientPayload | null;
  initialMessage?: string | null;
  mode: PuzzleTrainingMode;
  filters: PuzzleTrainerFilters;
  focusLabels?: string[];
}

export function PuzzleTrainer({
  initialPuzzle,
  initialMessage = null,
  mode,
  filters,
  focusLabels = [],
}: PuzzleTrainerProps) {
  const roundRef = useRef(0);
  const [active, setActive] = useState<{
    puzzle: PuzzleClientPayload;
    round: number;
  } | null>(initialPuzzle ? { puzzle: initialPuzzle, round: 0 } : null);
  const [entries, setEntries] = useState<PuzzleOutcome[]>([]);
  const entriesRef = useRef<PuzzleOutcome[]>([]);
  const [viewIndex, setViewIndex] = useState<number | null>(null);
  const [loadingNext, setLoadingNext] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(
    initialPuzzle ? null : initialMessage,
  );
  const [sessionFinished, setSessionFinished] = useState(false);
  const [ignoreLimit, setIgnoreLimit] = useState(false);
  const sessionLimit = filters.count && filters.count > 0 ? filters.count : null;

  const handleFinished = useCallback((outcome: PuzzleOutcome) => {
    const nextEntries = [...entriesRef.current, outcome];
    entriesRef.current = nextEntries;
    setEntries(nextEntries);
    setViewIndex(nextEntries.length - 1);
    setActive(null);
    setNotice(null);
    setErrorMessage(null);
    if (sessionLimit && nextEntries.length >= sessionLimit) {
      setSessionFinished(true);
    }
  }, [sessionLimit]);

  const loadNext = useCallback(async (options?: { force?: boolean }) => {
    if (loadingNext) return;
    const ignore = ignoreLimit || Boolean(options?.force);
    if (sessionLimit && !ignore && entriesRef.current.length >= sessionLimit) {
      setSessionFinished(true);
      return;
    }
    setLoadingNext(true);
    setErrorMessage(null);
    setNotice(null);
    const excludeIds = [
      ...new Set(entriesRef.current.map((entry) => entry.puzzle.id)),
    ];
    const result = await getNextPuzzleAction({
      mode,
      theme: filters.theme ?? undefined,
      difficulty: filters.difficulty ?? undefined,
      ratingMin: filters.ratingMin ?? undefined,
      ratingMax: filters.ratingMax ?? undefined,
      puzzleId: null,
      excludeIds,
    });
    setLoadingNext(false);
    if (!result.ok || !result.data) {
      setErrorMessage(
        result.ok ? "Could not load the next puzzle." : result.error,
      );
      return;
    }
    if (!result.data.puzzle) {
      setNotice(
        result.data.message ??
          "No matching puzzles remain in the current dataset for this mode.",
      );
      return;
    }
    roundRef.current += 1;
    setViewIndex(null);
    setSessionFinished(false);
    setActive({ puzzle: result.data.puzzle, round: roundRef.current });
  }, [filters, ignoreLimit, loadingNext, mode, sessionLimit]);

  const handleNext = useCallback(() => {
    if (viewIndex !== null && viewIndex < entriesRef.current.length - 1) {
      setViewIndex(viewIndex + 1);
      return;
    }
    void loadNext();
  }, [loadNext, viewIndex]);

  const handlePrevious = useCallback(() => {
    if (viewIndex !== null && viewIndex > 0) {
      setViewIndex(viewIndex - 1);
    }
  }, [viewIndex]);

  const handleRestart = useCallback(() => {
    if (active) {
      roundRef.current += 1;
      setActive({ puzzle: active.puzzle, round: roundRef.current });
      setSessionFinished(false);
      return;
    }
    if (viewIndex !== null) {
      const entry = entriesRef.current[viewIndex];
      if (!entry) return;
      roundRef.current += 1;
      setViewIndex(null);
      setErrorMessage(null);
      setNotice(null);
      setSessionFinished(false);
      setActive({ puzzle: entry.puzzle, round: roundRef.current });
    }
  }, [active, viewIndex]);

  useEffect(() => {
    if (viewIndex === null) return;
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
      if (event.key === "ArrowLeft" && viewIndex > 0) {
        event.preventDefault();
        handlePrevious();
      } else if (
        (event.key === "ArrowRight" || key === "n") &&
        !loadingNext &&
        !sessionFinished
      ) {
        event.preventDefault();
        handleNext();
      } else if (key === "r") {
        event.preventDefault();
        handleRestart();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleNext,
    handlePrevious,
    handleRestart,
    loadingNext,
    sessionFinished,
    viewIndex,
  ]);

  const themeLabel = filters.theme
    ? (getPuzzleCategory(filters.theme)?.label ?? filters.theme)
    : null;
  const currentEntry = viewIndex !== null ? entries[viewIndex] : null;
  const customProgress =
    sessionLimit !== null
      ? `${Math.min(entries.length + (active ? 1 : 0), sessionLimit)} of ${sessionLimit}`
      : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">{PUZZLE_MODE_LABELS[mode]}</Badge>
          {themeLabel ? <Badge variant="outline">{themeLabel}</Badge> : null}
          {filters.difficulty ? (
            <Badge variant="outline">
              {PUZZLE_DIFFICULTY_LABELS[filters.difficulty]}
            </Badge>
          ) : null}
          {filters.ratingMin !== null && filters.ratingMin !== undefined ? (
            <Badge variant="outline">
              {filters.ratingMin}
              {filters.ratingMax !== null && filters.ratingMax !== undefined
                ? `–${filters.ratingMax}`
                : "+"}
            </Badge>
          ) : null}
          {customProgress ? (
            <Badge variant="secondary">Puzzle {customProgress}</Badge>
          ) : null}
          {focusLabels.length > 0 ? (
            <Badge variant="outline">
              Focus: {focusLabels.join(", ")}
            </Badge>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">
          {PUZZLE_MODE_DESCRIPTIONS[mode]}
        </p>
      </div>

      {sessionFinished ? (
        <Card className="border-primary/25 bg-primary/5 shadow-none">
          <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium">Custom session complete</p>
              <p className="text-sm text-muted-foreground">
                You attempted {entries.length} of {sessionLimit} puzzles. Continue
                with more puzzles from the same filters or start another session.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setIgnoreLimit(true);
                  setSessionFinished(false);
                  void loadNext({ force: true });
                }}
              >
                Continue with more
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/puzzles">Back to dashboard</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <span>{errorMessage}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadNext()}
            disabled={loadingNext}
          >
            {loadingNext ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw className="size-4" aria-hidden="true" />
            )}
            Retry
          </Button>
        </div>
      ) : null}

      {notice ? (
        <Card className="shadow-none">
          <CardContent className="space-y-3 py-5">
            <p className="text-sm font-medium">No puzzle to load</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {notice}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href="/puzzles/train?mode=casual">Try casual puzzles</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/puzzles/themes">Browse themes</Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link href="/puzzles">Back to dashboard</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {active ? (
        <PuzzlePlay
          key={`${active.puzzle.id}:${active.round}`}
          puzzle={active.puzzle}
          mode={mode}
          onFinished={handleFinished}
          onRestart={handleRestart}
          allowHint
          allowGiveUp
          showNavigation={false}
        />
      ) : currentEntry ? (
        <PuzzleCompletedView
          key={`${currentEntry.puzzle.id}:${viewIndex}`}
          outcome={currentEntry}
          hasPrevious={viewIndex !== null && viewIndex > 0}
          onPrevious={handlePrevious}
          onNext={handleNext}
          nextDisabled={Boolean(sessionFinished)}
          loadingNext={loadingNext}
          onRestart={handleRestart}
        />
      ) : !notice && !errorMessage ? (
        <Card className="shadow-none">
          <CardContent className="py-6">
            <EmptyState
              icon={Puzzle}
              title="No puzzle loaded"
              description="Choose a different training mode or start a new session."
              action={
                <Button asChild size="sm">
                  <Link href="/puzzles/train?mode=rated">Start rated puzzles</Link>
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
