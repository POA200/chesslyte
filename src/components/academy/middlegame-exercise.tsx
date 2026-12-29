"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Chess } from "chess.js";
import {
  AlertTriangle,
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EnginePanel } from "@/components/analysis/engine-panel";
import { EvaluationBar } from "@/components/analysis/evaluation-bar";
import { BoardControls } from "@/components/chess/board-controls";
import { BOARD_THEMES } from "@/components/chess/board-theme";
import { ChessBoardView } from "@/components/chess/chess-board-view";
import { MasteryDots } from "@/components/academy/mastery-dots";
import { usePositionAnalysis } from "@/hooks/use-position-analysis";
import { useStockfish } from "@/hooks/use-stockfish";
import {
  getStatusForFen,
  parseUciMove,
  promotionToSymbol,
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
import { cn } from "@/lib/utils";

const DESKTOP_ANALYSIS = {
  depth: 12,
  movetimeMs: 800,
  multiPV: 3,
  skillLevel: 20,
};

const MOBILE_ANALYSIS = {
  depth: 8,
  movetimeMs: 500,
  multiPV: 2,
  skillLevel: 20,
};

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

const VERDICT_STYLES: Record<AcademyCandidateVerdict, string> = {
  best: "border-success/30 bg-success-soft text-success",
  playable: "border-highlight/35 bg-highlight-soft text-highlight-foreground dark:text-highlight",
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
  const [feedback, setFeedback] = useState<AcademyBestMoveFeedback | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [boardLocked, setBoardLocked] = useState(false);
  const [progress, setProgress] =
    useState<AcademyProgressSummary>(initialProgress);
  const [hintsShown, setHintsShown] = useState(0);
  const [showCandidates, setShowCandidates] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const [showEngine, setShowEngine] = useState(false);
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const [elapsed, setElapsed] = useState(0);
  const [attemptKey, setAttemptKey] = useState(0);
  const startedAtRef = useRef<number | null>(null);
  const [analysisSettings, setAnalysisSettings] = useState(DESKTOP_ANALYSIS);
  const [selectedLineState, setSelectedLineState] = useState<{
    line: number;
    fen: string;
  }>({ line: 1, fen: exercise.fen });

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

  const arrows = useMemo(() => {
    if (!showEngine || !activeSnapshot || activeSnapshot.lines.length === 0) {
      return undefined;
    }
    const line =
      activeSnapshot.lines.find((item) => item.multipv === selectedLine) ??
      activeSnapshot.lines[0];
    const uci = line?.pv[0];
    if (!uci) return undefined;
    const parsed = parseUciMove(uci);
    if (!parsed) return undefined;
    return [
      {
        startSquare: parsed.from,
        endSquare: parsed.to,
        color: BOARD_THEMES.forest.arrow,
      },
    ];
  }, [activeSnapshot, selectedLine, showEngine]);

  useEffect(() => {
    if (showEngine) void initEngine();
  }, [initEngine, showEngine]);

  useEffect(() => {
    const maybeDefault = () => {
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      const narrow = window.innerWidth < 768;
      const lowCores = (navigator.hardwareConcurrency ?? 8) <= 4;
      if (coarse || narrow || lowCores) {
        setAnalysisSettings(MOBILE_ANALYSIS);
      }
    };
    maybeDefault();
  }, []);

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
            return;
          }
          const data = result.data;
          if (!data) {
            setError("The server did not return feedback for this move.");
            setSubmitting(false);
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
        }
      })();
      return true;
    },
    [boardLocked, submitting, fen, lessonId, router],
  );

  const handleReset = () => {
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
    feedback?.acceptedMoves.map((item) => item.san) ??
      exercise.acceptedMoves,
  );
  const playedCandidate = feedback?.playedSan;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/learn/middlegame/${lessonSlug}`}
          className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to lesson
        </Link>
        <Badge variant="outline">{lessonTitle}</Badge>
        <Badge variant="outline">
          {ACADEMY_EVALUATION_LABELS[exercise.evaluationKind]}
        </Badge>
      </div>

      <Card size="sm" className="border-primary/25 bg-primary/5 shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Target className="size-4 text-primary" aria-hidden="true" />
            Your task
          </CardTitle>
          <CardDescription>{exercise.prompt}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm font-medium text-foreground">{exercise.objective}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {ACADEMY_EVALUATION_NOTES[exercise.evaluationKind]}
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <div className="min-w-0 space-y-4">
          <div className="flex items-stretch gap-3 sm:gap-4">
            <EvaluationBar
              score={showEngine ? evaluationScore : null}
              orientation={orientation}
              isAnalyzing={showEngine && positionAnalysis.isAnalyzing}
              terminalLabel={terminalLabel}
              terminalOutcome={terminalOutcome}
              className="py-0.5"
            />
            <div className="mx-auto min-w-0 max-w-[44rem] flex-1">
              <ChessBoardView
                fen={fen}
                orientation={orientation}
                onMove={handleMove}
                interactive={!boardLocked && !submitting}
                lastMove={lastMove}
                arrows={arrows}
                boardTheme="forest"
                showAnimations
              />
            </div>
          </div>

          <div className="mx-auto flex w-full max-w-[44rem] flex-wrap items-center gap-2">
            <BoardControls
              orientation={orientation}
              onFlip={() =>
                setOrientation((value) =>
                  value === "white" ? "black" : "white",
                )
              }
              onReset={handleReset}
              className="flex-1"
            />
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium tabular-nums text-muted-foreground">
              <Clock className="size-3.5" aria-hidden="true" />
              {formatElapsed(elapsed)}
            </div>
          </div>

          {error ? (
            <div
              role="alert"
              className="mx-auto flex w-full max-w-[44rem] items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <div className="space-y-1">
                <p>{error}</p>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={handleReset}
                >
                  Reset and try again
                </Button>
              </div>
            </div>
          ) : null}

          {submitting ? (
            <div
              aria-live="polite"
              className="mx-auto w-full max-w-[44rem] rounded-xl border border-border bg-card p-3 text-sm text-muted-foreground"
            >
              Checking your move against the lesson plan…
            </div>
          ) : null}

          {feedback ? (
            <Card
              size="sm"
              className={cn(
                "mx-auto w-full max-w-[44rem] shadow-none",
                feedback.correct
                  ? "border-success/35"
                  : "border-destructive/35",
              )}
            >
              <CardHeader>
                <div className="flex items-start gap-2.5">
                  {feedback.correct ? (
                    <CheckCircle2
                      className="mt-0.5 size-5 shrink-0 text-success"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle
                      className="mt-0.5 size-5 shrink-0 text-destructive"
                      aria-hidden="true"
                    />
                  )}
                  <div className="space-y-1">
                    <CardTitle className="text-base">
                      {feedback.correct
                        ? `Correct — ${feedback.playedSan} fits the plan`
                        : `Not the lesson plan — you played ${feedback.playedSan}`}
                    </CardTitle>
                    <CardDescription aria-live="polite">
                      {feedback.message}
                      {feedback.duplicate ? " (Duplicate submission ignored.)" : ""}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm leading-relaxed text-foreground">
                  {feedback.explanation}
                </p>

                <div className="space-y-2">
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
                  <ul className="space-y-2">
                    {exercise.candidateMoves.map((candidate) => {
                      const accepted = acceptedSet.has(candidate.san);
                      const played = playedCandidate === candidate.san;
                      return (
                        <li
                          key={candidate.san}
                          className={cn(
                            "rounded-lg border p-2.5",
                            played
                              ? "border-primary/50 bg-primary/5"
                              : "border-border/70",
                          )}
                        >
                          <div className="flex flex-wrap items-center gap-2">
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
                </div>

                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Strategic plan
                  </p>
                  <ul className="space-y-1.5">
                    {exercise.planPoints.map((point, index) => (
                      <li
                        key={index}
                        className="flex items-start gap-2 text-sm leading-relaxed"
                      >
                        <span
                          className="mt-[0.45rem] size-1.5 shrink-0 rounded-full bg-primary/60"
                          aria-hidden="true"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={handleReset} variant="outline">
                    <RotateCcw className="size-4" aria-hidden="true" />
                    {feedback.correct ? "Try again for mastery" : "Try again"}
                  </Button>
                  {feedback.correct && nextLesson ? (
                    <Button asChild>
                      <Link href={`/learn/middlegame/${nextLesson.slug}`}>
                        Next lesson: {nextLesson.title}
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  ) : null}
                  {feedback.correct && !nextLesson ? (
                    <Button asChild>
                      <Link href="/learn/middlegame">Back to Middlegame Academy</Link>
                    </Button>
                  ) : null}
                  <Button asChild variant="ghost">
                    <Link href={`/learn/middlegame/${lessonSlug}`}>
                      Read the lesson
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <Card size="sm" className="mx-auto w-full max-w-[44rem] shadow-none">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-base">Review candidate moves</CardTitle>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => setShowCandidates((value) => !value)}
                >
                  <Eye className="size-3.5" aria-hidden="true" />
                  {showCandidates ? "Hide candidates" : "Reveal candidates"}
                </Button>
              </div>
              <CardDescription>
                Compare the plausible moves and understand why the accepted
                choice is strongest for this lesson&apos;s criteria.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {showCandidates || feedback ? (
                <ul className="space-y-2">
                  {exercise.candidateMoves.map((candidate) => (
                    <li
                      key={candidate.san}
                      className="rounded-lg border border-border/70 p-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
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
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                        {candidate.explanation}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Reveal the candidate list to study the alternatives, or play a
                  move on the board to receive feedback first.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <aside className="min-w-0 space-y-4">
          <Card size="sm" className="shadow-none">
            <CardHeader>
              <CardTitle className="text-base">Your progress</CardTitle>
              <CardDescription>
                Mastery {masteryLabel(progress.mastery)} ({progress.mastery}/5)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-2.5">
                <span className="text-sm font-medium">Mastery</span>
                <MasteryDots mastery={progress.mastery} showLabel />
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-lg border border-border/70 p-2.5">
                  <dt className="text-xs text-muted-foreground">Attempts</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {progress.attempts}
                  </dd>
                </div>
                <div className="rounded-lg border border-border/70 p-2.5">
                  <dt className="text-xs text-muted-foreground">Correct</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {progress.correct}
                  </dd>
                </div>
                <div className="rounded-lg border border-border/70 p-2.5">
                  <dt className="text-xs text-muted-foreground">Accuracy</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {progress.attempts > 0
                      ? `${academyAccuracy(progress)}%`
                      : "—"}
                  </dd>
                </div>
                <div className="rounded-lg border border-border/70 p-2.5">
                  <dt className="text-xs text-muted-foreground">Best time</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {progress.bestTimeSeconds !== null
                      ? `${progress.bestTimeSeconds}s`
                      : "—"}
                  </dd>
                </div>
              </dl>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {ACADEMY_MASTERY_DESCRIPTION}
              </p>
            </CardContent>
          </Card>

          <Card size="sm" className="shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Lightbulb className="size-4 text-primary" aria-hidden="true" />
                Hints
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {hintsShown > 0 ? (
                <ul className="space-y-2">
                  {exercise.hints.slice(0, hintsShown).map((hint, index) => (
                    <li
                      key={index}
                      className="rounded-lg border border-border/70 bg-muted/20 p-2.5 text-sm leading-relaxed"
                    >
                      {hint}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Try the position first; reveal hints one at a time if you need a
                  nudge.
                </p>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full"
                disabled={hintsShown >= exercise.hints.length}
                onClick={() =>
                  setHintsShown((value) =>
                    Math.min(exercise.hints.length, value + 1),
                  )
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
                className="w-full"
                onClick={() => setShowPlan((value) => !value)}
              >
                {showPlan ? "Hide strategic plan" : "Show strategic plan"}
              </Button>
              {showPlan ? (
                <ul className="space-y-1.5">
                  {exercise.planPoints.map((point, index) => (
                    <li
                      key={index}
                      className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"
                    >
                      <span
                        className="mt-[0.38rem] size-1.5 shrink-0 rounded-full bg-primary/60"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </CardContent>
          </Card>

          {showEngine ? (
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
            <Card size="sm" className="shadow-none">
              <CardHeader>
                <CardTitle className="text-base">Stockfish reference</CardTitle>
                <CardDescription>
                  Engine analysis is optional while you think. It reveals the best
                  move, evaluation, and candidate variations in a Web Worker
                  without freezing the board.
                </CardDescription>
              </CardHeader>
              <CardContent>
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
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  For a fair solve, play your move first; the engine panel opens
                  automatically with your feedback.
                </p>
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
