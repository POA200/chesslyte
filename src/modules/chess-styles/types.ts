export const CHESS_STYLE_IDS = [
  "aggressive",
  "positional",
  "tactical",
  "defensive",
  "dynamic",
  "endgame-oriented",
] as const;

export type ChessStyleId = (typeof CHESS_STYLE_IDS)[number];

export const STYLE_TENDENCIES = [
  "tactical",
  "positional",
  "aggressive",
  "defensive",
  "endgame",
] as const;

export type StyleTendency = (typeof STYLE_TENDENCIES)[number];

export type StyleVerdict = "best" | "playable" | "inferior";

export interface ChessStyleTopic {
  name: string;
  summary: string;
  keyIdeas: string[];
}

export interface ChessStyleAlternativeMove {
  /** Optional position for the alternative; defaults to the example start. */
  fen?: string;
  san: string;
  verdict: StyleVerdict;
  explanation: string;
  strategicConsequence: string;
}

export interface ChessStyleAnnotation {
  ply: number;
  san: string;
  text: string;
}

export interface ChessStyleHistoricalInfo {
  white: string;
  black: string;
  event: string;
  year: number;
  result: "1-0" | "0-1" | "1/2-1/2";
  termination: "checkmate" | "resignation" | "draw" | "fragment";
}

export interface ChessStyleExample {
  id: string;
  kind: "position" | "game";
  title: string;
  description: string;
  startFen?: string;
  moves: string[];
  annotations: ChessStyleAnnotation[];
  alternatives: ChessStyleAlternativeMove[];
  historical?: ChessStyleHistoricalInfo;
  sourceName: string;
  sourceUrl?: string;
  sourceLicense: string;
  sourceNotes: string;
}

export interface ChessStyleExercise {
  id: string;
  title: string;
  prompt: string;
  fen: string;
  userSide?: "WHITE" | "BLACK";
  acceptedMoves: string[];
  candidateMoves: ChessStyleAlternativeMove[];
  hints: string[];
  explanation: string;
  strategicConsequence: string;
  planPoints: string[];
}

export interface ChessStyleDefinition {
  id: ChessStyleId;
  name: string;
  tagline: string;
  philosophy: string;
  typicalPlans: string[];
  strengths: string[];
  weaknesses: string[];
  topics: ChessStyleTopic[];
  examples: ChessStyleExample[];
  exercises: ChessStyleExercise[];
  trainingAdvice: string[];
  sourceName: string;
  sourceUrl?: string;
  sourceLicense: string;
  sourceNotes: string;
}

export interface StyleAssessmentChoice {
  id: string;
  label: string;
  description: string;
  weights: Partial<Record<StyleTendency, number>>;
}

export interface StyleAssessmentExercise {
  slug: string;
  title: string;
  prompt: string;
  fen: string;
  userSide?: "WHITE" | "BLACK";
  choices: StyleAssessmentChoice[];
}

export interface ChessStylesContentFile {
  version: number;
  styles: ChessStyleDefinition[];
  assessment: StyleAssessmentExercise[];
}

export const CHESS_STYLE_REQUIRED_TOPICS: Record<
  ChessStyleId,
  readonly string[]
> = {
  aggressive: [
    "King attacks",
    "Sacrificial attacks",
    "Initiative",
    "Open-file attacks",
    "Tactical pressure",
  ],
  positional: [
    "Improving pieces",
    "Restricting opponents",
    "Exploiting weak squares",
    "Pawn structure",
    "Long-term advantages",
  ],
  tactical: [
    "Combinations",
    "Calculation",
    "Forcing moves",
    "Candidate moves",
    "Tactical opportunities",
  ],
  defensive: [
    "Prophylaxis",
    "Defensive resources",
    "Simplification",
    "Counterattacking",
    "Fortress construction",
  ],
  dynamic: [
    "Initiative",
    "Imbalances",
    "Piece activity",
    "Complications",
    "Counterplay",
  ],
  "endgame-oriented": [
    "Favorable exchanges",
    "Simplification",
    "King activity",
    "Pawn structure preparation",
  ],
};

export interface StyleExerciseClient {
  id: string;
  styleId: ChessStyleId;
  styleSlug: string;
  styleName: string;
  title: string;
  prompt: string;
  fen: string;
  userSide: "WHITE" | "BLACK";
  hints: string[];
  candidates: Array<{ san: string }>;
}

export interface StyleExerciseFeedback {
  correct: boolean;
  message: string;
  acceptedMoves?: string[];
  explanation: string;
  strategicConsequence: string;
  planPoints: string[];
  candidateMoves: ChessStyleAlternativeMove[];
  matchedMove?: string;
}

export interface StyleAssessmentExerciseClient {
  slug: string;
  title: string;
  prompt: string;
  fen: string;
  userSide: "WHITE" | "BLACK";
  choices: Array<Pick<StyleAssessmentChoice, "id" | "label" | "description">>;
}

export interface TendencyResult {
  tendency: StyleTendency;
  label: string;
  share: number;
  weightedScore: number;
  description: string;
  styleId: ChessStyleId;
  styleName: string;
}

export interface StyleProfileSummary {
  completed: boolean;
  answered: number;
  total: number;
  results: TendencyResult[];
  weakerAreas: TendencyResult[];
  disclaimer: string;
}

export interface ChessStyleSummary {
  id: ChessStyleId;
  name: string;
  tagline: string;
  subtopicCount: number;
  exampleCount: number;
  gameCount: number;
  exerciseCount: number;
  mastery: number;
  attempts: number;
  correct: number;
  accuracy: number;
  completed: boolean;
}

export interface StyleProgressSummary {
  mastery: number;
  attempts: number;
  correct: number;
  accuracy: number;
  completed: boolean;
}

export interface ChessStyleLandingOverview {
  totalStyles: number;
  examples: number;
  historicalGames: number;
  exercises: number;
  masteredStyles: number;
  masteryAverage: number;
  assessmentAvailable: boolean;
}

export interface ChessStyleLandingData {
  hasContent: boolean;
  overview: ChessStyleLandingOverview;
  styles: ChessStyleSummary[];
}

export interface ChessStyleDetailView {
  id: string;
  lessonId: string;
  slug: string;
  name: string;
  tagline: string;
  philosophy: string;
  typicalPlans: string[];
  strengths: string[];
  weaknesses: string[];
  topics: ChessStyleTopic[];
  examples: ChessStyleExample[];
  exercises: StyleExerciseClient[];
  trainingAdvice: string[];
  sourceName: string;
  sourceUrl: string | null;
  sourceLicense: string;
  sourceNotes: string;
  progress: StyleProgressSummary;
}

export interface StyleAssessmentAnswerView {
  exerciseSlug: string;
  choiceId: string;
}

export interface StyleAssessmentPageData {
  sessionId: string | null;
  completed: boolean;
  exercises: StyleAssessmentExerciseClient[];
  answers: StyleAssessmentAnswerView[];
  profile: StyleProfileSummary | null;
}

export interface StyleProfilePageData {
  profile: StyleProfileSummary | null;
  completedAt: string | null;
  completedSessions: number;
  assessmentExercises: number;
}
