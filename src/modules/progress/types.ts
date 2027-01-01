export type ActivityTypeName =
  | "PUZZLE"
  | "PUZZLE_RUSH"
  | "PUZZLE_SURVIVAL"
  | "OPENING_PRACTICE"
  | "OPENING_TRAP"
  | "MIDDLEGAME_LESSON"
  | "ENDGAME_LESSON"
  | "CHECKMATE_EXERCISE"
  | "STYLE_EXERCISE"
  | "STYLE_ASSESSMENT"
  | "MULTIPLAYER_GAME"
  | "GAME_ANALYSIS";

export type ActivityModuleName =
  | "PUZZLES"
  | "OPENINGS"
  | "OPENING_TRAPS"
  | "MIDDLEGAME"
  | "ENDGAME"
  | "CHECKMATE_PATTERNS"
  | "CHESS_STYLES"
  | "MULTIPLAYER"
  | "ANALYSIS";

export type ActivityResultName = "SUCCESS" | "FAILURE" | "DRAW";

export const ACTIVITY_TYPE_LABELS: Record<ActivityTypeName, string> = {
  PUZZLE: "Puzzle training",
  PUZZLE_RUSH: "Puzzle Rush",
  PUZZLE_SURVIVAL: "Puzzle Survival",
  OPENING_PRACTICE: "Opening practice",
  OPENING_TRAP: "Opening trap practice",
  MIDDLEGAME_LESSON: "Middlegame lesson",
  ENDGAME_LESSON: "Endgame lesson",
  CHECKMATE_EXERCISE: "Checkmate exercise",
  STYLE_EXERCISE: "Chess style exercise",
  STYLE_ASSESSMENT: "Chess style assessment",
  MULTIPLAYER_GAME: "Multiplayer game",
  GAME_ANALYSIS: "Game analysis",
};

export const ACTIVITY_MODULE_LABELS: Record<ActivityModuleName, string> = {
  PUZZLES: "Puzzles",
  OPENINGS: "Openings",
  OPENING_TRAPS: "Opening traps",
  MIDDLEGAME: "Middlegame",
  ENDGAME: "Endgames",
  CHECKMATE_PATTERNS: "Checkmate patterns",
  CHESS_STYLES: "Chess styles",
  MULTIPLAYER: "Multiplayer",
  ANALYSIS: "Analysis",
};

export const ACTIVITY_RESULT_LABELS: Record<ActivityResultName, string> = {
  SUCCESS: "Completed",
  FAILURE: "Not completed",
  DRAW: "Draw",
};

/** Manual lesson-completion toggles are not counted as solved exercises. */
export function isManualLessonEvent(row: {
  sourceId: string | null;
  eventKey?: string | null;
}): boolean {
  return Boolean(
    row.sourceId?.startsWith("manual:") ||
      row.eventKey?.startsWith("lesson-manual:"),
  );
}
