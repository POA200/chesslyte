import {
  LEARNING_MODES,
  moveInputFromStep,
  moveInputsMatch,
  type LearningMode,
  type LearningMoveOutcome,
  type LearningPersistenceSnapshot,
  type LearningSessionDefinition,
  type LearningSessionState,
  type LearningStep,
  type MasteryStats,
  type ModeProgress,
} from "./types";
import type { MoveInput } from "@/modules/chess/game";

export const MAX_MASTERY_HINTS = 5;
export const MASTERY_CORRECT_POINTS = 10;
export const MASTERY_HINT_PENALTY = 5;

function clampIndex(definition: LearningSessionDefinition, index: number): number {
  if (definition.steps.length === 0) return 0;
  return Math.max(0, Math.min(definition.steps.length - 1, index));
}

function defaultModeProgress(
  definition: LearningSessionDefinition,
): Record<LearningMode, ModeProgress> {
  return {
    training: {
      stepIndex: clampIndex(definition, definition.trainingStartPly ?? 0),
      completed: false,
    },
    practice: {
      stepIndex: clampIndex(definition, definition.practiceStartPly ?? 0),
      completed: false,
    },
    mastery: {
      stepIndex: clampIndex(definition, definition.masteryStartPly ?? 0),
      completed: false,
    },
  };
}

function initialMasteryStats(
  definition: LearningSessionDefinition,
): MasteryStats {
  const totalUserMoves = definition.steps.filter(
    (step) => step.move?.color === definition.userSide,
  ).length;
  return {
    score: 0,
    rawScore: 0,
    hintsUsed: 0,
    maxHints: MAX_MASTERY_HINTS,
    correctMoves: 0,
    totalUserMoves,
    mistakes: 0,
    attempts: 0,
    completed: false,
    startedAt: null,
    completedAt: null,
    timeSeconds: 0,
  };
}

function withComputedScore(mastery: MasteryStats): MasteryStats {
  const rawScore =
    mastery.correctMoves * MASTERY_CORRECT_POINTS -
    mastery.hintsUsed * MASTERY_HINT_PENALTY;
  return { ...mastery, rawScore, score: Math.max(0, rawScore) };
}

/** Fen shown on the board for training mode (the move is demonstrated). */
export function trainingDisplayFen(step: LearningStep): string {
  return step.move ? step.fenAfter : step.fenBefore;
}

function stateAtStep(
  base: LearningSessionState,
  stepIndex: number,
): LearningSessionState {
  const definition = base.definition;
  const safeIndex = clampIndex(definition, stepIndex);
  const step = definition.steps[safeIndex];
  if (!step) {
    return {
      ...base,
      stepIndex: 0,
      completed: true,
      hintVisible: false,
      hintUsedForCurrentStep: false,
    };
  }
  if (base.mode === "training") {
    return {
      ...base,
      stepIndex: safeIndex,
      fen: trainingDisplayFen(step),
      lastMove: step.move
        ? { from: step.move.from, to: step.move.to }
        : null,
      hintVisible: false,
      hintUsedForCurrentStep: false,
      feedback: null,
      completed: safeIndex >= definition.steps.length - 1,
      modeProgress: {
        ...base.modeProgress,
        training: {
          stepIndex: safeIndex,
          completed:
            base.modeProgress.training.completed ||
            safeIndex >= definition.steps.length - 1,
        },
      },
    };
  }
  return {
    ...base,
    stepIndex: safeIndex,
    fen: step.fenBefore,
    lastMove: null,
    hintVisible: false,
    hintUsedForCurrentStep: false,
    feedback: null,
    completed: false,
    modeProgress: {
      ...base.modeProgress,
      [base.mode]: { ...base.modeProgress[base.mode], stepIndex: safeIndex },
    },
  };
}

export interface CreateLearningStateOptions {
  /** Existing per-mode progress (e.g. loaded from persistence). */
  modeProgress?: Partial<Record<LearningMode, Partial<ModeProgress>>>;
  /** Existing mastery stats for resuming a session. */
  mastery?: Partial<MasteryStats>;
}

export function createInitialLearningState(
  definition: LearningSessionDefinition,
  mode: LearningMode,
  options: CreateLearningStateOptions = {},
): LearningSessionState {
  const baseProgress = defaultModeProgress(definition);
  if (options.modeProgress) {
    for (const item of LEARNING_MODES) {
      const saved = options.modeProgress[item];
      if (!saved) continue;
      baseProgress[item] = {
        stepIndex: clampIndex(definition, saved.stepIndex ?? baseProgress[item].stepIndex),
        completed: saved.completed ?? baseProgress[item].completed,
      };
    }
  }
  const mastery = {
    ...initialMasteryStats(definition),
    ...(options.mastery ?? {}),
  };
  const savedStep = baseProgress[mode].stepIndex;
  const state: LearningSessionState = {
    definition,
    mode,
    stepIndex: clampIndex(definition, savedStep),
    fen: definition.startFen,
    lastMove: null,
    feedback: null,
    hintVisible: false,
    hintUsedForCurrentStep: false,
    completed: baseProgress[mode].completed,
    mastery: mode === "mastery" ? mastery : { ...mastery },
    practiceHints: 0,
    practiceWrongMoves: 0,
    modeProgress: baseProgress,
  };
  if (definition.steps.length === 0) {
    return {
      ...state,
      completed: true,
      fen: definition.startFen,
    };
  }
  const next = stateAtStep(state, state.stepIndex);
  if (mode === "mastery") {
    const completed = baseProgress.mastery.completed;
    const lastStep = definition.steps[definition.steps.length - 1];
    return {
      ...next,
      ...(completed
        ? {
            completed: true,
            fen: lastStep.fenAfter,
            lastMove: lastStep.move
              ? { from: lastStep.move.from, to: lastStep.move.to }
              : null,
          }
        : {}),
      mastery: {
        ...next.mastery,
        startedAt: next.mastery.startedAt ?? Date.now(),
        attempts: Math.max(1, next.mastery.attempts),
      },
    };
  }
  if (mode === "practice") {
    if (!baseProgress.practice.completed) return next;
    const lastStep = definition.steps[definition.steps.length - 1];
    return {
      ...next,
      completed: true,
      fen: lastStep.fenAfter,
      lastMove: lastStep.move
        ? { from: lastStep.move.from, to: lastStep.move.to }
        : null,
    };
  }
  return next;
}

export function isAutomaticStep(
  step: LearningStep,
  definition: LearningSessionDefinition,
): boolean {
  if (!step.move) return true;
  return step.move.color !== definition.userSide;
}

export function isUserTurnStep(state: LearningSessionState): boolean {
  const step = state.definition.steps[state.stepIndex];
  if (!step || !step.move) return false;
  return step.move.color === state.definition.userSide;
}

export function canInteractWithBoard(state: LearningSessionState): boolean {
  if (state.completed) return false;
  if (state.mode === "training") return false;
  return isUserTurnStep(state) && !isAutomaticStep(
    state.definition.steps[state.stepIndex],
    state.definition,
  );
}

export function currentLearningStep(
  state: LearningSessionState,
): LearningStep | null {
  return state.definition.steps[state.stepIndex] ?? null;
}

export function isLastLearningStep(state: LearningSessionState): boolean {
  return state.stepIndex >= state.definition.steps.length - 1;
}

export function learningProgressPercent(state: LearningSessionState): number {
  const total = state.definition.steps.length;
  if (total <= 0) return 100;
  if (state.completed) return 100;
  return Math.max(
    0,
    Math.min(100, Math.round((state.stepIndex / total) * 100)),
  );
}

/**
 * Applies one automatic step (read-only or opponent move) for practice /
 * mastery. Returns a new state, or null when the current step requires the
 * learner or the session is in training mode.
 */
export function advanceAutomaticStep(
  state: LearningSessionState,
): LearningSessionState | null {
  if (state.mode === "training") return null;
  if (state.completed) return null;
  const { definition } = state;
  const step = definition.steps[state.stepIndex];
  if (!step || !isAutomaticStep(step, definition)) return null;
  const nextIndex = state.stepIndex + 1;
  if (nextIndex >= definition.steps.length) {
    const completedState: LearningSessionState = {
      ...state,
      completed: true,
      hintVisible: false,
      hintUsedForCurrentStep: false,
      feedback: {
        kind: "success",
        text:
          state.mode === "mastery"
            ? "Mastery sequence complete!"
            : "Line complete — well done!",
      },
      modeProgress: {
        ...state.modeProgress,
        [state.mode]: {
          stepIndex: state.stepIndex,
          completed: true,
        },
      },
    };
    if (state.mode === "mastery") {
      const completedAt = Date.now();
      const startedAt = state.mastery.startedAt ?? completedAt;
      const mastery = withComputedScore({
        ...state.mastery,
        completed: true,
        completedAt,
        timeSeconds: Math.max(0, Math.round((completedAt - startedAt) / 1000)),
      });
      return { ...completedState, mastery };
    }
    return completedState;
  }
  const nextStep = definition.steps[nextIndex];
  const fen = step.move ? step.fenAfter : state.fen;
  return {
    ...state,
    stepIndex: nextIndex,
    fen: nextStep.fenBefore || fen,
    lastMove: step.move
      ? { from: step.move.from, to: step.move.to }
      : state.lastMove,
    hintVisible: false,
    hintUsedForCurrentStep: false,
    feedback: step.move
      ? {
          kind: "info",
          text: `Opponent plays ${step.move.san}.`,
        }
      : state.feedback,
    modeProgress: {
      ...state.modeProgress,
      [state.mode]: {
        ...state.modeProgress[state.mode],
        stepIndex: nextIndex,
      },
    },
  };
}

/** Synchronously runs all automatic steps until the learner is to move. */
export function autoAdvanceAll(state: LearningSessionState): LearningSessionState {
  let current = state;
  let guard = 0;
  while (guard < 500) {
    const next = advanceAutomaticStep(current);
    if (!next) break;
    current = next;
    guard += 1;
  }
  return current;
}

export function goToTrainingStep(
  state: LearningSessionState,
  index: number,
): LearningSessionState {
  if (state.mode !== "training") return state;
  return stateAtStep(state, index);
}

export function nextTrainingStep(state: LearningSessionState): LearningSessionState {
  if (state.mode !== "training") return state;
  return goToTrainingStep(state, state.stepIndex + 1);
}

export function previousTrainingStep(
  state: LearningSessionState,
): LearningSessionState {
  if (state.mode !== "training") return state;
  return goToTrainingStep(state, state.stepIndex - 1);
}

export function firstTrainingStep(state: LearningSessionState): LearningSessionState {
  if (state.mode !== "training") return state;
  return goToTrainingStep(state, state.definition.trainingStartPly ?? 0);
}

export function lastTrainingStep(state: LearningSessionState): LearningSessionState {
  if (state.mode !== "training") return state;
  return goToTrainingStep(state, state.definition.steps.length - 1);
}

export function switchLearningMode(
  state: LearningSessionState,
  mode: LearningMode,
): LearningSessionState {
  if (mode === state.mode) return state;
  const { definition } = state;
  const savedCurrentProgress: ModeProgress = {
    stepIndex: state.stepIndex,
    completed: state.completed,
  };
  const modeProgress: Record<LearningMode, ModeProgress> = {
    ...state.modeProgress,
    [state.mode]: savedCurrentProgress,
  };
  const nextBase: LearningSessionState = {
    ...state,
    mode,
    stepIndex: modeProgress[mode].stepIndex,
    completed: modeProgress[mode].completed,
    hintVisible: false,
    hintUsedForCurrentStep: false,
    feedback: null,
    modeProgress,
    mastery:
      mode === "mastery"
        ? {
            ...state.mastery,
            startedAt: state.mastery.startedAt ?? Date.now(),
            attempts: Math.max(1, state.mastery.attempts),
          }
        : state.mastery,
  };
  const next = stateAtStep(nextBase, nextBase.stepIndex);
  if (mode !== "training" && modeProgress[mode].completed) {
    const lastStep = definition.steps[definition.steps.length - 1];
    if (lastStep) {
      return {
        ...next,
        completed: true,
        fen: lastStep.fenAfter,
        lastMove: lastStep.move
          ? { from: lastStep.move.from, to: lastStep.move.to }
          : null,
      };
    }
  }
  return next;
}

export function restartLearningMode(
  state: LearningSessionState,
): LearningSessionState {
  const { definition, mode } = state;
  if (mode === "training") {
    const startIndex = clampIndex(definition, definition.trainingStartPly ?? 0);
    return stateAtStep(
      {
        ...state,
        stepIndex: startIndex,
        completed: false,
        hintVisible: false,
        hintUsedForCurrentStep: false,
        feedback: null,
        modeProgress: {
          ...state.modeProgress,
          training: { stepIndex: startIndex, completed: false },
        },
      },
      startIndex,
    );
  }
  if (mode === "practice") {
    const startIndex = clampIndex(definition, definition.practiceStartPly ?? 0);
    return {
      ...stateAtStep(
        {
          ...state,
          practiceHints: 0,
          practiceWrongMoves: 0,
          completed: false,
          feedback: null,
        },
        startIndex,
      ),
      modeProgress: {
        ...state.modeProgress,
        practice: { stepIndex: startIndex, completed: false },
      },
    };
  }
  const startIndex = clampIndex(definition, definition.masteryStartPly ?? 0);
  const mastery = withComputedScore({
    ...state.mastery,
    correctMoves: 0,
    completed: false,
    completedAt: null,
    startedAt: Date.now(),
    timeSeconds: 0,
    attempts: Math.max(1, state.mastery.attempts + (state.mastery.completed ? 1 : 0)),
  });
  return {
    ...stateAtStep(
      {
        ...state,
        mastery,
        completed: false,
        feedback: null,
        hintVisible: false,
        hintUsedForCurrentStep: false,
      },
      startIndex,
    ),
    modeProgress: {
      ...state.modeProgress,
      mastery: { stepIndex: startIndex, completed: false },
    },
  };
}

export interface SubmitLearningMoveResult {
  state: LearningSessionState;
  outcome: LearningMoveOutcome;
  message: string;
}

export function submitLearningMove(
  state: LearningSessionState,
  input: MoveInput,
): SubmitLearningMoveResult {
  if (state.mode === "training") {
    return {
      state,
      outcome: "ignored",
      message: "Training mode plays the moves automatically.",
    };
  }
  if (state.completed) {
    return { state, outcome: "ignored", message: "Session already complete." };
  }
  const step = currentLearningStep(state);
  if (!step || !step.move || !canInteractWithBoard(state)) {
    return {
      state,
      outcome: "ignored",
      message: "Wait for the opponent's move.",
    };
  }
  const expected = moveInputFromStep(step);
  if (!expected) {
    return { state, outcome: "ignored", message: "No expected move." };
  }
  if (!moveInputsMatch(input, expected)) {
    if (state.mode === "practice") {
      return {
        state: {
          ...state,
          practiceWrongMoves: state.practiceWrongMoves + 1,
          feedback: {
            kind: "error",
            text: "That is not the lesson move. The piece has been returned to its square — try again.",
          },
        },
        outcome: "incorrect",
        message: "Incorrect practice move.",
      };
    }
    // Mastery: restart the entire sequence from the beginning.
    const startIndex = clampIndex(
      state.definition,
      state.definition.masteryStartPly ?? 0,
    );
    const mastery = withComputedScore({
      ...state.mastery,
      correctMoves: 0,
      mistakes: state.mastery.mistakes + 1,
      attempts: state.mastery.attempts + 1,
      completed: false,
      completedAt: null,
    });
    const resetBase: LearningSessionState = {
      ...state,
      stepIndex: startIndex,
      mastery,
      completed: false,
      hintVisible: false,
      hintUsedForCurrentStep: false,
      feedback: {
        kind: "error",
        text: "Incorrect — restarting the mastery sequence from the beginning.",
      },
      modeProgress: {
        ...state.modeProgress,
        mastery: { stepIndex: startIndex, completed: false },
      },
    };
    const next = stateAtStep(resetBase, startIndex);
    return {
      state: {
        ...next,
        feedback: resetBase.feedback,
        mastery,
      },
      outcome: "reset",
      message: "Incorrect mastery move — sequence reset.",
    };
  }

  const move = step.move;
  const nextIndex = state.stepIndex + 1;
  if (state.mode === "practice") {
    if (nextIndex >= state.definition.steps.length) {
      return {
        state: {
          ...state,
          stepIndex: state.stepIndex,
          fen: move.fenAfter,
          lastMove: { from: move.from, to: move.to },
          hintVisible: false,
          hintUsedForCurrentStep: false,
          completed: true,
          feedback: { kind: "success", text: "Line complete — well done!" },
          modeProgress: {
            ...state.modeProgress,
            practice: { stepIndex: state.stepIndex, completed: true },
          },
        },
        outcome: "completed",
        message: "Practice line complete.",
      };
    }
    const nextStep = state.definition.steps[nextIndex];
    return {
      state: {
        ...state,
        stepIndex: nextIndex,
        fen: nextStep.fenBefore,
        lastMove: { from: move.from, to: move.to },
        hintVisible: false,
        hintUsedForCurrentStep: false,
        feedback: { kind: "success", text: "Correct move. Keep going." },
        modeProgress: {
          ...state.modeProgress,
          practice: { stepIndex: nextIndex, completed: false },
        },
      },
      outcome: "correct",
      message: "Correct practice move.",
    };
  }

  // Mastery correct move
  const masteryWithScore = withComputedScore({
    ...state.mastery,
    correctMoves: state.mastery.correctMoves + 1,
  });
  const finalStep = nextIndex >= state.definition.steps.length;
  if (finalStep) {
    const completedAt = Date.now();
    const startedAt = masteryWithScore.startedAt ?? completedAt;
    const mastery = withComputedScore({
      ...masteryWithScore,
      completed: true,
      completedAt,
      timeSeconds: Math.max(0, Math.round((completedAt - startedAt) / 1000)),
    });
    return {
      state: {
        ...state,
        fen: move.fenAfter,
        lastMove: { from: move.from, to: move.to },
        hintVisible: false,
        hintUsedForCurrentStep: false,
        completed: true,
        mastery,
        feedback: {
          kind: "success",
          text: `Mastery complete! Score ${mastery.score} · ${mastery.hintsUsed} ${
            mastery.hintsUsed === 1 ? "hint" : "hints"
          } · ${mastery.mistakes} ${
            mastery.mistakes === 1 ? "mistake" : "mistakes"
          }.`,
        },
        modeProgress: {
          ...state.modeProgress,
          mastery: { stepIndex: nextIndex - 1, completed: true },
        },
      },
      outcome: "completed",
      message: "Mastery sequence complete.",
    };
  }
  const nextStep = state.definition.steps[nextIndex];
  return {
    state: {
      ...state,
      stepIndex: nextIndex,
      fen: nextStep.fenBefore,
      lastMove: { from: move.from, to: move.to },
      hintVisible: false,
      hintUsedForCurrentStep: false,
      feedback: { kind: "success", text: "Correct move. Keep going." },
      mastery: masteryWithScore,
      modeProgress: {
        ...state.modeProgress,
        mastery: { stepIndex: nextIndex, completed: false },
      },
    },
    outcome: "correct",
    message: "Correct mastery move.",
  };
}

export interface RequestLearningHintResult {
  state: LearningSessionState;
  shown: boolean;
  message: string;
}

export function requestLearningHint(
  state: LearningSessionState,
): RequestLearningHintResult {
  const step = currentLearningStep(state);
  if (!step || !step.move) {
    return { state, shown: false, message: "No hint available here." };
  }
  if (state.completed) {
    return { state, shown: false, message: "This session is already complete." };
  }
  if (state.mode === "training") {
    return {
      state,
      shown: false,
      message: "Training mode already shows the move.",
    };
  }
  if (isAutomaticStep(step, state.definition)) {
    return {
      state,
      shown: false,
      message: "Wait for the opponent's move before asking for a hint.",
    };
  }
  if (state.mode === "practice") {
    if (state.hintVisible) {
      return { state, shown: true, message: "Hint is already shown." };
    }
    return {
      state: {
        ...state,
        hintVisible: true,
        hintUsedForCurrentStep: true,
        practiceHints: state.practiceHints + 1,
        feedback: {
          kind: "info",
          text: `Hint: play ${step.move.san}.`,
        },
      },
      shown: true,
      message: "Practice hint shown.",
    };
  }
  if (state.mastery.hintsUsed >= state.mastery.maxHints) {
    return {
      state: {
        ...state,
        feedback: {
          kind: "error",
          text: "No mastery hints remaining for this session.",
        },
      },
      shown: false,
      message: "No hints remaining.",
    };
  }
  const mastery = withComputedScore({
    ...state.mastery,
    hintsUsed: state.mastery.hintsUsed + 1,
  });
  const remaining = Math.max(0, mastery.maxHints - mastery.hintsUsed);
  return {
    state: {
      ...state,
      mastery,
      hintVisible: true,
      hintUsedForCurrentStep: true,
      feedback: {
        kind: "info",
        text: `Hint: play ${step.move.san} (${remaining} ${
          remaining === 1 ? "hint" : "hints"
        } left).`,
      },
    },
    shown: true,
    message: "Mastery hint shown.",
  };
}

export function persistenceSnapshot(
  state: LearningSessionState,
): LearningPersistenceSnapshot {
  const total = state.definition.steps.length;
  const completedSteps = state.completed
    ? total
    : Math.min(total, state.stepIndex + 1);
  return {
    lessonKey: state.definition.lessonKey,
    module: state.definition.module,
    mode: state.mode,
    stepIndex: state.stepIndex,
    completed: state.completed,
    score: state.mode === "mastery" ? state.mastery.score : 0,
    hintsUsed:
      state.mode === "mastery" ? state.mastery.hintsUsed : state.practiceHints,
    mistakes:
      state.mode === "mastery"
        ? state.mastery.mistakes
        : state.practiceWrongMoves,
    timeSeconds: state.mode === "mastery" ? state.mastery.timeSeconds : 0,
    stepsCompleted: completedSteps,
    stepsTotal: total,
    attempts:
      state.mode === "mastery" ? Math.max(1, state.mastery.attempts) : 1,
  };
}
