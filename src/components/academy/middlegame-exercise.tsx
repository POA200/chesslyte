"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Chess } from "chess.js";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  Lightbulb,
  Play,
  RotateCcw,
  Target,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EnginePanel } from "@/components/analysis/engine-panel";
import { MasteryDots } from "@/components/academy/mastery-dots";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { VoiceCoachControl } from "@/components/voice/voice-coach-control";
import { useVoiceNarration } from "@/components/voice/use-voice-narration";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
import { usePositionAnalysis } from "@/hooks/use-position-analysis";
import { useStockfish } from "@/hooks/use-stockfish";
import {
  getStatusForFen,
  parseUciMove,
  promotionToSymbol,
  sideToMoveFromFen,
  type MoveInput,
} from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import {
  ACADEMY_EVALUATION_LABELS,
  ACADEMY_EVALUATION_NOTES,
  ACADEMY_MASTERY_DESCRIPTION,
  type AcademyBestMoveExercise,
  type AcademyBestMoveFeedback,
  type AcademyCandidateVerdict,
  type AcademyProgressSummary,
} from "@/modules/academy/types";
import { academyAccuracy, masteryLabel } from "@/modules/academy/progress";
import { toWhitePerspective } from "@/modules/engine/evaluation";
import type { EngineScore } from "@/modules/engine/types";
import { submitAcademyBestMoveAction } from "@/server/actions/academy";
import {
  buildAcademyBestMoveFeedbackNarration,
  buildAcademyExerciseIntroNarration,
} from "@/modules/voice-coach/narration";
import { cn } from "@/lib/utils";

const DESKTOP_ANALYSIS = { depth: 12, movetimeMs: 800, multiPV: 3, skillLevel: 20 };
const MOBILE_ANALYSIS = { depth: 8, movetimeMs: 500, multiPV: 2, skillLevel: 20 };

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

const VERDICT_STYLES: Record<AcademyCandidateVerdict, string> = {
  best: "border-success/30 bg-success-soft text-success",
  playable:
    "border-highlight/35 bg-highlight-soft text-highlight-foreground dark:text-highlight",
  inferior: "border-destructive/30 bg-destructive/10 text-destructive",
};

const VERDICT_LABELS: Record<AcademyCandidateVerdict, string> = {
  best: "Best",
  playable: "Playable",
  inferior: "Inferior",
};

export interface MiddlegameExerciseProps {
  lessonId: string;
  lessonSlug: string;
  lessonTitle: string;
  exercise: AcademyBestMoveExercise;
  initialProgress: AcademyProgressSummary;
  nextLesson: { slug: string; title: string } | null;
}

export function MiddlegameExercise({
  lessonId,
  lessonSlug,
  lessonTitle,
  exercise,
  initialProgress,
  nextLesson,
}: MiddlegameExerciseProps) {
  const router = useRouter();
  const [fen, setFen] = useState(exercise.fen);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(
    null,
  );
  const [feedback, setFeedback] = useState<AcademyBestMoveFeedback | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [boardLocked, setBoardLocked] = useState(false);
  const [progress, setProgress] =
    useState<AcademyProgressSummary>(initialProgress);
  const [hintsShown, setHintsShown] = useState(0);
  const [showCandidates, setShowCandidates] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const [showEngine, setShowEngine] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [attemptKey, setAttemptKey] = useState(0);
  const startedAtRef = useRef<number | null>(null);
  const lastFeedbackRef = useRef<AcademyBestMoveFeedback | null>(null);
  const previousHintsRef = useRef(0);
  const [analysisSettings] = useState<typeof DESKTOP_ANALYSIS>(() => {
    if (typeof window === "undefined") return DESKTOP_ANALYSIS;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const narrow = window.innerWidth < 768;
    const lowCores = (navigator.hardwareConcurrency ?? 8) <= 4;
    return coarse || narrow || lowCores ? MOBILE_ANALYSIS : DESKTOP_ANALYSIS;
  });
  const [selectedLineState, setSelectedLineState] = useState({
    line: 1,
    fen: exercise.fen,
  });

  const exerciseIntro = useMemo(
    () => buildAcademyExerciseIntroNarration(exercise),
    [exercise],
  );
  const voice = useVoiceNarration(exerciseIntro.text, {
    key: `academy-exercise:${lessonId}:${exercise.fen}:${attemptKey}`,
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
    const cue = buildAcademyBestMoveFeedbackNarration(feedback);
    speak(cue.text, { context: cue.context });
  }, [feedback, speak]);

  useEffect(() => {
    if (hintsShown > previousHintsRef.current) {
      const hint = exercise.hints[hintsShown - 1];
      if (hint) speak(`Hint: ${hint}`, { context: "solving" });
    }
    previousHintsRef.current = hintsShown;
  }, [exercise.hints, hintsShown, speak]);

  const orientationState = useBoardOrientation(
    sideToMoveFromFen(exercise.fen),
  );
  const stockfish = useStockfish({ autoInit: false });
  const initEngine = stockfish.init;
  const status = useMemo(() => getStatusForFen(fen), [fen]);
  const terminalOutcome: "white" | "black" | "draw" | null = status.isGameOver
    ? status.isCheckmate
      ? status.winner
      : "draw"
    : null;
  const terminalLabel =
    terminalOutcome === "white"
      ? "1-0"
      : terminalOutcome === "black"
        ? "0-1"
        : terminalOutcome === "draw"
          ? "½-½"
          : null;

  const positionAnalysis = usePositionAnalysis({
    fen,
    autoAnalyze: showEngine && !status.isGameOver,
    engineStatus: stockfish.status,
    analyze: stockfish.analyze,
    settings: analysisSettings,
  });

  const activeSnapshot =
    positionAnalysis.snapshot?.fen === fen ? positionAnalysis.snapshot : null;
  const activeResult =
    positionAnalysis.result?.fen === fen ? positionAnalysis.result : null;

  const evaluationScore = useMemo<EngineScore | null>(() => {
    if (!activeSnapshot) return null;
    const line =
      activeSnapshot.lines.find((item) => item.multipv === 1) ??
      activeSnapshot.lines[0];
    if (!line) return null;
    return toWhitePerspective(line.score, activeSnapshot.sideToMove);
  }, [activeSnapshot]);

  const bestMoveUci = useMemo(() => {
    if (activeResult?.bestMove) return activeResult.bestMove;
    return (
      activeSnapshot?.lines.find((line) => line.multipv === 1)?.pv[0] ??
      activeSnapshot?.lines[0]?.pv[0] ??
      null
    );
  }, [activeResult, activeSnapshot]);

  const selectedLine =
    selectedLineState.fen === fen ? selectedLineState.line : 1;
  const handleSelectLine = useCallback(
    (multipv: number) => setSelectedLineState({ line: multipv, fen }),
    [fen],
  );

  const annotations = useMemo(() => {
    if (!showEngine || !activeSnapshot || activeSnapshot.lines.length === 0) {
      return null;
    }
    const line =
      activeSnapshot.lines.find((item) => item.multipv === selectedLine) ??
      activeSnapshot.lines[0];
    const uci = line?.pv[0];
    if (!uci) return null;
    const parsed = parseUciMove(uci);
    if (!parsed) return null;
    return {
      arrows: [
        {
          from: parsed.from,
          to: parsed.to,
          color: "#2563eb",
        },
      ],
    };
  }, [activeSnapshot, selectedLine, showEngine]);

  useEffect(() => {
    if (showEngine) void initEngine();
  }, [initEngine, showEngine]);

  useEffect(() => {
    if (startedAtRef.current === null) startedAtRef.current = Date.now();
    const id = setInterval(() => {
      if (startedAtRef.current !== null) {
        setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }
    }, 500);
    return () => clearInterval(id);
  }, [attemptKey]);

  const handleMove = useCallback(
    (input: MoveInput): boolean => {
      if (boardLocked || submitting) return false;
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
      const fenAfter = chess.fen();
      const timeSeconds = startedAtRef.current
        ? Math.floor((Date.now() - startedAtRef.current) / 1000)
        : 0;
      startedAtRef.current = null;
      setElapsed(timeSeconds);
      setFen(fenAfter);
      setLastMove({ from: move.from as Square, to: move.to as Square });
      setBoardLocked(true);
      setSubmitting(true);
      setError(null);
      setShowCandidates(true);
      setShowEngine(true);

      const attemptToken = crypto.randomUUID();
      void (async () => {
        try {
          const result = await submitAcademyBestMoveAction({
            lessonId,
            attemptToken,
            move: uci,
            timeSeconds,
          });
          if (!result.ok) {
            setError(result.error);
            setSubmitting(false);
            setBoardLocked(false);
            return;
          }
          const data = result.data;
          if (!data) {
            setError("The server did not return feedback for this move.");
            setSubmitting(false);
            setBoardLocked(false);
            return;
          }
          setFeedback(data);
          setProgress(data.progress);
          setFen(data.fenAfter);
          setSubmitting(false);
          router.refresh();
        } catch (nextError) {
          setError(
            nextError instanceof Error
              ? nextError.message
              : "Could not submit your move. Please try again.",
          );
          setSubmitting(false);
          setBoardLocked(false);
        }
      })();
      return true;
    },
    [boardLocked, submitting, fen, lessonId, router],
  );

  const handleReset = () => {
    stopVoice();
    startedAtRef.current = Date.now();
    setElapsed(0);
    setFen(exercise.fen);
    setLastMove(null);
    setFeedback(null);
    setError(null);
    setSubmitting(false);
    setBoardLocked(false);
    setHintsShown(0);
    setShowCandidates(false);
    setShowEngine(false);
    setAttemptKey((value) => value + 1);
  };

  const handlePlayEngineMove = (uci: string) => {
    if (boardLocked || submitting) return;
    const input = parseUciMove(uci);
    if (input) handleMove(input);
  };

  const acceptedSet = new Set(
    feedback?.acceptedMoves.map((item) => item.san) ?? exercise.acceptedMoves,
  );
  const playedCandidate = feedback?.playedSan;

  const instruction = (
    <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Badge variant="secondary" className="shrink-0 text-[0.65rem]">
            <Target className="mr-1 size-3" aria-hidden="true" />
            Best move
          </Badge>
          <p className="truncate text-sm font-semibold">{exercise.objective}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
          <Clock className="size-3.5" aria-hidden="true" />
          {formatElapsed(elapsed)}
        </div>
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
            ? "Checking your move against the lesson plan…"
            : feedback
              ? feedback.message
              : `${ACADEMY_EVALUATION_LABELS[exercise.evaluationKind]} · Play the move that best fits the plan.`)}
      </p>
    </div>
  );

  const progressPanel = (
    <div className="space-y-3 text-sm">
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-2.5">
        <span className="text-sm font-medium">Mastery</span>
        <MasteryDots mastery={progress.mastery} showLabel />
      </div>
      <p className="text-xs text-muted-foreground">
        Mastery {masteryLabel(progress.mastery)} ({progress.mastery}/5)
      </p>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-lg border border-border/70 p-2.5">
          <dt className="text-xs text-muted-foreground">Attempts</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{progress.attempts}</dd>
        </div>
        <div className="rounded-lg border border-border/70 p-2.5">
          <dt className="text-xs text-muted-foreground">Correct</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{progress.correct}</dd>
        </div>
        <div className="rounded-lg border border-border/70 p-2.5">
          <dt className="text-xs text-muted-foreground">Accuracy</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">
            {progress.attempts > 0 ? `${academyAccuracy(progress)}%` : "—"}
          </dd>
        </div>
        <div className="rounded-lg border border-border/70 p-2.5">
          <dt className="text-xs text-muted-foreground">Best time</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">
            {progress.bestTimeSeconds !== null ? `${progress.bestTimeSeconds}s` : "—"}
          </dd>
        </div>
      </dl>
      <p className="text-[0.68rem] leading-relaxed text-muted-foreground">
        {ACADEMY_MASTERY_DESCRIPTION}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={handleReset}>
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Reset position
        </Button>
        {feedback?.correct ? (
          nextLesson ? (
            <Button asChild size="sm">
              <Link href={`/learn/middlegame/${nextLesson.slug}`}>
                Next lesson
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <Button asChild size="sm">
              <Link href="/learn/middlegame">Back to Academy</Link>
            </Button>
          )
        ) : null}
      </div>
    </div>
  );

  const candidatesList = (
    <ul className="space-y-2">
      {exercise.candidateMoves.map((candidate) => {
        const accepted = acceptedSet.has(candidate.san);
        const played = playedCandidate === candidate.san;
        return (
          <li
            key={candidate.san}
            className={cn(
              "rounded-lg border p-2.5",
              played ? "border-primary/50 bg-primary/5" : "border-border/70",
            )}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-sm font-semibold">
                {candidate.san}
              </span>
              <Badge
                variant="outline"
                className={cn(
                  "rounded-full px-1.5 py-0 text-[0.62rem]",
                  VERDICT_STYLES[candidate.verdict],
                )}
              >
                {VERDICT_LABELS[candidate.verdict]}
              </Badge>
              {accepted ? (
                <Badge variant="outline" className="text-[0.62rem]">
                  Accepted
                </Badge>
              ) : null}
              {played ? (
                <Badge variant="outline" className="text-[0.62rem]">
                  Your move
                </Badge>
              ) : null}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {candidate.explanation}
            </p>
          </li>
        );
      })}
    </ul>
  );

  const feedbackPanel = feedback ? (
    <div className="space-y-3 text-sm">
      <div
        className={cn(
          "space-y-1 rounded-lg border p-2.5",
          feedback.correct
            ? "border-success/35 bg-success-soft/40"
            : "border-destructive/35 bg-destructive/5",
        )}
      >
        <p className="flex items-center gap-2 font-medium">
          {feedback.correct ? (
            <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
          ) : (
            <XCircle className="size-4 text-destructive" aria-hidden="true" />
          )}
          {feedback.correct
            ? `Correct — ${feedback.playedSan} fits the plan`
            : `Not the plan — you played ${feedback.playedSan}`}
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {feedback.message}
          {feedback.duplicate ? " (Duplicate submission ignored.)" : ""}
        </p>
      </div>
      <p className="leading-relaxed">{feedback.explanation}</p>
      <div className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Accepted move{feedback.acceptedMoves.length === 1 ? "" : "s"}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {feedback.acceptedMoves.map((item) => (
            <Badge key={item.uci} variant="default" className="font-mono">
              {item.san}
            </Badge>
          ))}
        </div>
      </div>
      <div className="space-y-2 border-t border-border pt-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Candidate move comparison
        </p>
        {candidatesList}
      </div>
      <div className="space-y-1.5 border-t border-border pt-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Strategic plan
        </p>
        <ul className="space-y-1.5">
          {exercise.planPoints.map((point, index) => (
            <li key={index} className="flex items-start gap-2 text-xs leading-relaxed">
              <span className="mt-[0.38rem] size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  ) : null;

  const hintsPanel = (
    <div className="space-y-3 text-sm">
      <p className="text-xs leading-relaxed text-muted-foreground">
        {ACADEMY_EVALUATION_NOTES[exercise.evaluationKind]}
      </p>
      {hintsShown > 0 ? (
        <ul className="space-y-2">
          {exercise.hints.slice(0, hintsShown).map((hint, index) => (
            <li
              key={index}
              className="rounded-lg border border-border/70 bg-muted/20 p-2.5 text-xs leading-relaxed"
            >
              {hint}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">
          Try the position first; reveal hints one at a time if you need a nudge.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={hintsShown >= exercise.hints.length}
          onClick={() =>
            setHintsShown((value) => Math.min(exercise.hints.length, value + 1))
          }
        >
          <Lightbulb className="size-3.5" aria-hidden="true" />
          {hintsShown >= exercise.hints.length
            ? "All hints shown"
            : `Show hint (${hintsShown + 1}/${exercise.hints.length})`}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => setShowPlan((value) => !value)}
        >
          {showPlan ? "Hide strategic plan" : "Show strategic plan"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setShowCandidates((value) => !value)}
        >
          <Eye className="size-3.5" aria-hidden="true" />
          {showCandidates ? "Hide candidates" : "Reveal candidates"}
        </Button>
      </div>
      {showPlan ? (
        <ul className="space-y-1.5">
          {exercise.planPoints.map((point, index) => (
            <li key={index} className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
              <span className="mt-[0.38rem] size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {showCandidates ? (
        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Candidate moves
          </p>
          {candidatesList}
        </div>
      ) : null}
    </div>
  );

  const enginePanel = showEngine ? (
    <EnginePanel
      status={stockfish.status}
      info={stockfish.info}
      error={stockfish.error ?? positionAnalysis.error}
      snapshot={activeSnapshot}
      isAnalyzing={positionAnalysis.isAnalyzing}
      fen={fen}
      bestMoveUci={bestMoveUci}
      selectedLine={selectedLine}
      onSelectLine={handleSelectLine}
      onPlayMove={handlePlayEngineMove}
      onRetry={() => {
        void stockfish.retry();
      }}
      onStop={positionAnalysis.stopAnalysis}
      disabled={boardLocked || submitting}
      gameOverLabel={terminalOutcome ? status.label : null}
    />
  ) : (
    <div className="space-y-2">
      <p className="text-xs leading-relaxed text-muted-foreground">
        Engine analysis is optional while you think. It reveals the best move,
        evaluation, and candidate variations without freezing the board.
      </p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="w-full"
        onClick={() => setShowEngine(true)}
      >
        <Play className="size-3.5" aria-hidden="true" />
        Show engine analysis
      </Button>
      <p className="text-[0.68rem] text-muted-foreground">
        For a fair solve, play your move first; the engine panel opens
        automatically with your feedback.
      </p>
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
      interactive={!boardLocked && !submitting}
      lastMove={lastMove}
      annotations={annotations}
      evaluation={{
        score: showEngine ? evaluationScore : null,
        isAnalyzing: showEngine && positionAnalysis.isAnalyzing,
        engineLoading: showEngine && stockfish.status === "loading",
        engineUnavailable: !showEngine || stockfish.status === "error",
        unavailableLabel: showEngine ? undefined : "Hidden",
        terminalLabel,
        terminalOutcome,
      }}
      instruction={instruction}
      topBar={
        <div className="flex min-w-0 items-center gap-2">
          <Button
            asChild
            variant="ghost"
            size="icon-sm"
            className="shrink-0 rounded-xl"
            title="Back to lesson"
          >
            <Link
              href={`/learn/middlegame/${lessonSlug}`}
              aria-label="Back to lesson"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
          </Button>
          <p className="truncate text-sm font-semibold">
            Exercise · {lessonTitle}
          </p>
        </div>
      }
      topBarActions={
        <>
          <VoiceCoachControl
            narrationText={exerciseIntro.text}
            context={exerciseIntro.context}
          />
          <Button asChild size="sm" variant="outline" className="h-9 rounded-xl">
            <Link href={`/learn/middlegame/${lessonSlug}`}>
              <span className="hidden sm:inline">Lesson</span>
              <ArrowRight className="size-3.5 sm:hidden" aria-hidden="true" />
            </Link>
          </Button>
        </>
      }
      controls={{
        onReset: handleReset,
        resetLabel: "Reset position",
      }}
      sidePanel={progressPanel}
      sidePanelTitle="Exercise workspace"
      panels={[
        {
          id: "feedback",
          label: "Feedback & candidates",
          description: "Your result, accepted moves, and candidate comparison",
          content: feedbackPanel ?? (
            <p className="text-xs text-muted-foreground">
              Play your move on the board to get feedback and compare candidate
              moves.
            </p>
          ),
        },
        {
          id: "hints",
          label: "Hints & plan",
          description: "Reveal hints, the strategic plan, or candidates",
          icon: <Lightbulb className="size-4" aria-hidden="true" />,
          content: hintsPanel,
        },
        {
          id: "engine",
          label: "Engine analysis",
          description: "Stockfish reference analysis",
          content: enginePanel,
        },
        {
          id: "progress",
          label: "Progress",
          description: "Mastery, attempts, and accuracy",
          content: progressPanel,
        },
      ]}
      menuTitle={`Exercise · ${lessonTitle}`}
    />
  );
}
