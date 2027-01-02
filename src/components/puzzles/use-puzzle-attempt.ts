"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { moveInputToUci, type MoveInput } from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import type { MoveHistoryEntry } from "@/components/chess/move-history";
import {
  getPuzzleHintAction,
  revealPuzzleSolutionAction,
  submitPuzzleMoveAction,
} from "@/server/actions/puzzles";
import type {
  PuzzleAttemptMode,
  PuzzleClientPayload,
  PuzzleProgressSummary,
  PuzzleRatingSnapshot,
  PuzzleSolution,
} from "@/modules/puzzles/types";

export type PuzzleAttemptStatus =
  | "ready"
  | "checking"
  | "auto"
  | "solved"
  | "incorrect"
  | "revealed";

export interface PuzzleFeedback {
  kind: "error" | "success" | "info";
  text: string;
}

export interface PuzzleOutcome {
  status: "solved" | "incorrect" | "revealed";
  puzzle: PuzzleClientPayload;
  fen: string;
  lastMove: { from: Square; to: Square } | null;
  history: MoveHistoryEntry[];
  solution: PuzzleSolution | null;
  rating: PuzzleRatingSnapshot | null;
  progress: PuzzleProgressSummary | null;
  hintsUsed: number;
  timeSeconds: number;
  wrongMove: { san: string; from: Square; to: Square } | null;
  wrongAttempts?: number;
}

export type PuzzleNarrationEvent =
  | { type: "correct-step" }
  | { type: "solved"; explanation: string | null; solutionSan: string[] | null }
  | { type: "incorrect-retry" }
  | {
      type: "incorrect-final";
      explanation: string | null;
      solutionSan: string[] | null;
    }
  | { type: "revealed"; explanation: string | null; solutionSan: string[] | null }
  | { type: "hint"; san: string };

export interface UsePuzzleAttemptOptions {
  puzzle: PuzzleClientPayload;
  mode: PuzzleAttemptMode;
  sessionId?: string | null;
  onFinished?: (outcome: PuzzleOutcome) => void;
  onCorrectStep?: () => void;
  onNarrationEvent?: (event: PuzzleNarrationEvent) => void;
  /**
   * When true (default) incorrect moves snap back and the solver can try
   * again. Rush/Survival pass false so a wrong move ends that puzzle.
   */
  allowRetry?: boolean;
}

function createToken(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (char) =>
    (
      Number(char) ^
      (Math.floor(Math.random() * 256) & (15 >> (Number(char) / 4)))
    ).toString(16),
  );
}

function initialSetupHistory(puzzle: PuzzleClientPayload): MoveHistoryEntry[] {
  if (!puzzle.setupMove) return [];
  return [
    {
      ply: 1,
      moveNumber: puzzle.setupMove.moveNumber,
      color: puzzle.setupMove.color,
      san: puzzle.setupMove.san,
    },
  ];
}

export function usePuzzleAttempt({
  puzzle,
  mode,
  sessionId = null,
  onFinished,
  onCorrectStep,
  onNarrationEvent,
  allowRetry = true,
}: UsePuzzleAttemptOptions) {
  const [initialHistory] = useState<MoveHistoryEntry[]>(() =>
    initialSetupHistory(puzzle),
  );
  const [fen, setFen] = useState(() => puzzle.setupFen || puzzle.fen);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(
    () =>
      puzzle.setupMove
        ? {
            from: puzzle.setupMove.from as Square,
            to: puzzle.setupMove.to as Square,
          }
        : null,
  );
  const [history, setHistory] = useState<MoveHistoryEntry[]>(initialHistory);
  const [wrongAttempts, setWrongAttempts] = useState(0);
  const [status, setStatus] = useState<PuzzleAttemptStatus>("ready");
  const [feedback, setFeedback] = useState<PuzzleFeedback | null>(null);
  const [hint, setHint] = useState<{ from: Square; to: Square; san: string } | null>(
    null,
  );
  const [hintsUsed, setHintsUsed] = useState(0);
  const [solution, setSolution] = useState<PuzzleSolution | null>(null);
  const [rating, setRating] = useState<PuzzleRatingSnapshot | null>(null);
  const [progress, setProgress] = useState<PuzzleProgressSummary | null>(null);
  const [outcome, setOutcome] = useState<PuzzleOutcome | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const playedMovesRef = useRef<string[]>(
    puzzle.setupMove ? [puzzle.setupMove.uci] : [],
  );
  const historyRef = useRef<MoveHistoryEntry[]>(initialHistory);
  const wrongMovesRef = useRef<string[]>([]);
  const hintsUsedRef = useRef(0);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attemptTokenRef = useRef<string | null>(null);
  const startedAtRef = useRef<number>(0);
  const onFinishedRef = useRef(onFinished);
  const onCorrectStepRef = useRef(onCorrectStep);
  const onNarrationEventRef = useRef(onNarrationEvent);

  useEffect(() => {
    onFinishedRef.current = onFinished;
    onCorrectStepRef.current = onCorrectStep;
    onNarrationEventRef.current = onNarrationEvent;
  }, [onCorrectStep, onFinished, onNarrationEvent]);

  useEffect(() => {
    attemptTokenRef.current = createToken();
    startedAtRef.current = Date.now();
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (status === "solved" || status === "incorrect" || status === "revealed") {
      return;
    }
    const interval = setInterval(() => {
      setElapsedSeconds(
        Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)),
      );
    }, 500);
    return () => clearInterval(interval);
  }, [status]);

  const elapsedNow = useCallback(() => {
    return Math.max(
      1,
      Math.round((Date.now() - startedAtRef.current) / 1000),
    );
  }, []);

  const setHistoryBoth = useCallback((entries: MoveHistoryEntry[]) => {
    historyRef.current = entries;
    setHistory(entries);
  }, []);

  const finishWithOutcome = useCallback(
    (nextOutcome: PuzzleOutcome) => {
      if (!mountedRef.current) return;
      setOutcome(nextOutcome);
      onFinishedRef.current?.(nextOutcome);
    },
    [],
  );

  const handleMove = useCallback(
    (input: MoveInput): boolean => {
      if (status !== "ready" || busyRef.current) return false;
      const uci = moveInputToUci(input);
      const token = attemptTokenRef.current;
      if (!uci || !token) return false;
      busyRef.current = true;
      setStatus("checking");
      setFeedback(null);

      void submitPuzzleMoveAction({
        puzzleId: puzzle.id,
        attemptToken: token,
        mode,
        playedMoves: playedMovesRef.current,
        move: uci,
        timeSpentSeconds: elapsedNow(),
        hintsUsed: hintsUsedRef.current,
        sessionId,
        finalizeIncorrect: !allowRetry,
        wrongMoves: wrongMovesRef.current,
      })
        .then((result) => {
          if (!mountedRef.current) return;
          if (!result.ok || !result.data) {
            busyRef.current = false;
            setStatus("ready");
            setFeedback({
              kind: "error",
              text: result.ok ? "Could not process that move." : result.error,
            });
            return;
          }
          const data = result.data;
          if (data.result === "incorrect") {
            if (data.retryable) {
              busyRef.current = false;
              setStatus("ready");
              wrongMovesRef.current = [...wrongMovesRef.current, uci];
              setWrongAttempts((count) => count + 1);
              setFeedback({
                kind: "error",
                text: `Not the solution — ${data.userMove.san} is not the best move. Try again.`,
              });
              onNarrationEventRef.current?.({ type: "incorrect-retry" });
              return;
            }
            busyRef.current = false;
            setHint(null);
            const nextSolution = data.solution ?? null;
            const nextRating = data.rating ?? null;
            const nextProgress = data.progress ?? null;
            setSolution(nextSolution);
            setRating(nextRating);
            setProgress(nextProgress);
            setStatus("incorrect");
            const wrong = {
              san: data.userMove.san,
              from: data.userMove.from as Square,
              to: data.userMove.to as Square,
            };
            setFeedback({
              kind: "error",
              text: `Not the solution — ${data.userMove.san} does not solve the puzzle. Review the main line below.`,
            });
            onNarrationEventRef.current?.({
              type: "incorrect-final",
              explanation: nextSolution?.explanation ?? null,
              solutionSan: nextSolution?.mainLineSan ?? null,
            });
            const nextOutcome: PuzzleOutcome = {
              status: "incorrect",
              puzzle,
              fen,
              lastMove,
              history: historyRef.current,
              solution: nextSolution,
              rating: nextRating,
              progress: nextProgress,
              hintsUsed: hintsUsedRef.current,
              timeSeconds: elapsedNow(),
              wrongMove: wrong,
              wrongAttempts: wrongAttempts,
            };
            finishWithOutcome(nextOutcome);
            return;
          }

          const userMove = data.userMove;
          const nextPlayed = [...playedMovesRef.current, userMove.uci];
          playedMovesRef.current = nextPlayed;
          const userEntry: MoveHistoryEntry = {
            ply: historyRef.current.length + 1,
            moveNumber: userMove.moveNumber,
            color: userMove.color,
            san: userMove.san,
          };
          const historyAfterUser = [...historyRef.current, userEntry];
          setHistoryBoth(historyAfterUser);
          setHint(null);
          setFen(data.fenAfterUser);
          setLastMove({
            from: userMove.from as Square,
            to: userMove.to as Square,
          });

          const completeSolved = (
            finalHistory: MoveHistoryEntry[],
            finalFen: string,
            finalLastMove: { from: Square; to: Square },
          ) => {
            busyRef.current = false;
            const nextSolution = data.solution ?? null;
            const nextRating = data.rating ?? null;
            const nextProgress = data.progress ?? null;
            setSolution(nextSolution);
            setRating(nextRating);
            setProgress(nextProgress);
            setStatus("solved");
            setFeedback({
              kind: "success",
              text: "Puzzle solved! Review the solution and try the next one.",
            });
            onNarrationEventRef.current?.({
              type: "solved",
              explanation: nextSolution?.explanation ?? null,
              solutionSan: nextSolution?.mainLineSan ?? null,
            });
            const nextOutcome: PuzzleOutcome = {
              status: "solved",
              puzzle,
              fen: finalFen,
              lastMove: finalLastMove,
              history: finalHistory,
              solution: nextSolution,
              rating: nextRating,
              progress: nextProgress,
              hintsUsed: hintsUsedRef.current,
              timeSeconds: elapsedNow(),
              wrongMove: null,
              wrongAttempts,
            };
            finishWithOutcome(nextOutcome);
          };

          if (data.opponentReply) {
            setStatus("auto");
            setFeedback({ kind: "info", text: "Correct — opponent replies…" });
            const opponent = data.opponentReply;
            autoTimerRef.current = setTimeout(() => {
              if (!mountedRef.current) return;
              const nextPlayedWithReply = [...playedMovesRef.current, opponent.uci];
              playedMovesRef.current = nextPlayedWithReply;
              const replyEntry: MoveHistoryEntry = {
                ply: historyAfterUser.length + 1,
                moveNumber: opponent.moveNumber,
                color: opponent.color,
                san: opponent.san,
              };
              const finalHistory = [...historyAfterUser, replyEntry];
              setHistoryBoth(finalHistory);
              setFen(opponent.fenAfter);
              const finalLastMove = {
                from: opponent.from as Square,
                to: opponent.to as Square,
              };
              setLastMove(finalLastMove);
              if (data.result === "solved") {
                completeSolved(finalHistory, opponent.fenAfter, finalLastMove);
              } else {
                busyRef.current = false;
                setStatus("ready");
                setFeedback({ kind: "success", text: "Correct move. Keep going." });
                onCorrectStepRef.current?.();
                onNarrationEventRef.current?.({ type: "correct-step" });
              }
            }, 420);
            return;
          }

          if (data.result === "solved") {
            completeSolved(
              historyAfterUser,
              data.fenAfterUser,
              {
                from: userMove.from as Square,
                to: userMove.to as Square,
              },
            );
            return;
          }

          busyRef.current = false;
          setStatus("ready");
          setFeedback({ kind: "success", text: "Correct move. Keep going." });
          onCorrectStepRef.current?.();
          onNarrationEventRef.current?.({ type: "correct-step" });
        })
        .catch((error) => {
          if (!mountedRef.current) return;
          busyRef.current = false;
          setStatus("ready");
          setFeedback({
            kind: "error",
            text:
              error instanceof Error
                ? error.message
                : "Could not check that move. Please try again.",
          });
        });
      return true;
    },
    [
      allowRetry,
      elapsedNow,
      fen,
      finishWithOutcome,
      lastMove,
      mode,
      puzzle,
      sessionId,
      setHistoryBoth,
      status,
      wrongAttempts,
    ],
  );

  const requestHint = useCallback(async () => {
    if (status !== "ready" || busyRef.current || hint) return;
    const result = await getPuzzleHintAction({
      puzzleId: puzzle.id,
      playedMoves: playedMovesRef.current,
    });
    if (!mountedRef.current) return;
    if (!result.ok || !result.data) {
      setFeedback({
        kind: "error",
        text: result.ok ? "Could not load a hint." : result.error,
      });
      return;
    }
    hintsUsedRef.current += 1;
    setHintsUsed(hintsUsedRef.current);
    setHint({
      from: result.data.from as Square,
      to: result.data.to as Square,
      san: result.data.san,
    });
    setFeedback({
      kind: "info",
      text: `Hint: ${result.data.san} (${result.data.from} → ${result.data.to}). Hint use is recorded with the attempt.`,
    });
    onNarrationEventRef.current?.({ type: "hint", san: result.data.san });
  }, [hint, puzzle.id, status]);

  const giveUp = useCallback(async () => {
    if (status !== "ready" || busyRef.current) return;
    const token = attemptTokenRef.current;
    if (!token) return;
    busyRef.current = true;
    setStatus("checking");
    setHint(null);
    const result = await revealPuzzleSolutionAction({
      puzzleId: puzzle.id,
      attemptToken: token,
      mode,
      playedMoves: playedMovesRef.current,
      timeSpentSeconds: elapsedNow(),
      hintsUsed: hintsUsedRef.current,
      sessionId,
    });
    if (!mountedRef.current) return;
    if (!result.ok || !result.data) {
      busyRef.current = false;
      setStatus("ready");
      setFeedback({
        kind: "error",
        text: result.ok ? "Could not reveal the solution." : result.error,
      });
      return;
    }
    const data = result.data;
    busyRef.current = false;
    setSolution(data.solution);
    setRating(data.rating);
    setProgress(data.progress);
    setFen(data.finalFen);
    const finalLastMove = data.finalMove
      ? {
          from: data.finalMove.from as Square,
          to: data.finalMove.to as Square,
        }
      : lastMove;
    setLastMove(finalLastMove);
    setStatus("revealed");
    setFeedback({
      kind: "info",
      text: "Solution revealed. This attempt was recorded as not solved.",
    });
    onNarrationEventRef.current?.({
      type: "revealed",
      explanation: data.solution?.explanation ?? null,
      solutionSan: data.solution?.mainLineSan ?? null,
    });
    const nextOutcome: PuzzleOutcome = {
      status: "revealed",
      puzzle,
      fen: data.finalFen,
      lastMove: finalLastMove,
      history: historyRef.current,
      solution: data.solution,
      rating: data.rating,
      progress: data.progress,
      hintsUsed: hintsUsedRef.current,
      timeSeconds: elapsedNow(),
      wrongMove: null,
      wrongAttempts,
    };
    finishWithOutcome(nextOutcome);
  }, [elapsedNow, finishWithOutcome, lastMove, mode, puzzle, sessionId, status, wrongAttempts]);

  return {
    fen,
    lastMove,
    history,
    status,
    feedback,
    hint,
    hintsUsed,
    wrongAttempts,
    solution,
    rating,
    progress,
    outcome,
    elapsedSeconds,
    handleMove,
    requestHint,
    giveUp,
  };
}
