import type { Color, Difficulty, PlayingStyle } from "@/generated/prisma/enums";

export type TrapSide = "WHITE" | "BLACK";

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
};

export const STYLE_LABELS: Record<PlayingStyle, string> = {
  CLASSICAL: "Classical",
  ROMANTIC: "Romantic",
  POSITIONAL: "Positional",
  HYPERMODERN: "Hypermodern",
  DYNAMIC: "Dynamic",
  SYSTEM: "System",
  SOLID: "Solid",
  GAMBIT: "Gambit",
};

export const SIDE_LABELS: Record<Color, string> = {
  WHITE: "White",
  BLACK: "Black",
};

export const DIFFICULTY_ORDER: readonly Difficulty[] = [
  "BEGINNER",
  "INTERMEDIATE",
  "ADVANCED",
];

export const STYLE_ORDER: readonly PlayingStyle[] = [
  "CLASSICAL",
  "POSITIONAL",
  "SOLID",
  "DYNAMIC",
  "HYPERMODERN",
  "ROMANTIC",
  "SYSTEM",
  "GAMBIT",
];

export interface MoveAnnotation {
  ply: number;
  san: string;
  text: string;
}

export interface CuratedVariation {
  name: string;
  ecoCode?: string;
  isMainLine?: boolean;
  moves: string;
  description?: string;
  annotations: MoveAnnotation[];
}

export interface CuratedOpening {
  slug: string;
  name: string;
  family: string;
  ecoCode: string;
  side: TrapSide;
  difficulty: Difficulty;
  style: PlayingStyle;
  popularity: number;
  recommendedSkill: string;
  description: string;
  history?: string;
  strategicPlans: string[];
  pawnStructures: string[];
  tacticalMotifs: string[];
  strengths: string[];
  weaknesses: string[];
  commonMistakes: string[];
  lichessPrefixes: string[];
  variations: CuratedVariation[];
  references: string[];
}

export interface TrapContent {
  slug: string;
  title: string;
  openingSlug: string | null;
  openingLabel: string;
  ecoCode?: string;
  side: TrapSide;
  difficulty: Difficulty;
  description: string;
  moves: string[];
  criticalMistakePly: number;
  criticalMistakeText: string;
  punishmentText: string;
  explanation: string;
  defenseMoves: string[];
  defensiveContinuation: string;
  moveExplanations: MoveAnnotation[];
  sourceName: string;
  sourceUrl: string;
  sourceLicense: string;
  sourceNotes: string;
}

export interface ReferenceLine {
  eco: string;
  name: string;
  family: string;
  side: TrapSide;
  moves: string[];
  pgn: string;
  finalFen: string;
  moveExplanations: MoveAnnotation[];
  sourceName: string;
  sourceUrl: string;
  sourceLicense: string;
  sourceNotes: string;
}

export interface TrapPracticeStep {
  /** 1-based ply in the full trap line. */
  ply: number;
  san: string;
  /** The move the learner must find. */
  trapMove: boolean;
  fenBefore: string;
}

export interface TrapDefenseStep {
  ply: number;
  san: string;
  /** The move the learner must play in defence mode. */
  userMove: boolean;
  fenBefore: string;
}

export const OPENING_SOURCE_URL =
  "https://github.com/lichess-org/chess-openings";
export const OPENING_SOURCE_NAME = "Lichess chess-openings database";
export const OPENING_SOURCE_LICENSE = "CC0 1.0 Universal (Public Domain)";
export const OPENING_SOURCE_COMMIT =
  "48a8c0e733facfdc9a3723fe882e51ec28014074";
