import type { Difficulty } from "@/generated/prisma/enums";
import type { AcademyLevel, AcademyTrack } from "./curriculum";

export type AcademyExerciseKind = "best-move" | "play-vs-engine";

export type AcademyEvaluationKind = "strategic" | "tactical" | "technical";

export type AcademyObjectiveType =
  | "CHECKMATE"
  | "WIN"
  | "PROMOTION"
  | "DRAW"
  | "SURVIVE"
  | "PRACTICE";

export type AcademyCandidateVerdict = "best" | "playable" | "inferior";

export interface AcademyExampleAnnotation {
  ply: number;
  san: string;
  text: string;
}

export interface AcademyExample {
  title: string;
  description: string;
  /** Defaults to the standard starting position when omitted. */
  startFen?: string;
  moves: string[];
  annotations: AcademyExampleAnnotation[];
}

export interface AcademyCommonMistake {
  mistake: string;
  correction: string;
}

export interface AcademyCandidateMove {
  san: string;
  verdict: AcademyCandidateVerdict;
  explanation: string;
}

export interface AcademyBestMoveExercise {
  kind: "best-move";
  prompt: string;
  fen: string;
  objective: string;
  evaluationKind: "strategic" | "tactical";
  acceptedMoves: string[];
  candidateMoves: AcademyCandidateMove[];
  planPoints: string[];
  hints: string[];
  explanation: string;
}

export interface AcademyEngineSettings {
  skillLevel: number;
  depth: number;
  movetimeMs: number;
}

export interface AcademyEngineDrillExercise {
  kind: "play-vs-engine";
  prompt: string;
  fen: string;
  objective: string;
  evaluationKind: "technical" | "strategic" | "tactical";
  objectiveType: AcademyObjectiveType;
  /** Side the learner controls. Defaults to the side to move in the FEN. */
  userSide?: "WHITE" | "BLACK";
  /** Total plies to survive/play for SURVIVE, PRACTICE, and optionally DRAW. */
  targetPlies?: number;
  planPoints: string[];
  hints: string[];
  explanation: string;
  engine?: AcademyEngineSettings;
}

export type AcademyExercise = AcademyBestMoveExercise | AcademyEngineDrillExercise;

export interface AcademyLessonContent {
  slug: string;
  track: AcademyTrack;
  title: string;
  category: string;
  level: AcademyLevel;
  estimatedMinutes: number;
  summary: string;
  objective: string;
  explanation: string;
  examples: AcademyExample[];
  commonMistakes: AcademyCommonMistake[];
  exercise: AcademyExercise;
  sourceName: string;
  sourceUrl?: string;
  sourceLicense: string;
  sourceNotes: string;
}

export interface AcademyContentFile {
  track: AcademyTrack;
  lessons: AcademyLessonContent[];
}

export const ACADEMY_OBJECTIVE_LABELS: Record<AcademyObjectiveType, string> = {
  CHECKMATE: "Deliver checkmate",
  WIN: "Win the position",
  PROMOTION: "Promote a pawn",
  DRAW: "Hold the draw",
  SURVIVE: "Hold the position",
  PRACTICE: "Complete the practice sequence",
};

export const ACADEMY_EVALUATION_LABELS: Record<AcademyEvaluationKind, string> = {
  strategic: "Strategic assessment",
  tactical: "Tactical assessment",
  technical: "Technical assessment",
};

export const ACADEMY_EVALUATION_NOTES: Record<AcademyEvaluationKind, string> = {
  strategic:
    "Strategic exercises judge the plan against this lesson's criteria. Several moves can be objectively playable, and the engine evaluation is reference information rather than the only definition of correctness.",
  tactical:
    "Tactical exercises ask for the move that meets the concrete tactical objective. Check forcing lines and verify that the opponent's replies fail before playing.",
  technical:
    "Technical endgame drills are evaluated against a clear objective (for example promote, mate, draw, or survive a set number of plies). Engine feedback is used to review your technique.",
};

export const MAX_ACADEMY_MASTERY = 5;

export const ACADEMY_MASTERY_DESCRIPTION =
  "Mastery grows from 0 to 5. Each successful exercise or drill completion adds one mastery point (up to 5); failed attempts are recorded and count toward accuracy but do not increase mastery. A lesson is marked complete after its exercise objective is achieved or when you mark it complete manually.";

export function difficultyFromLevel(level: AcademyLevel): Difficulty {
  if (level === "BEGINNER") return "BEGINNER";
  if (level === "INTERMEDIATE") return "INTERMEDIATE";
  return "ADVANCED";
}

export interface AcademyProgressSummary {
  attempts: number;
  correct: number;
  mastery: number;
  exerciseCompleted: boolean;
  completed: boolean;
  bestTimeSeconds: number | null;
  lastPracticedAt: string | null;
}

export interface AcademyLessonSummary {
  id: string;
  slug: string;
  track: AcademyTrack;
  title: string;
  summary: string;
  category: string;
  categoryLabel: string;
  level: AcademyLevel;
  levelLabel: string;
  estimatedMinutes: number;
  objective: string;
  exerciseKind: AcademyExerciseKind;
  evaluationKind: AcademyEvaluationKind;
  objectiveType: AcademyObjectiveType | null;
  completed: boolean;
  mastery: number;
  attempts: number;
  correct: number;
  exerciseCompleted: boolean;
  lastPracticedAt: string | null;
}

export interface AcademyPathProgress {
  id: string;
  title: string;
  description: string;
  levelLabel: string;
  totalLessons: number;
  completedLessons: number;
  masteryAverage: number;
  nextLessonSlug: string | null;
  nextLessonTitle: string | null;
}

export interface AcademyCategoryProgress {
  id: string;
  label: string;
  description: string;
  totalLessons: number;
  completedLessons: number;
  lessons: AcademyLessonSummary[];
}

export interface AcademyLandingData {
  track: AcademyTrack;
  trackTitle: string;
  totalLessons: number;
  completedLessons: number;
  exerciseCompletedLessons: number;
  masteryAverage: number;
  attempts: number;
  categories: AcademyCategoryProgress[];
  paths: AcademyPathProgress[];
  lessons: AcademyLessonSummary[];
  hasContent: boolean;
}

export interface AcademyPracticeItem {
  id: string;
  slug: string;
  title: string;
  track: AcademyTrack;
  category: string;
  categoryLabel: string;
  level: AcademyLevel;
  levelLabel: string;
  estimatedMinutes: number;
  exercise: AcademyExercise;
  progress: AcademyProgressSummary;
}

export interface AcademyLessonDetailView {
  id: string;
  track: AcademyTrack;
  content: AcademyLessonContent;
  progress: AcademyProgressSummary;
  previous: { slug: string; title: string } | null;
  next: { slug: string; title: string } | null;
  sourceName: string;
  sourceUrl: string | null;
  sourceLicense: string;
  sourceNotes: string;
}

export interface AcademyRecentAttemptItem {
  id: string;
  lessonSlug: string;
  lessonTitle: string;
  track: AcademyTrack;
  kind: string;
  success: boolean;
  createdAt: string;
}

export interface AcademyDashboardSummary {
  totalLessons: number;
  completedLessons: number;
  masteryAverage: number;
  nextLesson: {
    slug: string;
    title: string;
    track: AcademyTrack;
  } | null;
}

export interface AcademyProgressOverview {
  totalLessons: number;
  completedLessons: number;
  masteryAverage: number;
  tracks: AcademyLandingData[];
  recentAttempts: AcademyRecentAttemptItem[];
}

export interface AcademyObjectiveEvaluation {
  achieved: boolean;
  failed: boolean;
  terminal: boolean;
  finalFen: string;
  plies: number;
  userColor: "w" | "b";
  reason: string;
}

export interface AcademyBestMoveFeedback {
  correct: boolean;
  playedSan: string;
  playedUci: string;
  fenAfter: string;
  evaluationKind: "strategic" | "tactical";
  acceptedMoves: Array<{
    san: string;
    uci: string;
    verdict: AcademyCandidateVerdict;
    explanation: string;
  }>;
  candidateMoves: AcademyCandidateMove[];
  planPoints: string[];
  explanation: string;
  message: string;
  progress: AcademyProgressSummary;
  duplicate: boolean;
}
