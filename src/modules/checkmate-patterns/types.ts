export const CHECKMATE_PATTERN_DIFFICULTIES = [
  "BEGINNER",
  "INTERMEDIATE",
  "ADVANCED",
] as const;

export type CheckmatePatternDifficulty =
  (typeof CHECKMATE_PATTERN_DIFFICULTIES)[number];

export type CheckmatePatternKind = "checkmate-pattern" | "attacking-motif";

export const CHECKMATE_EXERCISE_TYPES = [
  "identify-pattern",
  "find-mating-move",
  "complete-combination",
  "mate-in-1",
  "mate-in-2",
  "mate-in-3",
  "advanced-mating-net",
  "attacking-sacrifice",
] as const;

export type CheckmateExerciseType = (typeof CHECKMATE_EXERCISE_TYPES)[number];

export interface CheckmatePatternAnnotation {
  ply: number;
  san: string;
  text: string;
}

export interface CheckmateDefensiveAlternative {
  defense: string;
  refutation: string;
}

export interface CheckmatePracticeExercise {
  id: string;
  type: CheckmateExerciseType;
  title: string;
  prompt: string;
  fen: string;
  userSide?: "WHITE" | "BLACK";
  /** Verified SAN solution lines. For identify-pattern exercises this is empty. */
  solutionLines: string[][];
  hints: string[];
  explanation: string;
}

export interface CheckmatePatternDefinition {
  slug: string;
  name: string;
  difficulty: CheckmatePatternDifficulty;
  kind: CheckmatePatternKind;
  order: number;
  tagline: string;
  description: string;
  startFen: string;
  moves: string[];
  annotations: CheckmatePatternAnnotation[];
  tacticalExplanation: string;
  pieceCoordination: string;
  whyDefenseFails: string;
  alternativeDefenses: CheckmateDefensiveAlternative[];
  practiceExercises: CheckmatePracticeExercise[];
  sourceName: string;
  sourceUrl?: string;
  sourceLicense: string;
  sourceNotes: string;
}

export interface CheckmatePatternsContentFile {
  version: number;
  patterns: CheckmatePatternDefinition[];
}

export interface CheckmateIdentifyOption {
  patternSlug: string;
  name: string;
}

export interface CheckmatePracticeExerciseClient {
  id: string;
  patternSlug: string;
  patternName: string;
  difficulty: CheckmatePatternDifficulty;
  type: CheckmateExerciseType;
  title: string;
  prompt: string;
  fen: string;
  userSide: "WHITE" | "BLACK";
  hints: string[];
  options?: CheckmateIdentifyOption[];
  /** True when the exercise is about an attacking motif rather than a forced mate. */
  isMotif?: boolean;
}

export interface CheckmatePatternSummary {
  slug: string;
  name: string;
  difficulty: CheckmatePatternDifficulty;
  kind: CheckmatePatternKind;
  tagline: string;
  estimatedMinutes: number;
  exerciseCount: number;
  mastery: number;
  attempts: number;
  correct: number;
  accuracy: number;
  completed: boolean;
}

export interface CheckmateAttemptFeedback {
  correct: boolean;
  message: string;
  explanation?: string;
  solutionSan?: string[];
  matchedLine?: number;
  exerciseId: string;
  complete?: boolean;
  autoReply?: { uci: string; san: string };
}

export interface CheckmateMasteryOverview {
  attempted: number;
  totalExercises: number;
  accuracy: number;
  mastery: number;
  patternsStarted: number;
  patternsMastered: number;
}

export interface CheckmatePatternProgressView {
  attempts: number;
  correct: number;
  mastery: number;
  accuracy: number;
  completed: boolean;
  lastPracticedAt: string | null;
}

export interface CheckmatePatternDetailView {
  id: string;
  slug: string;
  name: string;
  difficulty: CheckmatePatternDifficulty;
  kind: CheckmatePatternKind;
  tagline: string;
  description: string;
  startFen: string;
  moves: string[];
  annotations: CheckmatePatternAnnotation[];
  tacticalExplanation: string;
  pieceCoordination: string;
  whyDefenseFails: string;
  alternativeDefenses: CheckmateDefensiveAlternative[];
  exercises: CheckmatePracticeExerciseClient[];
  sourceName: string;
  sourceUrl: string | null;
  sourceLicense: string;
  sourceNotes: string;
  progress: CheckmatePatternProgressView;
}

export interface CheckmateLandingOverview {
  totalPatterns: number;
  totalExercises: number;
  patternsStarted: number;
  patternsCompleted: number;
  masteryAverage: number;
  accuracy: number;
}

export interface CheckmateLandingData {
  hasContent: boolean;
  overview: CheckmateLandingOverview;
  patterns: CheckmatePatternSummary[];
}

export interface CheckmateExerciseStatus {
  attempted: boolean;
  solved: boolean;
  attempts: number;
  correct: number;
}

export interface CheckmatePracticeData {
  hasContent: boolean;
  overview: CheckmateMasteryOverview;
  exercises: CheckmatePracticeExerciseClient[];
  statusByExercise: Record<string, CheckmateExerciseStatus>;
}
