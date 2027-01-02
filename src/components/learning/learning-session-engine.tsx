"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CheckCircle2, Clock, Lightbulb, Loader2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import type { ChessWorkspacePanel } from "@/components/chess/chess-context-menu";
import type { BoardThemeName } from "@/components/chess/board-theme";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
import { useAiContextPublisher } from "@/modules/ai-assistant/ui-context";
import { useMovePlayback } from "@/hooks/use-move-playback";
import { useWorkspaceEvaluation } from "@/hooks/use-workspace-evaluation";
import { VoiceCoachControl } from "@/components/voice/voice-coach-control";
import { useVoiceNarration } from "@/components/voice/use-voice-narration";
import { buildLearningNarration } from "@/modules/voice-coach/narration";
import {
  advanceAutomaticStep,
  canInteractWithBoard,
  createInitialLearningState,
  currentLearningStep,
  goToTrainingStep,
  isAutomaticStep,
  nextTrainingStep,
  persistenceSnapshot,
  previousTrainingStep,
  requestLearningHint,
  restartLearningMode,
  submitLearningMove,
  switchLearningMode,
} from "@/modules/learning/engine";
import {
  LEARNING_MODES,
  LEARNING_MODE_META,
  moveInputFromStep,
  type LearningMode,
  type LearningSessionDefinition,
  type LearningSessionState,
  type MasteryStats,
  type ModeProgress,
  type StoredLearningProgress,
} from "@/modules/learning/types";
import { annotationsForLearningState } from "@/modules/learning/visuals";
import {
  loadLearningProgressAction,
  saveLearningProgressAction,
} from "@/server/actions/learning";
import { LearningModeSelector } from "./learning-mode-selector";
import { LearningStepCard } from "./learning-step-card";
import { MasteryMode } from "./mastery-mode";
import { PracticeMode } from "./practice-mode";
import { TrainingMode } from "./training-mode";

export interface LearningSessionEngineProps {
  definition: LearningSessionDefinition;
  /** Initial mode; when omitted and no saved progress, a mode selector is shown. */
  initialMode?: LearningMode;
  /** Optional preloaded progress rows (otherwise loaded from the server). */
  initialProgress?: StoredLearningProgress[];
  onComplete?: (snapshot: ReturnType<typeof persistenceSnapshot>) => void;
  onProgressSaved?: (snapshot: ReturnType<typeof persistenceSnapshot>) => void;
  persist?: boolean;
  enableEvaluation?: boolean;
  boardTheme?: BoardThemeName;
  showCoordinates?: boolean;
  showAnimations?: boolean;
  leading?: ReactNode;
  headerActions?: ReactNode;
  sidePanelExtra?: ReactNode;
  extraPanels?: ChessWorkspacePanel[];
  className?: string;
}

function progressOptionsFromRows(rows: StoredLearningProgress[] | null | undefined): {
  modeProgress?: Partial<Record<LearningMode, Partial<ModeProgress>>>;
  mastery?: Partial<MasteryStats>;
} {
  if (!rows || rows.length === 0) return {};
  const modeProgress: Partial<Record<LearningMode, Partial<ModeProgress>>> = {};
  let mastery: Partial<MasteryStats> | undefined;
  for (const row of rows) {
    modeProgress[row.mode] = {
      stepIndex: row.stepIndex,
      completed: row.completed,
    };
    if (row.mode === "mastery") {
      mastery = {
        hintsUsed: row.hintsUsed,
        mistakes: row.mistakes,
        score: row.score,
        rawScore: row.score,
        attempts: Math.max(1, row.attempts),
        completed: row.completed,
        timeSeconds: row.timeSeconds,
        startedAt: row.completed ? null : Date.now(),
        completedAt: row.completed ? Date.now() : null,
      };
    }
  }
  return { modeProgress, mastery };
}

function latestProgressMode(rows: StoredLearningProgress[]): LearningMode | null {
  if (rows.length === 0) return null;
  const sorted = [...rows].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
  );
  return sorted[0]?.mode ?? null;
}

export function LearningSessionEngine({
  definition,
  initialMode,
  initialProgress,
  onComplete,
  onProgressSaved,
  persist = true,
  enableEvaluation = true,
  boardTheme,
  showCoordinates,
  showAnimations,
  leading,
  headerActions,
  sidePanelExtra,
  extraPanels = [],
  className,
}: LearningSessionEngineProps) {
  const initialRows = initialProgress ?? null;
  const initialOptions = useMemo(
    () => progressOptionsFromRows(initialRows),
    [initialRows],
  );
  const [rows, setRows] = useState<StoredLearningProgress[] | null>(initialRows);
  const [loadingProgress, setLoadingProgress] = useState(
    persist && initialProgress === undefined,
  );
  const startingMode: LearningMode | null =
    initialMode ??
    (initialRows && initialRows.length > 0
      ? latestProgressMode(initialRows)
      : null);
  const [mode, setMode] = useState<LearningMode | null>(startingMode);
  const [state, setState] = useState<LearningSessionState | null>(() =>
    startingMode
      ? createInitialLearningState(definition, startingMode, initialOptions)
      : null,
  );
  const [narrationNonce, setNarrationNonce] = useState(0);
  const interactedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const onProgressSavedRef = useRef(onProgressSaved);
  const seenCompletedRef = useRef<Set<LearningMode>>(
    new Set(
      LEARNING_MODES.filter(
        (item) => initialOptions.modeProgress?.[item]?.completed,
      ),
    ),
  );

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    onProgressSavedRef.current = onProgressSaved;
  }, [onProgressSaved]);

  // Load persisted progress for lessons/pages that don't pass it from the server.
  useEffect(() => {
    if (!persist || initialProgress !== undefined) {
      queueMicrotask(() => setLoadingProgress(false));
      return;
    }
    let cancelled = false;
    queueMicrotask(() => setLoadingProgress(true));
    void loadLearningProgressAction({ lessonKey: definition.lessonKey })
      .then((result) => {
        const loaded =
          result.ok && result.data ? result.data.records : [];
        if (cancelled) return;
        setRows(loaded);
        setLoadingProgress(false);
        if (loaded.length === 0) return;
        for (const row of loaded) {
          if (row.completed) seenCompletedRef.current.add(row.mode);
        }
        const options = progressOptionsFromRows(loaded);
        setState((previous) => {
          if (!previous) {
            const nextMode = startingMode ?? latestProgressMode(loaded);
            if (!nextMode) return previous;
            setMode((current) => current ?? nextMode);
            return createInitialLearningState(definition, nextMode, options);
          }
          if (interactedRef.current) return previous;
          const nextMode = previous.mode;
          return createInitialLearningState(definition, nextMode, {
            ...options,
            mastery:
              nextMode === "mastery"
                ? { ...options.mastery, ...previous.mastery }
                : previous.mastery,
          });
        });
      })
      .catch(() => {
        if (!cancelled) queueMicrotask(() => setLoadingProgress(false));
      });
    return () => {
      cancelled = true;
    };
    // Only re-run when the lesson or persistence settings change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [definition.lessonKey, persist, initialProgress]);

  const orientationState = useBoardOrientation(definition.userSide);
  const boardFen = state?.fen ?? definition.startFen;
  const evaluation = useWorkspaceEvaluation({
    fen: boardFen,
    enabled: enableEvaluation,
  });

  const currentStep = state ? currentLearningStep(state) : null;
  const learningNarration = useMemo(
    () =>
      state
        ? buildLearningNarration({ definition, state, step: currentStep })
        : null,
    [currentStep, definition, state],
  );
  const narrationKey = learningNarration && state
    ? [
        definition.lessonKey,
        state.mode,
        state.stepIndex,
        state.completed ? "complete" : "active",
        state.feedback?.kind ?? "",
        state.feedback?.text ?? "",
        state.hintVisible ? "hint" : "",
        narrationNonce,
      ].join(":")
    : undefined;
  const voiceNarration = useVoiceNarration(learningNarration?.text ?? null, {
    key: narrationKey,
    context: learningNarration?.context ?? "study",
  });
  const holdAutoAdvance = voiceNarration.isSpeaking;
  const stopVoice = voiceNarration.stop;

  // Advance opponent moves / read steps automatically in practice & mastery.
  // Narration holds the step briefly so explanations are never cut off.
  useEffect(() => {
    if (!state || state.mode === "training" || state.completed) return;
    if (holdAutoAdvance) return;
    const step = currentLearningStep(state);
    if (!step || !isAutomaticStep(step, state.definition)) return;
    const timer = setTimeout(() => {
      setState((previous) => {
        if (!previous) return previous;
        const next = advanceAutomaticStep(previous);
        return next ?? previous;
      });
    }, 420);
    return () => clearTimeout(timer);
  }, [holdAutoAdvance, state]);

  const progressHydrated = !persist || initialProgress !== undefined || !loadingProgress;

  // Persist progress (debounced unless the session just completed).
  useEffect(() => {
    if (!state || !persist || !progressHydrated) return;
    const snapshot = persistenceSnapshot(state);
    if (!state.completed) {
      const timer = setTimeout(() => {
        void saveLearningProgressAction(snapshot)
          .then((result) => {
            if (result.ok) onProgressSavedRef.current?.(snapshot);
          })
          .catch(() => undefined);
      }, 800);
      return () => clearTimeout(timer);
    }
    void saveLearningProgressAction(snapshot)
      .then((result) => {
        if (result.ok) onProgressSavedRef.current?.(snapshot);
      })
      .catch(() => undefined);
    return undefined;
  }, [persist, progressHydrated, state]);

  // Notify completion only when a mode transitions to completed during this
  // session, never when restored progress or a mode switch loads an already
  // completed sequence.
  useEffect(() => {
    if (!state) return;
    if (!state.completed) {
      seenCompletedRef.current.delete(state.mode);
      return;
    }
    if (seenCompletedRef.current.has(state.mode)) return;
    seenCompletedRef.current.add(state.mode);
    onCompleteRef.current?.(persistenceSnapshot(state));
  }, [state]);

  const trainingMode = state?.mode === "training";
  const playback = useMovePlayback({
    currentPly: state?.stepIndex ?? 0,
    totalPlies: Math.max(0, definition.steps.length - 1),
    onGoToPly: useCallback(
      (ply: number) => {
        interactedRef.current = true;
        setState((previous) =>
          previous && previous.mode === "training"
            ? goToTrainingStep(previous, ply)
            : previous,
        );
      },
      [],
    ),
    disabled: !trainingMode || !state,
    hold: holdAutoAdvance,
    resetKey: `${definition.lessonKey}:${state?.mode ?? "none"}`,
  });

  const bumpNarration = useCallback(() => {
    setNarrationNonce((value) => value + 1);
  }, []);

  const handleModeChange = useCallback(
    (nextMode: LearningMode) => {
      interactedRef.current = true;
      stopVoice();
      setMode(nextMode);
      bumpNarration();
      setState((previous) => {
        if (previous) return switchLearningMode(previous, nextMode);
        return createInitialLearningState(
          definition,
          nextMode,
          progressOptionsFromRows(rows),
        );
      });
    },
    [bumpNarration, definition, rows, stopVoice],
  );

  const handleBoardMove = useCallback(
    (input: ReturnType<typeof moveInputFromStep>) => {
      if (!state || !input) return false;
      if (!canInteractWithBoard(state)) return false;
      const result = submitLearningMove(state, input);
      if (result.outcome === "ignored") return false;
      interactedRef.current = true;
      stopVoice();
      bumpNarration();
      setState(result.state);
      if (result.outcome === "reset") {
        toast.error("Incorrect move — mastery sequence restarted.");
      }
      return true;
    },
    [bumpNarration, state, stopVoice],
  );

  const handleHint = useCallback(() => {
    if (!state) return;
    interactedRef.current = true;
    stopVoice();
    bumpNarration();
    const result = requestLearningHint(state);
    setState(result.state);
    if (result.shown) {
      toast.info(result.message, { duration: 2000 });
    }
  }, [bumpNarration, state, stopVoice]);

  const handleRestart = useCallback(() => {
    if (!state) return;
    interactedRef.current = true;
    playback.pause();
    stopVoice();
    bumpNarration();
    setState(restartLearningMode(state));
  }, [bumpNarration, playback, state, stopVoice]);

  const handleTrainingPrevious = useCallback(() => {
    if (!state || state.mode !== "training") return;
    interactedRef.current = true;
    playback.pause();
    stopVoice();
    bumpNarration();
    setState((previous) =>
      previous ? previousTrainingStep(previous) : previous,
    );
  }, [bumpNarration, playback, state, stopVoice]);

  const handleTrainingNext = useCallback(() => {
    if (!state || state.mode !== "training") return;
    interactedRef.current = true;
    playback.pause();
    stopVoice();
    bumpNarration();
    setState((previous) => (previous ? nextTrainingStep(previous) : previous));
  }, [bumpNarration, playback, state, stopVoice]);

  const openingMeta = definition.metadata?.opening;
  const openingName = Array.isArray(openingMeta) ? openingMeta[0] : openingMeta;
  const aiContext = useMemo(() => {
    const moveSteps =
      state && state.stepIndex >= 0
        ? definition.steps.slice(0, state.stepIndex + 1)
        : [];
    const moves = moveSteps
      .map((step) => step.move?.san)
      .filter((san): san is string => Boolean(san));
    return {
      lesson: {
        title: definition.title,
        ...(definition.description || definition.subtitle
          ? { summary: (definition.description ?? definition.subtitle ?? "").slice(0, 600) }
          : {}),
        ...(definition.module ? { category: definition.module } : {}),
        ...(definition.hints?.length
          ? { keyPoints: definition.hints.slice(0, 5).map((hint) => hint.slice(0, 220)) }
          : {}),
      },
      ...(openingName ? { openingName } : {}),
      ...(moves.length > 0 ? { moves } : {}),
      ...(currentStep?.move?.san ? { selectedMove: currentStep.move.san } : {}),
    };
  }, [currentStep, definition, openingName, state]);
  useAiContextPublisher(`learning-session:${definition.id}`, aiContext);
  const userTurnStep = state
    ? Boolean(currentStep?.move && currentStep.move.color === definition.userSide)
    : false;
  const annotations = state ? annotationsForLearningState(state) : {};
  const stepsTotal = definition.steps.length;

  const progressPercent = state
    ? state.completed
      ? 100
      : Math.round(
          (Math.min(stepsTotal, state.stepIndex + 1) / Math.max(1, stepsTotal)) *
            100,
        )
    : 0;

  const progressPanel = (
    <div className="space-y-3 text-sm">
      {state ? (
        <>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Progress</span>
              <span className="tabular-nums">
                {currentStep?.stepNumber ?? 0} / {stepsTotal}
              </span>
            </div>
            <Progress value={progressPercent} className="h-1.5" />
          </div>
          <LearningModeSelector
            value={state.mode}
            onChange={handleModeChange}
            variant="compact"
            className="hidden md:inline-flex xl:flex"
          />
          {state.mode === "training" ? (
            <TrainingMode
              step={currentStep}
              isPlaying={playback.playing}
              totalSteps={stepsTotal}
            />
          ) : state.mode === "practice" ? (
            <PracticeMode state={state} currentStepIsUserTurn={userTurnStep} />
          ) : (
            <MasteryMode
              mastery={state.mastery}
              completed={state.completed}
            />
          )}
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-border/70 p-2">
              <dt className="text-muted-foreground">Mode</dt>
              <dd className="mt-0.5 font-medium">
                {LEARNING_MODE_META[state.mode].label}
              </dd>
            </div>
            <div className="rounded-lg border border-border/70 p-2">
              <dt className="text-muted-foreground">Status</dt>
              <dd className="mt-0.5 inline-flex items-center gap-1 font-medium">
                {state.completed ? (
                  <>
                    <CheckCircle2 className="size-3 text-success" aria-hidden="true" />
                    Complete
                  </>
                ) : (
                  "In progress"
                )}
              </dd>
            </div>
            {state.mode === "mastery" ? (
              <>
                <div className="rounded-lg border border-border/70 p-2">
                  <dt className="text-muted-foreground">Score</dt>
                  <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold tabular-nums">
                    <Trophy className="size-3 text-primary" aria-hidden="true" />
                    {state.mastery.score}
                  </dd>
                </div>
                <div className="rounded-lg border border-border/70 p-2">
                  <dt className="text-muted-foreground">Hints</dt>
                  <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold tabular-nums">
                    <Lightbulb className="size-3 text-primary" aria-hidden="true" />
                    {state.mastery.hintsUsed}/{state.mastery.maxHints}
                  </dd>
                </div>
                <div className="rounded-lg border border-border/70 p-2">
                  <dt className="text-muted-foreground">Mistakes</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {state.mastery.mistakes}
                  </dd>
                </div>
                <div className="rounded-lg border border-border/70 p-2">
                  <dt className="text-muted-foreground">Time</dt>
                  <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold tabular-nums">
                    <Clock className="size-3" aria-hidden="true" />
                    {state.mastery.timeSeconds}s
                  </dd>
                </div>
              </>
            ) : null}
          </dl>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          Choose a learning mode to begin. Your progress is saved per mode.
        </p>
      )}
      {definition.description ? (
        <div className="space-y-1 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            About this lesson
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {definition.description}
          </p>
        </div>
      ) : null}
      {sidePanelExtra}
      {definition.sourceName ? (
        <p className="border-t border-border pt-3 text-[0.68rem] leading-relaxed text-muted-foreground">
          Source: {definition.sourceName}
          {definition.sourceLicense ? ` · ${definition.sourceLicense}` : ""}
        </p>
      ) : null}
    </div>
  );

  const stepDetailPanel = (
    <div className="space-y-3 text-sm">
      {currentStep ? (
        <>
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {currentStep.title}
            </p>
            <p className="text-sm leading-relaxed">{currentStep.mainText}</p>
          </div>
          {currentStep.annotations.length > 0 ? (
            <ul className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
              {currentStep.annotations.map((note, index) => (
                <li key={index}>{note}</li>
              ))}
            </ul>
          ) : null}
          {currentStep.variations.length > 0 ? (
            <div className="space-y-1 border-t border-border pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Variations
              </p>
              {currentStep.variations.map((variation, index) => (
                <p key={index} className="text-xs">
                  <span className="font-mono font-semibold">{variation.san}</span>
                  {variation.text ? ` — ${variation.text}` : ""}
                </p>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          Select a mode to see step details.
        </p>
      )}
      {definition.hints && definition.hints.length > 0 ? (
        <div className="space-y-1 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Hints
          </p>
          <ul className="space-y-1 text-xs leading-relaxed text-muted-foreground">
            {definition.hints.map((hint, index) => (
              <li key={index}>{hint}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );

  const panels: ChessWorkspacePanel[] = [
    {
      id: "progress",
      label: "Progress & modes",
      description: "Switch learning modes and review your progress.",
      content: progressPanel,
    },
    {
      id: "step",
      label: "Step details",
      description: "Full explanation, annotations, and variations.",
      content: stepDetailPanel,
    },
    ...extraPanels,
  ];

  const controls = state
    ? state.mode === "training"
      ? {
          currentPly: state.stepIndex,
          totalPlies: Math.max(0, stepsTotal - 1),
          onFirst: playback.first,
          onPrevious: playback.previous,
          onNext: playback.next,
          onLast: playback.last,
          canGoPrevious: state.stepIndex > 0,
          canGoNext: state.stepIndex < stepsTotal - 1,
          playing: playback.playing,
          onPlayToggle: playback.toggle,
          playbackSpeed: playback.speed,
          onPlaybackSpeedChange: playback.setSpeed,
          onReset: handleRestart,
          resetLabel: "Restart lesson",
        }
      : {
          currentPly: currentStep?.stepNumber ?? 0,
          totalPlies: stepsTotal,
          onReset: handleRestart,
          resetLabel: "Restart mode",
        }
    : {
        currentPly: 0,
        totalPlies: stepsTotal,
      };

  const instruction =
    state !== null ? (
      <LearningStepCard
        state={state}
        step={currentStep}
        mode={state.mode}
        feedback={state.feedback}
        completed={state.completed}
        mastery={state.mastery}
        currentStepIsUserTurn={userTurnStep}
        isPlaying={playback.playing}
        canGoPrevious={state.stepIndex > 0}
        canGoNext={state.stepIndex < stepsTotal - 1}
        onPrevious={
          state.mode === "training" ? handleTrainingPrevious : undefined
        }
        onNext={state.mode === "training" ? handleTrainingNext : undefined}
        onHint={state.mode !== "training" ? handleHint : undefined}
        hintDisabled={
          state.mode === "mastery" &&
          (state.completed ||
            state.mastery.hintsUsed >= state.mastery.maxHints)
        }
        onRestart={handleRestart}
        totalSteps={stepsTotal}
      />
    ) : loadingProgress ? (
      <div className="flex h-full items-center justify-center rounded-xl border border-border bg-card text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
        Loading your progress…
      </div>
    ) : (
      <LearningModeSelector
        value={mode}
        onChange={handleModeChange}
        variant="welcome"
      />
    );

  const topBar = (
    <div className="flex min-w-0 items-center gap-2">
      {leading}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold leading-tight text-foreground">
          {definition.title}
        </p>
        {definition.subtitle ? (
          <p className="hidden truncate text-[0.68rem] text-muted-foreground sm:block">
            {definition.subtitle}
          </p>
        ) : null}
      </div>
      {state ? (
        <LearningModeSelector
          value={state.mode}
          onChange={handleModeChange}
          variant="compact"
          className="hidden shrink-0 md:inline-flex xl:hidden"
        />
      ) : null}
    </div>
  );

  return (
    <UniversalChessWorkspace
      className={className}
      fen={boardFen}
      orientation={orientationState.orientation}
      onFlip={orientationState.flip}
      isManualOrientation={orientationState.isManual}
      onReturnToAutoOrientation={orientationState.resetToAuto}
      onMove={
        state && canInteractWithBoard(state) ? handleBoardMove : undefined
      }
      interactive={Boolean(state && canInteractWithBoard(state))}
      lastMove={state?.lastMove ?? null}
      annotations={annotations}
      boardTheme={boardTheme}
      showCoordinates={showCoordinates}
      showAnimations={showAnimations}
      evaluation={evaluation}
      instruction={instruction}
      topBar={topBar}
      topBarActions={
        <>
          <VoiceCoachControl
            narrationText={learningNarration?.text ?? null}
            context={learningNarration?.context ?? "study"}
          />
          {headerActions}
        </>
      }
      controls={controls}
      sidePanel={progressPanel}
      sidePanelTitle={
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">Lesson workspace</span>
          {state ? (
            <Badge variant="outline" className="rounded-full text-[0.62rem]">
              {LEARNING_MODE_META[state.mode].label}
            </Badge>
          ) : null}
        </div>
      }
      panels={panels}
      menuTitle={definition.title}
    />
  );
}

