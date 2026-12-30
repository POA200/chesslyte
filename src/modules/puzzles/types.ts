import type { Color, Difficulty, PuzzleMode } from "@/generated/prisma/enums";

export type PuzzleTrainingMode =
  | "rated"
  | "casual"
  | "theme"
  | "daily"
  | "custom"
  | "mistake"
  | "solved"
  | "recommended";

export type PuzzleAttemptMode = PuzzleTrainingMode | "rush" | "survival";

export const PUZZLE_MODE_LABELS: Record<PuzzleTrainingMode, string> = {
  rated: "Rated",
  casual: "Casual",
  theme: "Theme practice",
  daily: "Daily challenge",
  custom: "Custom session",
  mistake: "Mistake review",
  solved: "Previously solved",
  recommended: "Recommended",
};

export const PUZZLE_MODE_DESCRIPTIONS: Record<PuzzleTrainingMode, string> = {
  rated: "Rated puzzles adjust your Elo-style puzzle rating on first attempt.",
  casual: "Unrated puzzles with no effect on your puzzle rating.",
  theme: "Focus on a specific tactical theme from the real puzzle database.",
  daily: "One featured puzzle selected for today's date from the database.",
  custom: "Choose difficulty, theme, rating range, and session length.",
  mistake: "Revisit puzzles you have attempted but not solved yet.",
  solved: "Review puzzles you have solved before, without changing your rating.",
  recommended: "Puzzles chosen from your rating, weak themes, and history.",
};

export const TRAINING_TO_PUZZLE_MODE: Record<PuzzleTrainingMode, PuzzleMode> = {
  rated: "RATED",
  casual: "CASUAL",
  theme: "THEME",
  daily: "DAILY",
  custom: "CUSTOM",
  mistake: "MISTAKE_REVIEW",
  solved: "SOLVED_REVIEW",
  recommended: "RECOMMENDED",
};

export const PUZZLE_MODE_DB_LABELS: Record<PuzzleMode, string> = {
  RATED: "Rated",
  CASUAL: "Casual",
  RUSH: "Puzzle Rush",
  SURVIVAL: "Survival",
  THEME: "Theme practice",
  DAILY: "Daily challenge",
  CUSTOM: "Custom session",
  MISTAKE_REVIEW: "Mistake review",
  SOLVED_REVIEW: "Previously solved",
  RECOMMENDED: "Recommended",
};

export const PUZZLE_DIFFICULTY_LABELS: Record<Difficulty, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
};

export const PUZZLE_SIDE_LABELS: Record<Color, string> = {
  WHITE: "White",
  BLACK: "Black",
};

export const PUZZLE_DIFFICULTIES: readonly Difficulty[] = [
  "BEGINNER",
  "INTERMEDIATE",
  "ADVANCED",
];

export function isPuzzleTrainingMode(value: unknown): value is PuzzleTrainingMode {
  return (
    typeof value === "string" &&
    value in TRAINING_TO_PUZZLE_MODE
  );
}

export function trainingModeToDb(mode: PuzzleTrainingMode): PuzzleMode {
  return TRAINING_TO_PUZZLE_MODE[mode];
}

export function attemptModeToDb(mode: PuzzleAttemptMode): PuzzleMode {
  if (mode === "rush") return "RUSH";
  if (mode === "survival") return "SURVIVAL";
  return TRAINING_TO_PUZZLE_MODE[mode];
}

/**
 * Lichess puzzle FENs are positions before the opponent's setup move, so the
 * solving side is the opposite of the FEN side to move.
 */
export function puzzleSideFromFen(fen: string): Color {
  return fen.split(" ")[1] === "b" ? "WHITE" : "BLACK";
}

export interface PuzzleLineMove {
  uci: string;
  san: string;
  from: string;
  to: string;
  color: "white" | "black";
  moveNumber: number;
  fenBefore: string;
  fenAfter: string;
}

export interface PuzzleSolution {
  linesSan: string[][];
  linesUci: string[][];
  mainLineSan: string[];
  mainLineUci: string[];
  explanation: string;
  finalFen: string;
  sourceName: string | null;
  sourceUrl: string | null;
  sourceLicense: string | null;
  sourceNotes: string | null;
}

export interface PuzzleSetupMove {
  uci: string;
  san: string;
  from: string;
  to: string;
  promotion: string | null;
  color: "white" | "black";
  moveNumber: number;
  fenAfter: string;
}

export interface PuzzleClientPayload {
  id: string;
  externalId: string | null;
  /** Original Lichess FEN (position before the opponent's setup move). */
  fen: string;
  rating: number;
  ratingDeviation: number;
  popularity: number;
  nbPlays: number;
  difficulty: Difficulty;
  /** The side that must solve the puzzle (not necessarily the raw FEN side to move). */
  sideToMove: Color;
  /** Opponent setup move applied automatically before the solver moves. */
  setupMove: PuzzleSetupMove | null;
  /** Position after the setup move where the solver starts. */
  setupFen: string;
  themes: string[];
  themeLabels: string[];
  categories: string[];
  categoryLabels: string[];
  primaryCategory: string | null;
  objective: string;
  gameUrl: string | null;
  openingTags: string[];
  dailyDate: string | null;
  sourceName: string | null;
  sourceUrl: string | null;
  sourceLicense: string | null;
  sourceNotes: string | null;
}

export interface PuzzleRatingSnapshot {
  rating: number;
  peakRating: number;
  delta: number;
  rated: boolean;
  reason: string;
  before: number;
  after: number;
}

export interface PuzzleProgressSummary {
  attempts: number;
  solved: boolean;
  solvedAttempts: number;
  hintsUsed: number;
  bestTimeSeconds: number | null;
  ratedAttempted: boolean;
}

export interface PuzzleMoveSubmissionResult {
  result: "correct" | "solved" | "incorrect";
  /** Wrong move can be retried without ending the puzzle. */
  retryable?: boolean;
  userMove: PuzzleLineMove;
  opponentReply?: PuzzleLineMove;
  fenAfterUser: string;
  fen: string;
  lastMove: { from: string; to: string };
  solution?: PuzzleSolution;
  rating?: PuzzleRatingSnapshot;
  progress?: PuzzleProgressSummary;
  duplicate?: boolean;
}

export interface PuzzleHintResult {
  uci: string;
  san: string;
  from: string;
  to: string;
}

export interface PuzzleSelectionFilters {
  theme?: string | null;
  difficulty?: Difficulty | null;
  ratingMin?: number | null;
  ratingMax?: number | null;
  puzzleId?: string | null;
  excludeIds?: string[];
  sessionId?: string | null;
}

export interface PuzzleSelectionResult {
  puzzle: PuzzleClientPayload | null;
  reason: "ok" | "exhausted" | "no-mistakes" | "no-solved" | "not-found";
  focusThemes?: string[];
  message?: string;
}

export interface PuzzleThemePerformance {
  categoryId: string;
  attempts: number;
  solvedAttempts: number;
  accuracy: number;
  averageTimeSeconds: number | null;
}

export interface PuzzleThemeExplorerItem {
  id: string;
  label: string;
  description: string;
  puzzleCount: number;
  averageRating: number | null;
  minRating: number | null;
  maxRating: number | null;
  user: PuzzleThemePerformance | null;
}

export interface PuzzleRatingHistoryPoint {
  id: string;
  rating: number;
  ratingBefore: number;
  ratingChange: number;
  recordedAt: string;
  puzzleId: string | null;
  puzzleExternalId: string | null;
  puzzleRating: number | null;
  mode: PuzzleMode;
}

export interface PuzzleAttemptHistoryItem {
  id: string;
  puzzleId: string;
  externalId: string | null;
  puzzleRating: number;
  difficulty: Difficulty;
  themes: string[];
  themeLabels: string[];
  categories: string[];
  solved: boolean;
  mode: PuzzleMode;
  rated: boolean;
  ratingBefore: number | null;
  ratingAfter: number | null;
  ratingDelta: number | null;
  timeSpentSeconds: number | null;
  hintsUsed: number;
  attemptedAt: string;
}

export interface PuzzleSessionHistoryItem {
  id: string;
  mode: PuzzleMode;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
  score: number;
  attempted: number;
  solved: number;
  bestStreak: number;
}

export interface DailyActivityPoint {
  date: string;
  attempts: number;
  solved: number;
}

export interface PuzzleDashboardData {
  stats: {
    rating: number;
    peakRating: number;
    ratedAttempts: number;
    ratedSolved: number;
    ratedAccuracy: number;
    totalAttempts: number;
    totalSolvedAttempts: number;
    accuracy: number;
    averageSolveTimeSeconds: number | null;
    uniqueSolved: number;
    averageTimeSeconds: number | null;
  };
  themePerformance: PuzzleThemeExplorerItem[];
  strongestThemes: PuzzleThemeExplorerItem[];
  weakestThemes: PuzzleThemeExplorerItem[];
  ratingHistory: PuzzleRatingHistoryPoint[];
  dailyActivity: DailyActivityPoint[];
  recentAttempts: PuzzleAttemptHistoryItem[];
  mistakeCount: number;
  solvedCount: number;
  recommendedFocusThemes: string[];
  recommendedFocusLabels: string[];
  dailyPuzzle: PuzzleClientPayload | null;
  dataset: {
    totalPuzzles: number;
    minRating: number | null;
    maxRating: number | null;
    sourceName: string | null;
    sourceUrl: string | null;
    sourceLicense: string | null;
    retrievedAt: string | null;
  };
}
