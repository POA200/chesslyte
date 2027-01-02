"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Heart,
  Loader2,
  Play,
  RotateCcw,
  Timer,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { PuzzlePlay } from "@/components/puzzles/puzzle-play";
import type { PuzzleOutcome } from "@/components/puzzles/use-puzzle-attempt";
import { VoiceCoachControl } from "@/components/voice/voice-coach-control";
import { useVoiceCoach } from "@/components/voice/voice-coach-provider";
import {
  finishPuzzleSessionAction,
  getNextPuzzleAction,
  startPuzzleSessionAction,
} from "@/server/actions/puzzles";
import type { PuzzleClientPayload } from "@/modules/puzzles/types";
import type { Difficulty } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

const RUSH_DURATION_SECONDS = 180;
const RUSH_LIVES = 3;
const SURVIVAL_LIVES = 1;

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function FullBleedStatus({
  children,
  scroll = false,
}: {
  children: React.ReactNode;
  scroll?: boolean;
}) {
  return (
    <div
      data-full-bleed="true"
      className={cn(
        "flex h-[calc(100dvh-4rem)] overflow-y-auto bg-background p-4",
        !scroll && "items-center justify-center",
      )}
    >
      <div className={cn("w-full max-w-lg", scroll ? "m-auto" : "")}>
        <Card className="shadow-none">{children}</Card>
      </div>
    </div>
  );
}

export interface PuzzleRushProps {
  variant: "rush" | "survival";
  initialPuzzle: PuzzleClientPayload | null;
  initialMessage?: string | null;
  preferredDifficulty: Difficulty;
}

export function PuzzleRush({
  variant,
  initialPuzzle,
  initialMessage = null,
  preferredDifficulty,
}: PuzzleRushProps) {
  const isRush = variant === "rush";
  const maxLives = isRush ? RUSH_LIVES : SURVIVAL_LIVES;
  const voice = useVoiceCoach();
  const stopVoice = voice.stop;
  useEffect(() => () => stopVoice(), [stopVoice]);
  const [phase, setPhase] = useState<"idle" | "starting" | "running" | "finished">(
    "idle",
  );
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [active, setActive] = useState<{
    puzzle: PuzzleClientPayload;
    round: number;
  } | null>(null);
  const [score, setScore] = useState(0);
  const [attempted, setAttempted] = useState(0);
  const [solvedCount, setSolvedCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [lives, setLives] = useState(maxLives);
  const [secondsLeft, setSecondsLeft] = useState(RUSH_DURATION_SECONDS);
  const [elapsed, setElapsed] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    initialPuzzle ? null : initialMessage,
  );
  const [loadingNext, setLoadingNext] = useState(false);
  const [finishReason, setFinishReason] = useState<string>("");
  const [saveError, setSaveError] = useState<string | null>(null);

  const phaseRef = useRef(phase);
  const sessionIdRef = useRef<string | null>(null);
  const startedAtRef = useRef<number>(0);
  const endAtRef = useRef<number>(0);
  const scoreRef = useRef(0);
  const attemptedRef = useRef(0);
  const solvedRef = useRef(0);
  const streakRef = useRef(0);
  const bestStreakRef = useRef(0);
  const livesRef = useRef(maxLives);
  const excludeIdsRef = useRef<Set<string>>(new Set());
  const roundRef = useRef(0);
  const nextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const difficultyRef = useRef<Difficulty>(preferredDifficulty);
  const mountedRef = useRef(true);
  const finishedRef = useRef(false);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
      if (nextTimerRef.current) clearTimeout(nextTimerRef.current);
    };
  }, []);

  const finishRun = useCallback(async (reason: string) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    phaseRef.current = "finished";
    if (nextTimerRef.current) {
      clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    const startedAt = startedAtRef.current || Date.now();
    const duration =
      isRush
        ? Math.min(
            RUSH_DURATION_SECONDS,
            Math.max(0, Math.round((Date.now() - startedAt) / 1000)),
          )
        : Math.max(0, Math.round((Date.now() - startedAt) / 1000));
    setPhase("finished");
    setFinishReason(reason);
    setActive(null);
    setLoadingNext(false);
    const currentSessionId = sessionIdRef.current;
    if (currentSessionId) {
      const result = await finishPuzzleSessionAction({
        sessionId: currentSessionId,
        score: scoreRef.current,
        attempted: attemptedRef.current,
        solved: solvedRef.current,
        bestStreak: bestStreakRef.current,
        durationSeconds: duration,
      });
      if (!result.ok) setSaveError(result.error);
    }
  }, [isRush]);

  useEffect(() => {
    if (phase !== "running") return;
    const tick = () => {
      if (finishedRef.current) return;
      if (isRush) {
        const remaining = Math.max(
          0,
          Math.ceil((endAtRef.current - Date.now()) / 1000),
        );
        setSecondsLeft(remaining);
        setElapsed(
          Math.max(
            0,
            Math.round((Date.now() - startedAtRef.current) / 1000),
          ),
        );
        if (remaining <= 0) void finishRun("Time's up!");
      } else {
        setElapsed(
          Math.max(
            0,
            Math.round((Date.now() - startedAtRef.current) / 1000),
          ),
        );
      }
    };
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [finishRun, isRush, phase]);

  const loadNextPuzzle = useCallback(async () => {
    if (finishedRef.current || phaseRef.current !== "running") return;
    setLoadingNext(true);
    setErrorMessage(null);
    const result = await getNextPuzzleAction({
      mode: "casual",
      difficulty: difficultyRef.current,
      excludeIds: [...excludeIdsRef.current].slice(-400),
    });
    if (!mountedRef.current || finishedRef.current) return;
    setLoadingNext(false);
    if (!result.ok || !result.data) {
      setErrorMessage(result.ok ? "Could not load the next puzzle." : result.error);
      return;
    }
    if (!result.data.puzzle) {
      await finishRun("No more puzzles available in the dataset.");
      return;
    }
    const puzzle = result.data.puzzle;
    excludeIdsRef.current.add(puzzle.id);
    roundRef.current += 1;
    setActive({ puzzle, round: roundRef.current });
  }, [finishRun]);

  const handleOutcome = useCallback(
    (outcome: PuzzleOutcome) => {
      if (finishedRef.current) return;
      attemptedRef.current += 1;
      setAttempted(attemptedRef.current);
      if (outcome.status === "solved") {
        scoreRef.current += 1;
        solvedRef.current += 1;
        streakRef.current += 1;
        bestStreakRef.current = Math.max(
          bestStreakRef.current,
          streakRef.current,
        );
        setScore(scoreRef.current);
        setSolvedCount(solvedRef.current);
        setStreak(streakRef.current);
        setBestStreak(bestStreakRef.current);
      } else {
        streakRef.current = 0;
        livesRef.current -= 1;
        setStreak(0);
        setLives(Math.max(0, livesRef.current));
      }

      if (livesRef.current <= 0) {
        void finishRun(
          isRush ? "Out of lives — run complete." : "First mistake — survival ended.",
        );
        return;
      }
      if (isRush && endAtRef.current <= Date.now()) {
        void finishRun("Time's up!");
        return;
      }
      nextTimerRef.current = setTimeout(
        () => {
          void loadNextPuzzle();
        },
        outcome.status === "solved" ? 1150 : 1450,
      );
    },
    [finishRun, isRush, loadNextPuzzle],
  );

  const startRun = useCallback(async () => {
    if (!initialPuzzle) {
      setErrorMessage(
        initialMessage ?? "No puzzle is available in the dataset for this mode.",
      );
      return;
    }
    setPhase("starting");
    setErrorMessage(null);
    setSaveError(null);
    setFinishReason("");
    finishedRef.current = false;
    const result = await startPuzzleSessionAction({ mode: variant });
    if (!mountedRef.current) return;
    if (!result.ok || !result.data) {
      setPhase("idle");
      setErrorMessage(
        result.ok ? "Could not start the puzzle session." : result.error,
      );
      return;
    }
    sessionIdRef.current = result.data.id;
    setSessionId(result.data.id);
    difficultyRef.current = result.data.difficulty;
    scoreRef.current = 0;
    attemptedRef.current = 0;
    solvedRef.current = 0;
    streakRef.current = 0;
    bestStreakRef.current = 0;
    livesRef.current = maxLives;
    excludeIdsRef.current = new Set([initialPuzzle.id]);
    roundRef.current += 1;
    startedAtRef.current = Date.now();
    endAtRef.current = Date.now() + RUSH_DURATION_SECONDS * 1000;
    setScore(0);
    setAttempted(0);
    setSolvedCount(0);
    setStreak(0);
    setBestStreak(0);
    setLives(maxLives);
    setSecondsLeft(RUSH_DURATION_SECONDS);
    setElapsed(0);
    setFinishReason("");
    setLoadingNext(false);
    phaseRef.current = "running";
    setActive({ puzzle: initialPuzzle, round: roundRef.current });
    setPhase("running");
  }, [initialMessage, initialPuzzle, maxLives, variant]);

  if (!initialPuzzle && phase !== "running" && phase !== "finished") {
    return (
      <FullBleedStatus>
        <CardContent className="py-6">
          <EmptyState
            icon={isRush ? Timer : Heart}
            title={isRush ? "Puzzle Rush unavailable" : "Survival unavailable"}
            description={
              initialMessage ??
              "No puzzles are available in the database. Import the Lichess puzzle dataset first."
            }
            action={
              <Button asChild size="sm">
                <Link href="/puzzles">Back to puzzle dashboard</Link>
              </Button>
            }
          />
        </CardContent>
      </FullBleedStatus>
    );
  }

  if (phase === "idle" || phase === "starting") {
    return (
      <FullBleedStatus>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {isRush ? (
              <Timer className="size-5 text-primary" aria-hidden="true" />
            ) : (
              <Heart className="size-5 text-primary" aria-hidden="true" />
            )}
            {isRush ? "Puzzle Rush" : "Survival mode"}
          </CardTitle>
          <CardDescription>
            {isRush
              ? "Solve as many real puzzles as you can in 3 minutes with 3 lives."
              : "No clock and one life — keep solving real puzzles until the first mistake."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <ul className="space-y-2 text-muted-foreground">
            <li className="flex items-start gap-2">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
              {isRush
                ? "3-minute timed run with 3 lives. A wrong move, give-up, or timeout on a puzzle costs a life."
                : "One life, no time limit. One incorrect move or give-up ends the run."}
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
              Opponent replies play automatically; every puzzle is a real, validated
              Lichess puzzle.
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
              Rush and Survival are unrated — they do not change your puzzle rating,
              but the attempts and session score are saved in your history.
            </li>
          </ul>
          {errorMessage ? (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={() => void startRun()}
              disabled={phase === "starting"}
            >
              {phase === "starting" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="size-4" aria-hidden="true" />
              )}
              {phase === "starting"
                ? "Starting…"
                : isRush
                  ? "Start 3-minute Puzzle Rush"
                  : "Start Survival mode"}
            </Button>
            <Button asChild variant="outline">
              <Link href="/puzzles">Back to dashboard</Link>
            </Button>
          </div>
        </CardContent>
      </FullBleedStatus>
    );
  }

  if (phase === "finished") {
    const accuracy =
      attempted > 0 ? Math.round((solvedCount / attempted) * 100) : 0;
    return (
      <FullBleedStatus scroll>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <Trophy className="size-5 text-highlight" aria-hidden="true" />
              {isRush ? "Puzzle Rush complete" : "Survival complete"}
            </CardTitle>
            <VoiceCoachControl context="solving" />
          </div>
          <CardDescription>{finishReason || "Run complete."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-muted/30 p-3 text-center">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Score
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{score}</p>
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-3 text-center">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Solved
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {solvedCount}/{attempted}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-3 text-center">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Accuracy
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {accuracy}%
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-3 text-center">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Best streak
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {bestStreak}
              </p>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            Duration: {formatClock(elapsed)} · Puzzle rating unchanged (unrated
            mode).
          </p>
          {saveError ? (
            <p role="alert" className="text-sm text-destructive">
              {saveError}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => void startRun()}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Play again
            </Button>
            <Button asChild variant="outline">
              <Link href="/puzzles/history">View history</Link>
            </Button>
            <Button asChild variant="ghost">
              <Link href="/puzzles">Back to dashboard</Link>
            </Button>
          </div>
        </CardContent>
      </FullBleedStatus>
    );
  }

  if (!active) {
    if (errorMessage) {
      return (
        <FullBleedStatus>
          <CardContent className="space-y-3 py-5">
            <p className="text-sm font-medium">Could not load the next puzzle</p>
            <p role="alert" className="text-sm text-destructive">
              {errorMessage}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => void loadNextPuzzle()}
                disabled={loadingNext}
              >
                {loadingNext ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RotateCcw className="size-4" aria-hidden="true" />
                )}
                Retry
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void finishRun("Run ended.")}
              >
                End run
              </Button>
            </div>
          </CardContent>
        </FullBleedStatus>
      );
    }
    return (
      <FullBleedStatus>
        <CardContent className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Loading next puzzle…
        </CardContent>
      </FullBleedStatus>
    );
  }

  const liveStatus = (
    <div className="flex min-w-0 items-center gap-1.5">
      <Badge variant="default" className="shrink-0 gap-1 px-2 py-0.5 text-[0.65rem]">
        {isRush ? (
          <Timer className="size-3" aria-hidden="true" />
        ) : (
          <Heart className="size-3" aria-hidden="true" />
        )}
        {isRush ? formatClock(secondsLeft) : formatClock(elapsed)}
      </Badge>
      <Badge variant="secondary" className="shrink-0 px-2 py-0.5 text-[0.65rem] tabular-nums">
        {score}
      </Badge>
      <Badge variant="outline" className="hidden shrink-0 px-2 py-0.5 text-[0.65rem] tabular-nums sm:inline-flex">
        Streak {streak}
      </Badge>
      <div
        className="flex shrink-0 items-center gap-0.5"
        aria-label={`${Math.max(0, lives)} of ${maxLives} lives remaining`}
      >
        {Array.from({ length: maxLives }).map((_, index) => (
          <Heart
            key={index}
            className={cn(
              "size-3.5",
              index < lives
                ? "fill-destructive text-destructive"
                : "text-muted-foreground/40",
            )}
            aria-hidden="true"
          />
        ))}
      </div>
      {loadingNext ? (
        <Loader2
          className="size-3.5 shrink-0 animate-spin text-muted-foreground"
          aria-label="Loading next puzzle"
        />
      ) : null}
    </div>
  );

  if (errorMessage) {
    return (
      <FullBleedStatus>
        <CardContent className="space-y-3 py-5">
          <p className="text-sm font-medium">Could not load the next puzzle</p>
          <p role="alert" className="text-sm text-destructive">
            {errorMessage}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => void loadNextPuzzle()}
              disabled={loadingNext}
            >
              {loadingNext ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcw className="size-4" aria-hidden="true" />
              )}
              Retry
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void finishRun("Run ended.")}
            >
              End run
            </Button>
          </div>
        </CardContent>
      </FullBleedStatus>
    );
  }

  return (
    <PuzzlePlay
      key={`${active.puzzle.id}:${active.round}`}
      puzzle={active.puzzle}
      mode={variant}
      sessionId={sessionId}
      onFinished={handleOutcome}
      allowHint={false}
      allowGiveUp={false}
      showNavigation={false}
      compactResult
      retryOnIncorrect={false}
      headerSlot={liveStatus}
    />
  );
}
