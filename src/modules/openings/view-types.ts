import type { Color, Difficulty, PlayingStyle } from "@/generated/prisma/enums";
import type { MoveAnnotation, TrapSide } from "./types";

export interface SerializedPracticeProgress {
  attempts: number;
  correct: number;
  streak: number;
  bestStreak: number;
  mastery: number;
  easeFactor: number;
  intervalDays: number;
  lastPracticedAt: string | null;
  nextReviewAt: string | null;
}

export interface OpeningLibraryItem {
  id: string;
  slug: string;
  name: string;
  family: string;
  ecoCode: string | null;
  side: Color;
  difficulty: Difficulty | null;
  style: PlayingStyle | null;
  popularity: number | null;
  isCurated: boolean;
  recommendedSkill: string | null;
  description: string;
  variationCount: number;
  referenceLineCount: number;
  favorite: boolean;
  completed: boolean;
}

export interface OpeningVariationView {
  id: string;
  slug: string;
  name: string;
  ecoCode: string | null;
  moves: string;
  fen: string | null;
  description: string | null;
  isMainLine: boolean;
  isCurated: boolean;
  sortOrder: number;
  annotations: MoveAnnotation[];
  sourceName: string | null;
  sourceUrl: string | null;
  sourceLicense: string | null;
}

export interface OpeningDetailView {
  id: string;
  slug: string;
  name: string;
  family: string;
  ecoCode: string | null;
  side: Color;
  difficulty: Difficulty | null;
  style: PlayingStyle | null;
  popularity: number | null;
  recommendedSkill: string | null;
  description: string;
  history: string | null;
  strategicPlans: string[];
  pawnStructures: string[];
  tacticalMotifs: string[];
  strengths: string[];
  weaknesses: string[];
  commonMistakes: string[];
  mainLineMoves: string | null;
  isCurated: boolean;
  sourceName: string | null;
  sourceUrl: string | null;
  sourceLicense: string | null;
  sourceNotes: string | null;
  sourceRetrievedAt: string | null;
  favorite: boolean;
  completed: boolean;
  curatedVariations: OpeningVariationView[];
  referenceVariations: OpeningVariationView[];
  referenceTotal: number;
}

export interface TrapLibraryItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  openingLabel: string | null;
  openingSlug: string | null;
  ecoCode: string | null;
  side: TrapSide | null;
  difficulty: Difficulty;
  isVerified: boolean;
  learnCompleted: boolean;
  practiceCompleted: boolean;
  defenseCompleted: boolean;
  attempts: number;
  correct: number;
  moveCount: number;
}

export interface TrapDetailView extends TrapLibraryItem {
  startingFen: string;
  moves: string;
  pgn: string;
  criticalMistakePly: number;
  criticalMistake: string;
  punishment: string;
  explanation: string;
  defenseMoves: string;
  defensiveContinuation: string;
  moveExplanations: MoveAnnotation[];
  tags: string[];
  sourceName: string | null;
  sourceUrl: string | null;
  sourceLicense: string | null;
  sourceNotes: string | null;
  openingId: string | null;
}

export interface RepertoireItemView {
  id: string;
  repertoireId: string;
  name: string;
  moves: string;
  startFen: string;
  notes: string | null;
  sortOrder: number;
  openingId: string | null;
  openingSlug: string | null;
  openingName: string | null;
  variationId: string | null;
  variationName: string | null;
  progress: SerializedPracticeProgress | null;
}

export interface RepertoireView {
  id: string;
  name: string;
  side: Color;
  description: string | null;
  itemCount: number;
  items: RepertoireItemView[];
}

export interface PracticeLineOption {
  key: string;
  targetKey: string;
  name: string;
  moves: string;
  startFen: string;
  sourceLabel: string;
  openingId: string | null;
  openingSlug: string | null;
  variationId: string | null;
  repertoireItemId: string | null;
  progress: SerializedPracticeProgress | null;
}

export interface CuratedPracticeOpening {
  id: string;
  slug: string;
  name: string;
  side: Color;
  variations: PracticeLineOption[];
}

export interface ReferenceVariationExplorerItem {
  id: string;
  name: string;
  ecoCode: string | null;
  moves: string;
  openingName: string;
  openingSlug: string;
  family: string;
  side: Color;
}
