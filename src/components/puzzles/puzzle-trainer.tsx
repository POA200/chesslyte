"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  Loader2,
  Puzzle,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/shared/empty-state";
import { PuzzlePlay } from "@/components/puzzles/puzzle-play";
import { PuzzleCompletedView } from "@/components/puzzles/puzzle-completed-view";
import type { PuzzleOutcome } from "@/components/puzzles/use-puzzle-attempt";
import { VoiceCoachControl } from "@/components/voice/voice-coach-control";
import { useVoiceCoach } from "@/components/voice/voice-coach-provider";
import { getPuzzleCategory } from "@/modules/puzzles/categories";
import {
  PUZZLE_DIFFICULTY_LABELS,
  PUZZLE_MODE_DESCRIPTIONS,
  PUZZLE_MODE_LABELS,
  type PuzzleClientPayload,
  type PuzzleTrainingMode,
} from "@/modules/puzzles/types";
import type { Difficulty } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";
import { getNextPuzzleAction } from "@/server/actions/puzzles";

export interface PuzzleTrainerFilters {
  theme?: string | null;
  difficulty?: Difficulty | null;
  ratingMin?: number | null;
  ratingMax?: number | null;
  count?: number | null;
  puzzleId?: string | null;
}

export interface PuzzleModeLink {
  mode: PuzzleTrainingMode;
  label: string;
  href: string;
}

interface PuzzleTrainerProps {
  initialPuzzle: PuzzleClientPayload | null;
  initialMessage?: string | null;
  mode: PuzzleTrainingMode;
  filters: PuzzleTrainerFilters;
  focusLabels?: string[];
  modeLinks?: PuzzleModeLink[];
}

function FullBleedStatus({ children }: { children: React.ReactNode }) {
  return (
    <div
      data-full-bleed="true"
      className="flex h-[calc(100dvh-4rem)] items-center justify-center overflow-y-auto bg-background p-4"
    >
      <Card className="w-full max-w-lg shadow-none">{children}</Card>
    </div>
  );
}

export function PuzzleTrainer({
  initialPuzzle,
  initialMessage = null,
  mode,
  filters,
  focusLabels = [],
  modeLinks = [],
}: PuzzleTrainerProps) {
  const roundRef = useRef(0);
  const voice = useVoiceCoach();
  const stopVoice = voice.stop;
  useEffect(() => () => stopVoice(), [stopVoice]);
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

  const handleFinished = useCallback(
    (outcome: PuzzleOutcome) => {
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
    },
    [sessionLimit],
  );

  const loadNext = useCallback(
    async (options?: { force?: boolean }) => {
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
    },
    [filters, ignoreLimit, loadingNext, mode, sessionLimit],
  );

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
      ? `${Math.min(entries.length + (active ? 1 : 0), sessionLimit)}/${sessionLimit}`
      : null;

  const modeMenu =
    modeLinks.length > 1 ? (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="shrink-0 gap-1 rounded-lg"
            title="Switch training mode"
          >
            {PUZZLE_MODE_LABELS[mode]}
            <ChevronDown className="size-3" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>Training mode</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {modeLinks.map((link) => (
            <DropdownMenuItem key={link.mode} asChild>
              <Link
                href={link.href}
                className={cn(
                  "flex items-center justify-between gap-2",
                  link.mode === mode && "font-medium text-primary",
                )}
              >
                {link.label}
              </Link>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    ) : null;

  const compactStatus = (
    <div className="flex min-w-0 items-center gap-1.5">
      <Badge
        variant="outline"
        className="hidden shrink-0 text-[0.65rem] sm:inline-flex"
        title={PUZZLE_MODE_DESCRIPTIONS[mode]}
      >
        {PUZZLE_MODE_LABELS[mode]}
      </Badge>
      {themeLabel ? (
        <Badge
          variant="outline"
          className="hidden max-w-32 truncate text-[0.65rem] md:inline-flex"
        >
          {themeLabel}
        </Badge>
      ) : null}
      {filters.difficulty ? (
        <Badge
          variant="outline"
          className="hidden text-[0.65rem] lg:inline-flex"
        >
          {PUZZLE_DIFFICULTY_LABELS[filters.difficulty]}
        </Badge>
      ) : null}
      {filters.ratingMin !== null && filters.ratingMin !== undefined ? (
        <Badge
          variant="outline"
          className="hidden text-[0.65rem] xl:inline-flex"
        >
          {filters.ratingMin}
          {filters.ratingMax !== null && filters.ratingMax !== undefined
            ? `–${filters.ratingMax}`
            : "+"}
        </Badge>
      ) : null}
      {customProgress ? (
        <Badge
          variant="secondary"
          className="shrink-0 text-[0.65rem] tabular-nums"
        >
          {customProgress}
        </Badge>
      ) : null}
      {focusLabels.length > 0 ? (
        <Badge
          variant="outline"
          className="hidden max-w-40 truncate text-[0.65rem] lg:inline-flex"
          title={`Focus: ${focusLabels.join(", ")}`}
        >
          Focus: {focusLabels.join(", ")}
        </Badge>
      ) : null}
      {modeMenu}
    </div>
  );

  const noticeOrError = errorMessage ?? notice;

  if (active) {
    return (
      <PuzzlePlay
        key={`${active.puzzle.id}:${active.round}`}
        puzzle={active.puzzle}
        mode={mode}
        onFinished={handleFinished}
        onRestart={handleRestart}
        allowHint
        allowGiveUp
        showNavigation={false}
        headerSlot={compactStatus}
      />
    );
  }

  if (currentEntry) {
    const headerSlot = (
      <div className="flex min-w-0 items-center gap-1.5">
        {compactStatus}
        {sessionFinished ? (
          <div className="flex shrink-0 items-center gap-1">
            <Badge variant="secondary" className="hidden text-[0.65rem] md:inline-flex">
              Session complete
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                setIgnoreLimit(true);
                setSessionFinished(false);
                void loadNext({ force: true });
              }}
            >
              More
            </Button>
          </div>
        ) : null}
        {errorMessage ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            className="shrink-0"
            onClick={() => void loadNext()}
            disabled={loadingNext}
            title={errorMessage}
          >
            {loadingNext ? (
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw className="size-3" aria-hidden="true" />
            )}
            Retry
          </Button>
        ) : null}
        {notice ? (
          <span className="hidden max-w-48 truncate text-xs text-muted-foreground md:inline">
            {notice}
          </span>
        ) : null}
        <VoiceCoachControl context="solving" />
      </div>
    );
    return (
      <PuzzleCompletedView
        key={`${currentEntry.puzzle.id}:${viewIndex}`}
        outcome={currentEntry}
        headerSlot={headerSlot}
        hasPrevious={viewIndex !== null && viewIndex > 0}
        onPrevious={handlePrevious}
        onNext={handleNext}
        nextDisabled={Boolean(sessionFinished)}
        loadingNext={loadingNext}
        onRestart={handleRestart}
      />
    );
  }

  if (loadingNext) {
    return (
      <FullBleedStatus>
        <CardContent className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Loading next puzzle…
        </CardContent>
      </FullBleedStatus>
    );
  }

  if (noticeOrError) {
    return (
      <FullBleedStatus>
        <CardContent className="space-y-3 py-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">
              {errorMessage ? "Could not load puzzle" : "No puzzle to load"}
            </p>
            {modeMenu}
          </div>
          <p
            role={errorMessage ? "alert" : undefined}
            className={cn(
              "text-sm leading-relaxed",
              errorMessage ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {noticeOrError}
          </p>
          <div className="flex flex-wrap gap-2">
            {errorMessage ? (
              <Button
                type="button"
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
            ) : (
              <Button asChild size="sm">
                <Link href="/puzzles/train?mode=casual">Try casual puzzles</Link>
              </Button>
            )}
            <Button asChild variant="outline" size="sm">
              <Link href="/puzzles/themes">Browse themes</Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/puzzles">Back to dashboard</Link>
            </Button>
          </div>
        </CardContent>
      </FullBleedStatus>
    );
  }

  return (
    <FullBleedStatus>
      <CardContent className="space-y-4 py-6">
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
    </FullBleedStatus>
  );
}
