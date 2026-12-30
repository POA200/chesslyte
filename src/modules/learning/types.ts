import type { BoardAnnotations } from "@/modules/chess/annotations";
import type { BoardSide } from "@/modules/chess/orientation";
import type { MoveInput, PromotionPiece } from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";

export type LearningMode = "training" | "practice" | "mastery";

export const LEARNING_MODES: readonly LearningMode[] = [
  "training",
  "practice",
  "mastery",
] as const;

export interface LearningModeMeta {
  id: LearningMode;
  label: string;
  shortDescription: string;
  description: string;
}

export const LEARNING_MODE_META: Record<LearningMode, LearningModeMeta> = {
  training: {
    id: "training",
    label: "Training",
    shortDescription: "Watch and learn the full line",
    description:
      "The lesson plays through every move automatically with explanations, arrows, and highlights. Read each step and advance at your own pace.",
  },
  practice: {
    id: "practice",
    label: "Practice",
    shortDescription: "Reproduce the moves with guidance",
    description:
      "Instructional arrows stay visible. Make each move on the board yourself; opponent replies are played automatically and wrong moves snap back so you can retry.",
  },
  mastery: {
    id: "mastery",
    label: "Mastery",
    shortDescription: "Test what you remember",
    description:
      "All hints and arrows are hidden. Reproduce the whole line from memory. A wrong move restarts the sequence; up to five hints are available at a cost of 5 points each.",
  },
};

export interface LearningStepMove {
  san: string;
  uci: string;
  from: Square;
  to: Square;
  promotion?: PromotionPiece;
  color: BoardSide;
  moveNumber: number;
  /** 1-based ply in the full line. */
  ply: number;
  fenBefore: string;
  fenAfter: string;
}

export interface LearningVariation {
  san: string;
  text?: string;
}

export interface LearningStep {
  id: string;
  /** 1-based step number shown in the UI. */
  stepNumber: number;
  title: string;
  shortExplanation: string;
  mainText: string;
  /** Board position at the start of the step. */
  fen: string;
  fenBefore: string;
  fenAfter: string;
  move: LearningStepMove | null;
  arrows: NonNullable<BoardAnnotations["arrows"]>;
  squareHighlights: NonNullable<BoardAnnotations["highlights"]>;
  pieceHighlights: NonNullable<BoardAnnotations["pieceHighlights"]>;
  annotations: string[];
  variations: LearningVariation[];
  /** True when the learner is expected to play this step's move. */
  expectedUserMove: boolean;
  completionCondition: "move" | "line" | "read";
}

export interface LearningSessionDefinition {
  id: string;
  /** Persistence key, e.g. "academy:middlegame-piece-activity" or "trap:slug". */
  lessonKey: string;
  module: string;
  title: string;
  subtitle?: string;
  startFen: string;
  userSide: BoardSide;
  steps: LearningStep[];
  trainingStartPly?: number;
  practiceStartPly?: number;
  masteryStartPly?: number;
  description?: string;
  hints?: string[];
  sourceName?: string;
  sourceUrl?: string;
  sourceLicense?: string;
  /** Extra metadata surfaced in contextual panels. */
  metadata?: Record<string, string | string[] | undefined>;
}

export interface LearningFeedback {
  kind: "info" | "success" | "error";
  text: string;
}

export interface MasteryStats {
  /** Current score (correct moves +10, hints -5, never below 0). */
  score: number;
  /** Raw cumulative score before clamping (kept so deductions apply). */
  rawScore: number;
  hintsUsed: number;
  maxHints: number;
  correctMoves: number;
  totalUserMoves: number;
  mistakes: number;
  attempts: number;
  completed: boolean;
  startedAt: number | null;
  completedAt: number | null;
  timeSeconds: number;
}

export interface ModeProgress {
  stepIndex: number;
  completed: boolean;
}

export interface LearningSessionState {
  definition: LearningSessionDefinition;
  mode: LearningMode;
  stepIndex: number;
  fen: string;
  lastMove: { from: Square; to: Square } | null;
  feedback: LearningFeedback | null;
  hintVisible: boolean;
  hintUsedForCurrentStep: boolean;
  completed: boolean;
  mastery: MasteryStats;
  practiceHints: number;
  practiceWrongMoves: number;
  modeProgress: Record<LearningMode, ModeProgress>;
}

export type LearningMoveOutcome =
  | "correct"
  | "completed"
  | "incorrect"
  | "reset"
  | "ignored";

export interface LearningEngineResult {
  state: LearningSessionState;
  outcome: LearningMoveOutcome;
  message?: string;
}

export interface LearningPersistenceSnapshot {
  lessonKey: string;
  module: string;
  mode: LearningMode;
  stepIndex: number;
  completed: boolean;
  score: number;
  hintsUsed: number;
  mistakes: number;
  timeSeconds: number;
  stepsCompleted: number;
  stepsTotal: number;
  attempts: number;
}

export interface StoredLearningProgress extends LearningPersistenceSnapshot {
  updatedAt: string;
}

export function moveInputFromStep(step: LearningStep): MoveInput | null {
  if (!step.move) return null;
  return {
    from: step.move.from,
    to: step.move.to,
    ...(step.move.promotion ? { promotion: step.move.promotion } : {}),
  };
}

export function moveInputsMatch(a: MoveInput, b: MoveInput): boolean {
  return (
    a.from === b.from &&
    a.to === b.to &&
    (a.promotion ?? null) === (b.promotion ?? null)
  );
}
