import type { EngineScore } from "@/modules/engine/types";

export type AiExplanationStyle = "BEGINNER" | "ADVANCED";

export const AI_EXPLANATION_STYLES: readonly AiExplanationStyle[] = [
  "BEGINNER",
  "ADVANCED",
] as const;

export const AI_STYLE_LABELS: Record<AiExplanationStyle, string> = {
  BEGINNER: "Beginner-friendly",
  ADVANCED: "Advanced",
};

export type AiTask =
  | "chat"
  | "explain-position"
  | "explain-move"
  | "explain-variation"
  | "explain-opening"
  | "explain-tactic"
  | "explain-endgame"
  | "review-game"
  | "training-recommendation";

export const AI_TASK_LABELS: Record<AiTask, string> = {
  chat: "Ask a question",
  "explain-position": "Explain this position",
  "explain-move": "Explain this move",
  "explain-variation": "Explain this variation",
  "explain-opening": "Explain this opening",
  "explain-tactic": "Explain this tactic",
  "explain-endgame": "Explain this endgame",
  "review-game": "Review my game",
  "training-recommendation": "Give me a training recommendation",
};

export interface AiEngineLine {
  multipv: number;
  depth: number;
  score: EngineScore | null;
  pv: string[];
  pvSan?: string[];
}

export interface AiEngineContext {
  source: "stockfish";
  fen: string;
  depth: number;
  score: EngineScore | null;
  bestMove?: string | null;
  pv?: string[];
  pvSan?: string[];
  lines?: AiEngineLine[];
}

export interface AiLessonContext {
  title: string;
  summary?: string;
  category?: string;
  keyPoints?: string[];
}

export interface AiPuzzleContext {
  objective?: string;
  theme?: string;
}

export interface AiReviewMoment {
  ply: number;
  moveNumber: number;
  color: "white" | "black";
  san: string;
  uci: string;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  depth: number;
  evalBeforeWhite: number | null;
  evalAfterWhite: number | null;
  evalBeforeLabel: string;
  evalAfterLabel: string;
  lossCp: number | null;
  classification: "best" | "good" | "inaccuracy" | "mistake" | "blunder";
  pvSan: string[];
}

export interface AiGameReviewContext {
  whiteName: string;
  blackName: string;
  result: string;
  timeControl: string;
  plies: number;
  analyzedMoments: number;
  depth: number;
  note: string;
  moments: AiReviewMoment[];
}

export interface AiContext {
  fen?: string;
  pgn?: string;
  moves?: string[];
  selectedMove?: string;
  openingName?: string;
  lesson?: AiLessonContext;
  puzzle?: AiPuzzleContext;
  engine?: AiEngineContext;
  userLevel?: string;
  previousMistakes?: string[];
  review?: AiGameReviewContext;
  recommendations?: CoachPlan;
}

export interface AiUiContext extends AiContext {
  pathname?: string;
}

export type AiConversationKind = "GENERAL" | "REVIEW" | "COACH" | "CONTEXTUAL";

export interface AiConversationSummary {
  id: string;
  title: string;
  kind: AiConversationKind;
  explanationStyle: AiExplanationStyle;
  updatedAt: string;
  messageCount: number;
}

export interface AiConversationMessage {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  createdAt: string;
  model?: string | null;
}

export interface AiConversationDetail {
  id: string;
  title: string;
  kind: AiConversationSummary["kind"];
  explanationStyle: AiExplanationStyle;
  updatedAt: string;
  messages: AiConversationMessage[];
}

export interface AiSettingsData {
  enabled: boolean;
  explanationStyle: AiExplanationStyle;
  showFloatingAssistant: boolean;
}

export interface AiStatusData {
  configured: boolean;
  provider: string;
  model: string | null;
  baseUrl: string | null;
  settings: AiSettingsData;
}

export interface AiUsageSummary {
  requestsToday: number;
  failedToday: number;
  inputTokensToday: number;
  outputTokensToday: number;
  requestsTotal: number;
}

export interface AiUsageInfo {
  inputTokens: number;
  outputTokens: number;
  model: string;
  latencyMs: number;
}

export type AiErrorCode =
  | "not_configured"
  | "disabled"
  | "rate_limited"
  | "invalid_request"
  | "timeout"
  | "upstream"
  | "invalid_response"
  | "engine_unavailable"
  | "not_found"
  | "unknown";

export interface CoachPlanRecommendation {
  id: string;
  category:
    | "tactics"
    | "opening"
    | "middlegame"
    | "endgame"
    | "checkmate"
    | "styles"
    | "multiplayer";
  title: string;
  reason: string;
  href: string;
  estimatedMinutes?: number;
}

export interface CoachThemeStat {
  theme: string;
  label: string;
  attempts: number;
  solved: number;
  accuracy: number;
}

export interface CoachPlan {
  generatedAt: string;
  level: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
  levelReason: string;
  summary: string;
  weakTacticalThemes: CoachThemeStat[];
  recommendations: CoachPlanRecommendation[];
  stats: {
    puzzleRating: number;
    puzzlesAttempted: number;
    puzzlesSolved: number;
    lessonsCompleted: number;
    gamesPlayed: number;
    styleProfile: { styleName: string; share: number }[];
  };
}
