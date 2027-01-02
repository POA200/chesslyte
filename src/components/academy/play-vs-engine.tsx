"use client";

import { useUserPreferences } from "@/components/providers/user-preferences-provider";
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
  Lightbulb,
  RefreshCw,
  RotateCcw,
  Target,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EnginePanel } from "@/components/analysis/engine-panel";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { VoiceCoachControl } from "@/components/voice/voice-coach-control";
import { useVoiceNarration } from "@/components/voice/use-voice-narration";
import {
  BOARD_THEMES,
  boardThemeNameFromSetting,
} from "@/components/chess/board-theme";
import { MoveHistory, type MoveHistoryEntry } from "@/components/chess/move-history";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
import { MasteryDots } from "@/components/academy/mastery-dots";
import { academyTrackBase } from "@/components/academy/links";
import { usePositionAnalysis } from "@/hooks/use-position-analysis";
import { useStockfish } from "@/hooks/use-stockfish";
import {
  evaluateAcademyObjective,
  exerciseUserColor,
  replayAcademyMoves,
} from "@/modules/academy/chess";
import { academyAccuracy, masteryLabel } from "@/modules/academy/progress";
import {
  ACADEMY_EVALUATION_NOTES,
  ACADEMY_MASTERY_DESCRIPTION,
  ACADEMY_OBJECTIVE_LABELS,
  type AcademyEngineDrillExercise,
  type AcademyObjectiveEvaluation,
  type AcademyProgressSummary,
} from "@/modules/academy/types";
import {
  getStatusForFen,
  parseUciMove,
  promotionToSymbol,
  type MoveInput,
} from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import { toWhitePerspective } from "@/modules/engine/evaluation";
import type { EngineScore } from "@/modules/engine/types";
import {
  completeAcademyEngineDrillAction,
  recordAcademyFailureAction,
} from "@/server/actions/academy";
import {
  buildAcademyExerciseIntroNarration,
  buildEngineDrillFeedbackNarration,
} from "@/modules/voice-coach/narration";
import { cn } from "@/lib/utils";

const DESKTOP_LIVE_ANALYSIS = {
  depth: 12,
  movetimeMs: 800,
  multiPV: 2,
  skillLevel: 20,
};

const MOBILE_LIVE_ANALYSIS = {
  depth: 8,
  movetimeMs: 500,
  multiPV: 1,
  skillLevel: 20,
};

const SKILL_OPTIONS = [
  { value: 0, label: "Beginner (0)" },
  { value: 2, label: "Very easy (2)" },
  { value: 4, label: "Easy (4)" },
  { value: 6, label: "Club (6)" },
  { value: 8, label: "Intermediate (8)" },
  { value: 10, label: "Strong (10)" },
  { value: 15, label: "Expert (15)" },
  { value: 20, label: "Maximum (20)" },
];

type DrillPhase = "active" | "success" | "failed";
type SaveState = "idle" | "saving" | "saved" | "error";

interface DrillResult {
  kind: "success" | "failure";
  reason: string;
  finalFen: string;
  plies: number;
  timeSeconds: number;
  saveState: SaveState;
  saveError: string | null;
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function skillLabel(value: number): string {
  return (
    SKILL_OPTIONS.find((option) => option.value === value)?.label ??
    `Skill ${value}`
  );
}

export interface PlayVsEngineProps {
  lessonId: string;
  lessonSlug: string;
  lessonTitle: string;
  exercise: AcademyEngineDrillExercise;
  initialProgress: AcademyProgressSummary;
  nextLesson: { slug: string; title: string } | null;
}

export function PlayVsEngine({
  lessonId,
  lessonSlug,
  lessonTitle,
  exercise,
  initialProgress,
  nextLesson,
}: PlayVsEngineProps) {
  const router = useRouter();
  const preferences = useUserPreferences();
  const arrowColor =
    BOARD_THEMES[boardThemeNameFromSetting(preferences.boardTheme)]?.arrow ??
    BOARD_THEMES.forest.arrow;
  const exerciseRef = useRef(exercise);
  exerciseRef.current = exercise;
  const initialFenRef = useRef(exercise.fen);
  const baseEngine = exercise.engine ?? {
    skillLevel: preferences.defaultEngineStrength,
    depth: 8,
    movetimeMs: 350,
  };
  const userColor = exerciseUserColor(exercise.fen, exercise.userSide);
  const userSideLabel = userColor === "w" ? "White" : "Black";

  const [compact, setCompact] = useState(false);
  const [fen, setFen] = useState(exercise.fen);
  const [moves, setMoves] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(
    null,
  );
  const [phase, setPhase] = useState<DrillPhase>("active");
  const [result, setResult] = useState<DrillResult | null>(null);
  const [progress, setProgress] =
    useState<AcademyProgressSummary>(initialProgress);
  const [engineBusy, setEngineBusy] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [engineRetry, setEngineRetry] = useState(0);
  const [engineSkill, setEngineSkill] = useState(baseEngine.skillLevel);
  const [hintsShown, setHintsShown] = useState(0);
  const orientationState = useBoardOrientation(
    userColor === "w" ? "white" : "black",
  );
  const [elapsed, setElapsed] = useState(0);
  const [attemptKey, setAttemptKey] = useState(0);
  const [lastEval, setLastEval] = useState<EngineScore | null>(null);
  const [selectedLineState, setSelectedLineState] = useState<{
    line: number;
    fen: string;
  }>({ line: 1, fen: exercise.fen });

  const movesRef = useRef<string[]>([]);
  const startedAtRef = useRef<number | null>(null);
  const recordingRef = useRef(false);
  const pendingSuccessRef = useRef<{
    moves: string[];
    token: string;
    timeSeconds: number;
  } | null>(null);
  const lastResultKeyRef = useRef<string | null>(null);
  const previousHintsRef = useRef(0);

  const exerciseIntro = useMemo(
    () => buildAcademyExerciseIntroNarration(exercise),
    [exercise],
  );
  const voice = useVoiceNarration(exerciseIntro.text, {
    key: `academy-drill:${lessonId}:${exercise.fen}:${attemptKey}`,
    context: exerciseIntro.context,
  });
  const speak = voice.speak;
  const stopVoice = voice.stop;

  useEffect(() => {
    if (!result) {
      lastResultKeyRef.current = null;
      return;
    }
    const key = `${result.kind}:${result.reason}`;
    if (lastResultKeyRef.current === key) return;
    lastResultKeyRef.current = key;
    const cue = buildEngineDrillFeedbackNarration({
      kind: result.kind,
      reason: result.reason,
      explanation: exercise.explanation,
    });
    speak(cue.text, { context: cue.context });
  }, [exercise.explanation, result, speak]);

  useEffect(() => {
    if (hintsShown > previousHintsRef.current) {
      const hint = exercise.hints[hintsShown - 1];
      if (hint) speak(`Hint: ${hint}`, { context: "solving" });
    }
    previousHintsRef.current = hintsShown;
  }, [exercise.hints, hintsShown, speak]);

  const stockfish = useStockfish({ autoInit: true });
  const analyze = stockfish.analyze;
  const status = useMemo(() => getStatusForFen(fen), [fen]);
  const sideToMove = fen.split(" ")[1] === "b" ? "b" : "w";
  const isUserTurn = sideToMove === userColor;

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

  const engineDepth = compact
    ? Math.min(baseEngine.depth, 8)
    : baseEngine.depth;
  const engineMovetime = compact
    ? Math.min(baseEngine.movetimeMs, 400)
    : baseEngine.movetimeMs;
  const liveSettings = compact
    ? MOBILE_LIVE_ANALYSIS
    : DESKTOP_LIVE_ANALYSIS;

  const liveAnalysis = usePositionAnalysis({
    fen,
    autoAnalyze: phase === "active" && isUserTurn && !engineBusy,
    engineStatus: stockfish.status,
    analyze: stockfish.analyze,
    settings: liveSettings,
  });

  const activeSnapshot =
    liveAnalysis.snapshot?.fen === fen ? liveAnalysis.snapshot : null;
  const activeResult =
    liveAnalysis.result?.fen === fen ? liveAnalysis.result : null;

  const liveEval = useMemo<EngineScore | null>(() => {
    if (!activeSnapshot) return null;
    const line =
      activeSnapshot.lines.find((item) => item.multipv === 1) ??
      activeSnapshot.lines[0];
    if (!line) return null;
    return toWhitePerspective(line.score, activeSnapshot.sideToMove);
  }, [activeSnapshot]);

  const evaluationScore = liveEval ?? (engineBusy ? lastEval : null);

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
    if (
      phase !== "active" ||
      !isUserTurn ||
      !activeSnapshot ||
      activeSnapshot.lines.length === 0
    ) {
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
        color: arrowColor,
      },
    ];
  }, [activeSnapshot, arrowColor, isUserTurn, phase, selectedLine]);

  const historyEntries = useMemo<MoveHistoryEntry[]>(() => {
    try {
      const replay = replayAcademyMoves(initialFenRef.current, moves);
      return replay.moves.map((move) => ({
        ply: move.ply,
        moveNumber: move.moveNumber,
        color: move.color,
        san: move.san,
      }));
    } catch {
      return [];
    }
  }, [moves]);

  const skillChoices = useMemo(() => {
    const values = new Set<number>([
      ...SKILL_OPTIONS.map((option) => option.value),
      baseEngine.skillLevel,
    ]);
    return [...values]
      .sort((a, b) => a - b)
      .map((value) => ({ value, label: skillLabel(value) }));
  }, [baseEngine.skillLevel]);

  useEffect(() => {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const narrow = window.innerWidth < 768;
    const lowCores = (navigator.hardwareConcurrency ?? 8) <= 4;
    if (coarse || narrow || lowCores) setCompact(true);
  }, []);

  useEffect(() => {
    startedAtRef.current = Date.now();
    setElapsed(0);
    const id = setInterval(() => {
      if (startedAtRef.current !== null) {
        setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }
    }, 500);
    return () => clearInterval(id);
  }, [attemptKey]);

  const saveSuccessAttempt = useCallback(
    (nextMoves: string[], token: string, timeSeconds: number) => {
      setResult((previous) =>
        previous
          ? { ...previous, saveState: "saving", saveError: null }
          : previous,
      );
      void (async () => {
        try {
          const response = await completeAcademyEngineDrillAction({
            lessonId,
            attemptToken: token,
            moves: nextMoves,
            timeSeconds,
          });
          if (!response.ok) {
            setResult((previous) =>
              previous
                ? { ...previous, saveState: "error", saveError: response.error }
                : previous,
            );
            return;
          }
          if (response.data) setProgress(response.data.progress);
          setResult((previous) =>
            previous
              ? { ...previous, saveState: "saved", saveError: null }
              : previous,
          );
          router.refresh();
        } catch (nextError) {
          setResult((previous) =>
            previous
              ? {
                  ...previous,
                  saveState: "error",
                  saveError:
                    nextError instanceof Error
                      ? nextError.message
                      : "Could not save this drill result.",
                }
              : previous,
          );
        }
      })();
    },
    [lessonId, router],
  );

  const finishSuccess = useCallback(
    (nextMoves: string[], evaluation: AcademyObjectiveEvaluation) => {
      if (recordingRef.current) return;
      recordingRef.current = true;
      const timeSeconds = startedAtRef.current
        ? Math.floor((Date.now() - startedAtRef.current) / 1000)
        : 0;
      startedAtRef.current = null;
      setElapsed(timeSeconds);
      setPhase("success");
      const token = crypto.randomUUID();
      pendingSuccessRef.current = { moves: nextMoves, token, timeSeconds };
      setResult({
        kind: "success",
        reason: evaluation.reason,
        finalFen: evaluation.finalFen,
        plies: evaluation.plies,
        timeSeconds,
        saveState: "saving",
        saveError: null,
      });
      saveSuccessAttempt(nextMoves, token, timeSeconds);
    },
    [saveSuccessAttempt],
  );

  const finishFailure = useCallback(
    (nextMoves: string[], evaluation: AcademyObjectiveEvaluation) => {
      if (recordingRef.current) return;
      recordingRef.current = true;
      const timeSeconds = startedAtRef.current
        ? Math.floor((Date.now() - startedAtRef.current) / 1000)
        : 0;
      startedAtRef.current = null;
      setElapsed(timeSeconds);
      setPhase("failed");
      setResult({
        kind: "failure",
        reason: evaluation.reason,
        finalFen: evaluation.finalFen,
        plies: evaluation.plies,
        timeSeconds,
        saveState: "saving",
        saveError: null,
      });
      const token = crypto.randomUUID();
      void (async () => {
        try {
          const response = await recordAcademyFailureAction({
            lessonId,
            attemptToken: token,
            moves: nextMoves,
            timeSeconds,
          });
          if (!response.ok) {
            setResult((previous) =>
              previous
                ? { ...previous, saveState: "error", saveError: response.error }
                : previous,
            );
            return;
          }
          if (response.data) setProgress(response.data.progress);
          setResult((previous) =>
            previous
              ? { ...previous, saveState: "saved", saveError: null }
              : previous,
          );
          router.refresh();
        } catch (nextError) {
          setResult((previous) =>
            previous
              ? {
                  ...previous,
                  saveState: "error",
                  saveError:
                    nextError instanceof Error
                      ? nextError.message
                      : "Could not record this attempt.",
                }
              : previous,
          );
        }
      })();
    },
    [lessonId, router],
  );

  useEffect(() => {
    if (phase !== "active") return;
    const side = fen.split(" ")[1] === "b" ? "b" : "w";
    if (side === userColor) return;

    const controller = new AbortController();
    let cancelled = false;
    setEngineBusy(true);
    setEngineError(null);

    void (async () => {
      try {
        const analysis = await analyze(fen, {
          depth: engineDepth,
          movetimeMs: engineMovetime,
          multiPV: 1,
          skillLevel: engineSkill,
          signal: controller.signal,
        });
        if (cancelled || controller.signal.aborted) return;
        if (analysis.cancelled) {
          setEngineError("Engine search was cancelled. Retry the engine.");
          return;
        }
        const line = analysis.lines[0];
        if (line) {
          setLastEval(toWhitePerspective(line.score, analysis.sideToMove));
        }
        const chess = new Chess(fen);
        let move = null;
        const parsed = analysis.bestMove
          ? parseUciMove(analysis.bestMove)
          : null;
        if (parsed) {
          try {
            move = chess.move({
              from: parsed.from,
              to: parsed.to,
              promotion: parsed.promotion
                ? promotionToSymbol(parsed.promotion)
                : undefined,
            });
          } catch {
            move = null;
          }
        }
        if (!move) {
          const legal = chess.moves({ verbose: true });
          const fallback = legal[0];
          if (fallback) {
            try {
              move = chess.move({
                from: fallback.from,
                to: fallback.to,
                promotion: fallback.promotion,
              });
            } catch {
              move = null;
            }
          }
        }
        if (!move) {
          const evaluation = evaluateAcademyObjective(
            exerciseRef.current,
            movesRef.current,
          );
          if (evaluation.achieved) finishSuccess(movesRef.current, evaluation);
          else finishFailure(movesRef.current, evaluation);
          return;
        }
        const nextMoves = [...movesRef.current, move.san];
        movesRef.current = nextMoves;
        const nextFen = chess.fen();
        setMoves(nextMoves);
        setFen(nextFen);
        setLastMove({
          from: move.from as Square,
          to: move.to as Square,
        });
        const evaluation = evaluateAcademyObjective(
          exerciseRef.current,
          nextMoves,
        );
        if (evaluation.achieved) finishSuccess(nextMoves, evaluation);
        else if (evaluation.failed || evaluation.terminal) {
          finishFailure(nextMoves, evaluation);
        }
      } catch (nextError) {
        if (!cancelled && !controller.signal.aborted) {
          setEngineError(
            nextError instanceof Error
              ? nextError.message
              : "Stockfish could not complete its move.",
          );
        }
      } finally {
        if (!cancelled && !controller.signal.aborted) setEngineBusy(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    analyze,
    engineDepth,
    engineMovetime,
    engineRetry,
    engineSkill,
    fen,
    finishFailure,
    finishSuccess,
    phase,
    userColor,
  ]);

  const handleUserMove = useCallback(
    (input: MoveInput): boolean => {
      if (phase !== "active" || !isUserTurn || engineBusy) return false;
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
      const nextMoves = [...movesRef.current, move.san];
      movesRef.current = nextMoves;
      const nextFen = chess.fen();
      setMoves(nextMoves);
      setFen(nextFen);
      setLastMove({ from: move.from as Square, to: move.to as Square });
      const evaluation = evaluateAcademyObjective(
        exerciseRef.current,
        nextMoves,
      );
      if (evaluation.achieved) finishSuccess(nextMoves, evaluation);
      else if (evaluation.failed || evaluation.terminal) {
        finishFailure(nextMoves, evaluation);
      }
      return true;
    },
    [engineBusy, fen, finishFailure, finishSuccess, isUserTurn, phase],
  );

  const handlePlayEngineMove = (uci: string) => {
    if (phase !== "active" || !isUserTurn || engineBusy) return;
    const input = parseUciMove(uci);
    if (input) handleUserMove(input);
  };

  const handleReset = () => {
    const current = exerciseRef.current;
    stopVoice();
    startedAtRef.current = Date.now();
    setElapsed(0);
    setFen(current.fen);
    setMoves([]);
    movesRef.current = [];
    setLastMove(null);
    setPhase("active");
    setResult(null);
    setEngineBusy(false);
    setEngineError(null);
    setHintsShown(0);
    setLastEval(null);
    setSelectedLineState({ line: 1, fen: current.fen });
    recordingRef.current = false;
    pendingSuccessRef.current = null;
    setAttemptKey((value) => value + 1);
    setEngineRetry((value) => value + 1);
  };

  const handleRetryEngine = () => {
    setEngineError(null);
    setEngineRetry((value) => value + 1);
    void stockfish.retry();
    liveAnalysis.analyzeNow();
  };

  const retrySaveSuccess = () => {
    const pending = pendingSuccessRef.current;
    if (!pending) return;
    saveSuccessAttempt(pending.moves, pending.token, pending.timeSeconds);
  };

  const active = phase === "active";
  const canInteract = active && isUserTurn && !engineBusy;
  const engineErrorText = engineError ?? stockfish.error ?? liveAnalysis.error;
  const base = academyTrackBase("endgame");

  const annotationsForBoard = useMemo(() => {
    if (!arrows || arrows.length === 0) return null;
    return {
      arrows: arrows.map((arrow) => ({
        from: arrow.startSquare as Square,
        to: arrow.endSquare as Square,
        color: arrow.color,
      })),
    };
  }, [arrows]);

  const instruction = (
    <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Badge variant="secondary" className="shrink-0 text-[0.65rem]">
            <Target className="mr-1 size-3" aria-hidden="true" />
            {ACADEMY_OBJECTIVE_LABELS[exercise.objectiveType]}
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
        role={result?.kind === "failure" || engineErrorText ? "alert" : "status"}
        className={cn(
          "line-clamp-1 text-[0.68rem] font-medium",
          result?.kind === "failure" || (active && engineErrorText)
            ? "text-destructive"
            : result?.kind === "success"
              ? "text-success"
              : "text-muted-foreground",
        )}
      >
        {result
          ? result.reason
          : active
            ? engineBusy || !isUserTurn
              ? "Stockfish is thinking…"
              : `Your move — play as ${userSideLabel}.`
            : ACADEMY_EVALUATION_NOTES[exercise.evaluationKind]}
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
          <dt className="text-xs text-muted-foreground">Completed</dt>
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
            {progress.bestTimeSeconds !== null
              ? formatElapsed(progress.bestTimeSeconds)
              : "—"}
          </dd>
        </div>
      </dl>
      <p className="text-[0.68rem] leading-relaxed text-muted-foreground">
        {ACADEMY_MASTERY_DESCRIPTION}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={handleReset}>
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Restart drill
        </Button>
        {result?.kind === "success" && nextLesson ? (
          <Button asChild size="sm">
            <Link href={`${base}/${nextLesson.slug}`}>
              Next lesson
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
        {result?.kind === "success" && !nextLesson ? (
          <Button asChild size="sm">
            <Link href="/learn/endgames">Back to Academy</Link>
          </Button>
        ) : null}
        <Button asChild variant="ghost" size="sm">
          <Link href={`/learn/endgames/${lessonSlug}`}>Read the lesson</Link>
        </Button>
      </div>
    </div>
  );

  const resultPanel = result ? (
    <div className="space-y-3 text-sm">
      <div
        className={cn(
          "space-y-1 rounded-lg border p-2.5",
          result.kind === "success"
            ? "border-success/35 bg-success-soft/40"
            : "border-destructive/35 bg-destructive/5",
        )}
      >
        <p className="flex items-center gap-2 font-medium">
          {result.kind === "success" ? (
            <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
          ) : (
            <XCircle className="size-4 text-destructive" aria-hidden="true" />
          )}
          {result.kind === "success"
            ? "Objective achieved"
            : "Not yet — objective not met"}
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {result.reason}
        </p>
      </div>
      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
        <span className="rounded-md border border-border px-2 py-1 tabular-nums">
          {result.plies} {result.plies === 1 ? "ply" : "plies"} played
        </span>
        <span className="rounded-md border border-border px-2 py-1 tabular-nums">
          Time {formatElapsed(result.timeSeconds)}
        </span>
        <span className="rounded-md border border-border px-2 py-1">
          {result.saveState === "saving"
            ? "Saving progress…"
            : result.saveState === "saved"
              ? "Progress saved"
              : result.saveState === "error"
                ? "Progress not saved"
                : ""}
        </span>
      </div>
      {result.saveState === "error" ? (
        <div
          role="alert"
          className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"
        >
          <p>{result.saveError ?? "Could not save this result."}</p>
          {result.kind === "success" ? (
            <Button type="button" size="xs" variant="outline" onClick={retrySaveSuccess}>
              Retry saving progress
            </Button>
          ) : null}
        </div>
      ) : null}
      <p className="leading-relaxed">{exercise.explanation}</p>
    </div>
  ) : null;

  const engineStrengthSelect = (
    <label className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span>Opponent strength</span>
      <select
        value={engineSkill}
        disabled={!active || engineBusy}
        onChange={(event) => setEngineSkill(Number(event.target.value))}
        className="h-8 rounded-lg border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {skillChoices.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );

  const hintsPanel = (
    <div className="space-y-3 text-sm">
      <p className="text-xs leading-relaxed text-muted-foreground">
        {ACADEMY_EVALUATION_NOTES[exercise.evaluationKind]}
      </p>
      {engineStrengthSelect}
      <ul className="space-y-2">
        {exercise.planPoints.map((point, index) => (
          <li key={index} className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <span className="mt-[0.38rem] size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
            <span>{point}</span>
          </li>
        ))}
      </ul>
      {hintsShown > 0 ? (
        <ul className="space-y-2 border-t border-border pt-3">
          {exercise.hints.slice(0, hintsShown).map((hint, index) => (
            <li
              key={index}
              className="rounded-lg border border-border/70 bg-muted/20 p-2.5 text-xs leading-relaxed"
            >
              {hint}
            </li>
          ))}
        </ul>
      ) : null}
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="w-full"
        disabled={hintsShown >= exercise.hints.length || !active}
        onClick={() =>
          setHintsShown((value) => Math.min(exercise.hints.length, value + 1))
        }
      >
        <Lightbulb className="size-3.5" aria-hidden="true" />
        {hintsShown >= exercise.hints.length
          ? "All hints shown"
          : `Show hint (${hintsShown + 1}/${exercise.hints.length})`}
      </Button>
    </div>
  );

  const enginePanelContent = (
    <div className="space-y-3">
      {engineErrorText && active ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"
        >
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">{engineErrorText}</span>
          <Button type="button" size="xs" variant="outline" onClick={handleRetryEngine}>
            <RefreshCw className="size-3" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}
      <EnginePanel
        status={stockfish.status}
        info={stockfish.info}
        error={engineError ?? stockfish.error ?? liveAnalysis.error}
        snapshot={activeSnapshot}
        isAnalyzing={engineBusy || (active && isUserTurn && liveAnalysis.isAnalyzing)}
        fen={fen}
        bestMoveUci={bestMoveUci}
        selectedLine={selectedLine}
        onSelectLine={handleSelectLine}
        onPlayMove={handlePlayEngineMove}
        onRetry={handleRetryEngine}
        onStop={liveAnalysis.stopAnalysis}
        disabled={!canInteract}
        gameOverLabel={
          status.isGameOver
            ? status.label
            : phase === "success"
              ? "Objective achieved"
              : phase === "failed"
                ? "Drill attempt ended"
                : null
        }
      />
    </div>
  );

  const movesPanel = (
    <div className="space-y-3">
      <MoveHistory
        entries={historyEntries}
        currentPly={moves.length > 0 ? moves.length : null}
        emptyMessage="Make a move on the board to begin the drill."
        scrollClassName="max-h-[50vh]"
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={handleReset}>
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Restart drill
        </Button>
      </div>
    </div>
  );

  return (
    <UniversalChessWorkspace
      fen={fen}
      orientation={orientationState.orientation}
      onFlip={orientationState.flip}
      isManualOrientation={orientationState.isManual}
      onReturnToAutoOrientation={orientationState.resetToAuto}
      onMove={handleUserMove}
      interactive={canInteract}
      lastMove={lastMove}
      annotations={annotationsForBoard}
      evaluation={{
        score: evaluationScore,
        isAnalyzing: engineBusy || (active && isUserTurn && liveAnalysis.isAnalyzing),
        engineLoading: stockfish.status === "loading",
        engineUnavailable: stockfish.status === "error",
        terminalLabel,
        terminalOutcome,
      }}
      instruction={instruction}
      topBar={
        <div className="flex min-w-0 items-center gap-2">
          <Button asChild variant="ghost" size="icon-sm" className="shrink-0 rounded-xl" title="Back to lesson">
            <Link href={`/learn/endgames/${lessonSlug}`} aria-label="Back to lesson">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
          </Button>
          <p className="truncate text-sm font-semibold">Drill · {lessonTitle}</p>
          <Badge variant="outline" className="hidden shrink-0 text-[0.62rem] sm:inline-flex">
            You play {userSideLabel}
          </Badge>
        </div>
      }
      topBarActions={
        <>
          <VoiceCoachControl
            narrationText={exerciseIntro.text}
            context={exerciseIntro.context}
          />
          <Button asChild size="sm" variant="outline" className="h-9 rounded-xl">
            <Link href={`/learn/endgames/${lessonSlug}`}>
              <span className="hidden sm:inline">Lesson</span>
              <ArrowRight className="size-3.5 sm:hidden" aria-hidden="true" />
            </Link>
          </Button>
        </>
      }
      controls={{
        onReset: handleReset,
        resetLabel: "Restart drill",
      }}
      sidePanel={
        <div className="space-y-4">
          {progressPanel}
          {resultPanel ? (
            <div className="border-t border-border pt-3">{resultPanel}</div>
          ) : null}
        </div>
      }
      sidePanelTitle="Drill workspace"
      panels={[
        {
          id: "result",
          label: "Result & progress",
          description: "Objective status, mastery, and saving state",
          content: (
            <div className="space-y-4">
              {resultPanel}
              {progressPanel}
            </div>
          ),
        },
        {
          id: "hints",
          label: "Hints & technique",
          description: "Plan points, hints, and opponent strength",
          icon: <Lightbulb className="size-4" aria-hidden="true" />,
          content: hintsPanel,
        },
        {
          id: "engine",
          label: "Engine analysis",
          description: "Stockfish reference analysis",
          content: enginePanelContent,
        },
        {
          id: "moves",
          label: "Move history",
          description: "Moves played in this drill",
          content: movesPanel,
        },
      ]}
      menuTitle={`Drill · ${lessonTitle}`}
    />
  );
}
