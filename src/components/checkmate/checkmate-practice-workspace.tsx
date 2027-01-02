"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Chess } from "chess.js";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Database,
  Lightbulb,
  ListChecks,
  RotateCcw,
  Sparkles,
  Target,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { VoiceCoachControl } from "@/components/voice/voice-coach-control";
import { useVoiceNarration } from "@/components/voice/use-voice-narration";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
import { useAiContextPublisher } from "@/modules/ai-assistant/ui-context";
import {
  buildCheckmateExerciseIntroNarration,
  buildCheckmateFeedbackNarration,
} from "@/modules/voice-coach/narration";
import {
  promotionToSymbol,
  type MoveInput,
} from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import {
  CHECKMATE_EXERCISE_TYPE_LABELS,
  CHECKMATE_PRACTICE_FILTERS,
  type CheckmateAttemptFeedback,
  type CheckmatePracticeData,
  type CheckmatePracticeExerciseClient,
} from "@/modules/checkmate-patterns";
import { cn } from "@/lib/utils";
import {
  submitCheckmateIdentifyAction,
  submitCheckmateMoveAction,
} from "@/server/actions/checkmate";

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

const DIFFICULTY_LABELS = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
} as const;

export function CheckmatePracticeWorkspace({
  data,
  initialExerciseId,
}: {
  data: CheckmatePracticeData;
  initialExerciseId?: string;
}) {
  const [filterId, setFilterId] = useState("all");
  const [statusByExercise, setStatusByExercise] = useState(
    data.statusByExercise,
  );
  const filter =
    CHECKMATE_PRACTICE_FILTERS.find((item) => item.id === filterId) ??
    CHECKMATE_PRACTICE_FILTERS[0];
  const filtered = useMemo(
    () =>
      data.exercises.filter((exercise) =>
        filter.types.includes(exercise.type),
      ),
    [data.exercises, filter.types],
  );
  const initial =
    data.exercises.find((exercise) => exercise.id === initialExerciseId) ??
    filtered.find((exercise) => !data.statusByExercise[exercise.id]?.solved) ??
    filtered[0] ??
    data.exercises[0];
  const [activeId, setActiveId] = useState(initial?.id ?? "");
  const activeExercise =
    filtered.find((exercise) => exercise.id === activeId) ??
    filtered[0] ??
    data.exercises.find((exercise) => exercise.id === activeId) ??
    null;

  const attemptedCount = Object.values(statusByExercise).filter(
    (item) => item.attempted,
  ).length;
  const solvedCount = Object.values(statusByExercise).filter(
    (item) => item.solved,
  ).length;
  const totalAttempts = Object.values(statusByExercise).reduce(
    (sum, item) => sum + item.attempts,
    0,
  );
  const totalCorrect = Object.values(statusByExercise).reduce(
    (sum, item) => sum + item.correct,
    0,
  );
  const accuracy =
    totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

  const markResult = useCallback(
    (exerciseId: string, success: boolean) => {
      setStatusByExercise((previous) => {
        const current = previous[exerciseId] ?? {
          attempted: false,
          solved: false,
          attempts: 0,
          correct: 0,
        };
        return {
          ...previous,
          [exerciseId]: {
            attempted: true,
            solved: current.solved || success,
            attempts: current.attempts + 1,
            correct: current.correct + (success ? 1 : 0),
          },
        };
      });
    },
    [],
  );

  if (!data.hasContent || data.exercises.length === 0) {
    return (
      <div className="mx-auto max-w-xl space-y-4 py-10">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="size-5 text-primary" aria-hidden="true" />
              No checkmate exercises imported yet
            </CardTitle>
            <CardDescription>
              Run{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                npm run content:import
              </code>{" "}
              to validate and import the checkmate academy content.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm" variant="outline">
              <Link href="/learn/checkmate-patterns">
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Back to Checkmate Academy
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!activeExercise) return null;

  const nextFiltered =
    filtered.findIndex((exercise) => exercise.id === activeExercise.id) + 1;
  const nextExercise =
    filtered[nextFiltered] ??
    data.exercises.find(
      (exercise) =>
        exercise.id !== activeExercise.id &&
        !statusByExercise[exercise.id]?.solved,
    ) ??
    filtered.find((exercise) => exercise.id !== activeExercise.id) ??
    null;

  const queueContent = (
    <div className="space-y-2">
      <div className="space-y-1">
        <span className="text-xs font-medium text-muted-foreground">
          Exercise type
        </span>
        <select
          value={filterId}
          onChange={(event) => setFilterId(event.target.value)}
          className="h-8 w-full rounded-lg border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Filter by exercise type"
        >
          {CHECKMATE_PRACTICE_FILTERS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </div>
      <p className="text-[0.68rem] text-muted-foreground">
        Showing {filtered.length} of {data.exercises.length} exercises ·{" "}
        {solvedCount} solved
      </p>
      <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
        {filtered.map((exercise) => {
          const status = statusByExercise[exercise.id];
          const active = exercise.id === activeExercise.id;
          return (
            <button
              key={exercise.id}
              type="button"
              onClick={() => setActiveId(exercise.id)}
              className={cn(
                "flex w-full items-start gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "border-primary/50 bg-primary/10"
                  : "border-border/70 hover:bg-muted/50",
              )}
            >
              {status?.solved ? (
                <CheckCircle2
                  className="mt-0.5 size-3.5 shrink-0 text-success"
                  aria-label="Solved"
                />
              ) : status?.attempted ? (
                <Circle
                  className="mt-0.5 size-3.5 shrink-0 text-highlight"
                  aria-label="Attempted"
                />
              ) : (
                <Circle
                  className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/60"
                  aria-hidden="true"
                />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {exercise.patternName}
                </span>
                <span className="block truncate text-[0.65rem] text-muted-foreground">
                  {CHECKMATE_EXERCISE_TYPE_LABELS[exercise.type]} ·{" "}
                  {DIFFICULTY_LABELS[exercise.difficulty]}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <CheckmatePracticeRunner
      key={activeExercise.id}
      exercise={activeExercise}
      solvedCount={solvedCount}
      attemptedCount={attemptedCount}
      accuracy={accuracy}
      queueContent={queueContent}
      onResult={markResult}
      nextExercise={nextExercise}
      onNext={(nextId) => setActiveId(nextId)}
    />
  );
}

function CheckmatePracticeRunner({
  exercise,
  solvedCount,
  attemptedCount,
  accuracy,
  queueContent,
  onResult,
  nextExercise,
  onNext,
}: {
  exercise: CheckmatePracticeExerciseClient;
  solvedCount: number;
  attemptedCount: number;
  accuracy: number;
  queueContent: ReactNode;
  onResult: (exerciseId: string, success: boolean) => void;
  nextExercise: CheckmatePracticeExerciseClient | null;
  onNext: (exerciseId: string) => void;
}) {
  const router = useRouter();
  const orientationState = useBoardOrientation(
    exercise.userSide === "WHITE" ? "white" : "black",
  );
  const [fen, setFen] = useState(exercise.fen);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(
    null,
  );
  const [priorMoves, setPriorMoves] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<CheckmateAttemptFeedback | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [solved, setSolved] = useState(false);
  const [hintsShown, setHintsShown] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const startedAtRef = useRef<number | null>(null);
  const lastFeedbackRef = useRef<CheckmateAttemptFeedback | null>(null);
  const previousHintsRef = useRef(0);

  const exerciseIntro = useMemo(
    () =>
      buildCheckmateExerciseIntroNarration({
        patternName: exercise.patternName,
        type: exercise.type,
        prompt: exercise.prompt,
      }),
    [exercise.patternName, exercise.prompt, exercise.type],
  );
  const voice = useVoiceNarration(exerciseIntro.text, {
    key: `checkmate-exercise:${exercise.id}`,
    context: exerciseIntro.context,
  });
  const speak = voice.speak;
  const stopVoice = voice.stop;

  useEffect(() => {
    if (!feedback) {
      lastFeedbackRef.current = null;
      return;
    }
    if (lastFeedbackRef.current === feedback) return;
    lastFeedbackRef.current = feedback;
    const cue = buildCheckmateFeedbackNarration(feedback);
    speak(cue.text, { context: cue.context });
  }, [feedback, speak]);

  useEffect(() => {
    if (hintsShown > previousHintsRef.current) {
      const hint = exercise.hints[hintsShown - 1];
      if (hint) {
        speak(`Hint: ${hint}`, { context: "solving" });
      }
    }
    previousHintsRef.current = hintsShown;
  }, [exercise.hints, hintsShown, speak]);

  useAiContextPublisher(`checkmate-exercise:${exercise.id}`, {
    lesson: {
      title: exercise.patternName,
      summary: exercise.prompt.slice(0, 600),
      category: "Checkmate patterns",
    },
    puzzle: {
      objective: exercise.prompt.slice(0, 240),
      theme: CHECKMATE_EXERCISE_TYPE_LABELS[exercise.type],
    },
    fen,
    ...(priorMoves.length > 0 ? { moves: priorMoves.slice(-80) } : {}),
  });

  useEffect(() => {
    startedAtRef.current = Date.now();
    const id = setInterval(() => {
      if (startedAtRef.current !== null) {
        setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }
    }, 500);
    return () => clearInterval(id);
  }, []);

  const resetTimer = useCallback(() => {
    startedAtRef.current = Date.now();
    setElapsed(0);
  }, []);

  const handleReset = useCallback(() => {
    if (submitting) return;
    stopVoice();
    setFen(exercise.fen);
    setLastMove(null);
    setPriorMoves([]);
    setFeedback(null);
    setError(null);
    setSolved(false);
    setHintsShown(0);
    resetTimer();
  }, [exercise.fen, resetTimer, stopVoice, submitting]);

  const handleMove = useCallback(
    (input: MoveInput): boolean => {
      if (
        submitting ||
        solved ||
        exercise.type === "identify-pattern"
      ) {
        return false;
      }
      const chess = new Chess(fen);
      let move;
      try {
        move = chess.move({
          from: input.from,
          to: input.to,
          promotion: input.promotion
            ? promotionToSymbol(input.promotion)
            : undefined,
        });
      } catch {
        return false;
      }
      if (!move) return false;
      const uci = `${move.from}${move.to}${move.promotion ?? ""}`;
      const fenAfterUser = chess.fen();
      const playedMove = {
        from: move.from as Square,
        to: move.to as Square,
      };
      const timeSeconds = startedAtRef.current
        ? Math.floor((Date.now() - startedAtRef.current) / 1000)
        : elapsed;
      setSubmitting(true);
      setError(null);
      const attemptToken = crypto.randomUUID();

      void (async () => {
        try {
          const result = await submitCheckmateMoveAction({
            patternSlug: exercise.patternSlug,
            exerciseId: exercise.id,
            attemptToken,
            priorMoves,
            move: uci,
            timeSeconds,
          });
          if (!result.ok) {
            setError(result.error);
            setSubmitting(false);
            return;
          }
          const data = result.data;
          if (!data) {
            setError("The server did not return feedback for this move.");
            setSubmitting(false);
            return;
          }
          if (!data.correct) {
            setFeedback(data);
            setFen(exercise.fen);
            setLastMove(null);
            setPriorMoves([]);
            resetTimer();
            setSubmitting(false);
            onResult(exercise.id, false);
            router.refresh();
            return;
          }
          if (data.complete) {
            if (startedAtRef.current !== null) {
              setElapsed(
                Math.floor((Date.now() - startedAtRef.current) / 1000),
              );
              startedAtRef.current = null;
            }
            setFen(fenAfterUser);
            setLastMove(playedMove);
            setPriorMoves((previous) => [...previous, uci]);
            setFeedback(data);
            setSolved(true);
            setSubmitting(false);
            onResult(exercise.id, true);
            router.refresh();
            return;
          }
          if (data.autoReply) {
            const autoChess = new Chess(fenAfterUser);
            let reply;
            try {
              const replyUci = data.autoReply.uci;
              reply = autoChess.move({
                from: replyUci.slice(0, 2),
                to: replyUci.slice(2, 4),
                promotion: replyUci[4],
              });
            } catch {
              reply = null;
            }
            if (!reply) {
              setError("Could not apply the opponent's reply. Please reset and try again.");
              setSubmitting(false);
              return;
            }
            setFen(autoChess.fen());
            setLastMove({
              from: reply.from as Square,
              to: reply.to as Square,
            });
            setPriorMoves((previous) => [
              ...previous,
              uci,
              data.autoReply!.uci,
            ]);
            setFeedback(data);
            setSubmitting(false);
            return;
          }
          setError("The server did not return the next position.");
          setSubmitting(false);
        } catch (nextError) {
          setError(
            nextError instanceof Error
              ? nextError.message
              : "Could not submit your move. Please try again.",
          );
          setSubmitting(false);
        }
      })();

      return true;
    },
    [
      elapsed,
      exercise,
      fen,
      onResult,
      priorMoves,
      resetTimer,
      router,
      solved,
      submitting,
    ],
  );

  const handleIdentify = useCallback(
    (choicePatternSlug: string) => {
      if (submitting || solved) return;
      const timeSeconds = startedAtRef.current
        ? Math.floor((Date.now() - startedAtRef.current) / 1000)
        : elapsed;
      setSubmitting(true);
      setError(null);
      const attemptToken = crypto.randomUUID();
      void (async () => {
        try {
          const result = await submitCheckmateIdentifyAction({
            patternSlug: exercise.patternSlug,
            exerciseId: exercise.id,
            attemptToken,
            choicePatternSlug,
            timeSeconds,
          });
          if (!result.ok) {
            setError(result.error);
            setSubmitting(false);
            return;
          }
          const data = result.data;
          if (!data) {
            setError("The server did not return feedback for this answer.");
            setSubmitting(false);
            return;
          }
          setFeedback(data);
          if (data.correct) {
            if (startedAtRef.current !== null) {
              setElapsed(
                Math.floor((Date.now() - startedAtRef.current) / 1000),
              );
              startedAtRef.current = null;
            }
            setSolved(true);
            onResult(exercise.id, true);
          } else {
            resetTimer();
            onResult(exercise.id, false);
          }
          setSubmitting(false);
          router.refresh();
        } catch (nextError) {
          setError(
            nextError instanceof Error
              ? nextError.message
              : "Could not submit your answer. Please try again.",
          );
          setSubmitting(false);
        }
      })();
    },
    [elapsed, exercise, onResult, resetTimer, router, solved, submitting],
  );

  const isIdentify = exercise.type === "identify-pattern";

  const answerChoices = isIdentify ? (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Answer choices
      </p>
      <div className="space-y-1">
        {exercise.options?.map((option) => (
          <button
            key={option.patternSlug}
            type="button"
            disabled={submitting || solved}
            onClick={() => handleIdentify(option.patternSlug)}
            className={cn(
              "w-full rounded-lg border border-border/70 px-2.5 py-2 text-left text-xs transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60",
            )}
          >
            {option.name}
          </button>
        ))}
      </div>
      <p className="text-[0.65rem] leading-relaxed text-muted-foreground">
        There is one correct pattern for this position. A wrong choice can be
        retried without losing your attempt history.
      </p>
    </div>
  ) : null;

  const hintsPanel = (
    <div className="space-y-3">
      {feedback ? (
        <div
          className={cn(
            "space-y-1 rounded-lg border p-2.5 text-xs",
            feedback.correct
              ? "border-success/35 bg-success-soft/40"
              : "border-destructive/35 bg-destructive/5",
          )}
        >
          <p className="flex items-center gap-1.5 font-medium">
            {feedback.correct ? (
              <CheckCircle2 className="size-3.5 text-success" aria-hidden="true" />
            ) : (
              <XCircle className="size-3.5 text-destructive" aria-hidden="true" />
            )}
            {feedback.message}
          </p>
          {feedback.explanation ? (
            <p className="leading-relaxed text-muted-foreground">
              {feedback.explanation}
            </p>
          ) : null}
          {solved && feedback.solutionSan?.length ? (
            <p className="font-mono text-[0.68rem] text-foreground">
              {feedback.solutionSan.join(" ")}
            </p>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-lg border border-destructive/35 bg-destructive/5 p-2.5 text-xs text-destructive">
          {error}
        </p>
      ) : null}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Hints
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[0.68rem]"
            disabled={solved || hintsShown >= exercise.hints.length}
            onClick={() =>
              setHintsShown((value) =>
                Math.min(exercise.hints.length, value + 1),
              )
            }
          >
            <Lightbulb className="size-3" aria-hidden="true" />
            {hintsShown >= exercise.hints.length
              ? "All hints shown"
              : `Show hint (${hintsShown}/${exercise.hints.length})`}
          </Button>
        </div>
        {hintsShown > 0 ? (
          <ul className="space-y-1.5">
            {exercise.hints.slice(0, hintsShown).map((hint, index) => (
              <li
                key={index}
                className="rounded-lg border border-border/70 bg-muted/20 p-2 text-xs leading-relaxed"
              >
                {hint}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.68rem] text-muted-foreground">
            Try the exercise first, then reveal hints if you need a nudge.
          </p>
        )}
      </div>
      {exercise.type === "attacking-sacrifice" ? (
        <p className="rounded-lg border border-highlight/30 bg-highlight-soft/40 p-2 text-xs leading-relaxed">
          Attacking sacrifice motif: the goal is the attacking idea, not a
          guaranteed checkmate.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleReset}
          disabled={submitting}
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Reset exercise
        </Button>
        {solved && nextExercise ? (
          <Button
            type="button"
            size="sm"
            onClick={() => onNext(nextExercise.id)}
          >
            Next exercise
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Button>
        ) : null}
        {solved && !nextExercise ? (
          <Button asChild size="sm" variant="outline">
            <Link href="/learn/checkmate-patterns">
              Back to academy
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </div>
      <div className="space-y-1 border-t border-border pt-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <ListChecks className="size-3.5" aria-hidden="true" />
          Exercise queue
        </p>
        {queueContent}
      </div>
    </div>
  );

  const sidePanel = (
    <div className="space-y-4 text-sm">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline" className="text-[0.65rem]">
            {CHECKMATE_EXERCISE_TYPE_LABELS[exercise.type]}
          </Badge>
          <Badge variant="outline" className="text-[0.65rem]">
            {DIFFICULTY_LABELS[exercise.difficulty]}
          </Badge>
        </div>
        <p className="text-xs font-medium">{exercise.patternName}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {exercise.prompt}
        </p>
      </div>
      {answerChoices}
      {hintsPanel}
    </div>
  );

  const instruction =
    isIdentify ? (
      <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-1.5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <Badge variant="secondary" className="shrink-0 text-[0.65rem]">
            <Sparkles className="mr-1 size-3" aria-hidden="true" />
            Identify pattern
          </Badge>
          <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
            <Clock className="size-3.5" aria-hidden="true" />
            {formatElapsed(elapsed)}
          </span>
        </div>
        <p
          role={error || feedback?.correct === false ? "alert" : "status"}
          className={cn(
            "line-clamp-1 text-[0.68rem] font-medium",
            error || feedback?.correct === false
              ? "text-destructive"
              : feedback?.correct
                ? "text-success"
                : "text-muted-foreground",
          )}
        >
          {error ??
            (submitting
              ? "Checking your answer…"
              : feedback
                ? feedback.message
                : "Choose the pattern that best matches the position.")}
        </p>
        <select
          aria-label={exercise.prompt}
          value=""
          disabled={submitting || solved}
          onChange={(event) => {
            const selected = event.target.value;
            if (selected) void handleIdentify(selected);
          }}
          className="h-8 w-full rounded-lg border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
        >
          <option value="">Choose a pattern…</option>
          {exercise.options?.map((option) => (
            <option key={option.patternSlug} value={option.patternSlug}>
              {option.name}
            </option>
          ))}
        </select>
      </div>
    ) : (
      <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Badge variant="secondary" className="shrink-0 text-[0.65rem]">
              <Target className="mr-1 size-3" aria-hidden="true" />
              Find the move
            </Badge>
            <p className="truncate text-sm font-semibold">
              {exercise.patternName}
            </p>
          </div>
          <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
            <Clock className="size-3.5" aria-hidden="true" />
            {formatElapsed(elapsed)}
          </span>
        </div>
        <p className="line-clamp-2 text-xs leading-relaxed text-foreground/90">
          {exercise.prompt}
        </p>
        <p
          role={error || feedback?.correct === false ? "alert" : "status"}
          className={cn(
            "line-clamp-1 text-[0.68rem] font-medium",
            error || feedback?.correct === false
              ? "text-destructive"
              : feedback?.correct
                ? "text-success"
                : "text-muted-foreground",
          )}
        >
          {error ??
            (submitting
              ? "Checking your move against the verified line…"
              : feedback
                ? feedback.message
                : `Play ${exercise.userSide === "WHITE" ? "White" : "Black"} to move.`)}
        </p>
      </div>
    );

  const panels = [
    {
      id: "queue",
      label: "Exercise queue",
      description: "Filter and choose another exercise",
      icon: <ListChecks className="size-4" aria-hidden="true" />,
      content: queueContent,
    },
    {
      id: "guide",
      label: "Hints & feedback",
      description: "Hints, explanation, and reset",
      icon: <Lightbulb className="size-4" aria-hidden="true" />,
      content: hintsPanel,
    },
  ];

  return (
    <UniversalChessWorkspace
      fen={fen}
      orientation={orientationState.orientation}
      onFlip={orientationState.flip}
      isManualOrientation={orientationState.isManual}
      onReturnToAutoOrientation={orientationState.resetToAuto}
      onMove={isIdentify ? undefined : handleMove}
      interactive={!isIdentify && !solved && !submitting}
      lastMove={lastMove}
      showEvaluationBar={false}
      instruction={instruction}
      topBar={
        <div className="flex min-w-0 items-center gap-2">
          <Button
            asChild
            variant="ghost"
            size="icon-sm"
            className="shrink-0 rounded-xl"
            title="Back to Checkmate Academy"
          >
            <Link href="/learn/checkmate-patterns" aria-label="Back to Checkmate Academy">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
          </Button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">Checkmate Practice</p>
            <p className="truncate text-[0.68rem] text-muted-foreground">
              {solvedCount} solved · {attemptedCount} attempted · {accuracy}%
              accuracy
            </p>
          </div>
        </div>
      }
      topBarActions={
        <>
          <VoiceCoachControl
            narrationText={exerciseIntro.text}
            context={exerciseIntro.context}
          />
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-8 rounded-xl px-2"
            title={
              isIdentify && !solved
                ? "Back to Checkmate Academy"
                : "Open pattern lesson"
            }
          >
            <Link
              href={
                isIdentify && !solved
                  ? "/learn/checkmate-patterns"
                  : `/learn/checkmate-patterns/${exercise.patternSlug}`
              }
            >
              <BookOpen className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {isIdentify && !solved ? "Academy" : "Lesson"}
              </span>
            </Link>
          </Button>
        </>
      }
      controls={{
        onReset: handleReset,
        resetLabel: "Reset exercise",
      }}
      sidePanel={sidePanel}
      sidePanelTitle={
        <div className="space-y-0.5">
          <p className="text-sm font-semibold">Current exercise</p>
          <p className="text-xs text-muted-foreground">
            {CHECKMATE_EXERCISE_TYPE_LABELS[exercise.type]}
          </p>
        </div>
      }
      panels={panels}
      menuTitle="Practice tools"
    />
  );
}
