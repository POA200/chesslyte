import type {
  ActivityModuleName,
  ActivityResultName,
  ActivityTypeName,
} from "./types";

export interface XpRule {
  amount: number;
  description: string;
}

/**
 * Central configurable XP rules. Keep XP separate from chess/puzzle ratings
 * and always award it through the server-side activity tracker.
 */
export const XP_RULES = {
  puzzleSolved: { amount: 5, description: "Solve a puzzle for the first time." },
  puzzleRushCompleted: { amount: 15, description: "Complete a Puzzle Rush session." },
  puzzleSurvivalCompleted: { amount: 15, description: "Complete a Puzzle Survival session." },
  openingPractice: { amount: 5, description: "Complete a clean opening practice line (once per line per day)." },
  openingTrap: { amount: 8, description: "Complete an opening trap lesson/practice/defense (once per trap mode)." },
  middlegameLesson: { amount: 25, description: "Complete a middlegame lesson." },
  endgameLesson: { amount: 25, description: "Complete an endgame lesson." },
  checkmateExercise: { amount: 5, description: "Solve a checkmate exercise for the first time." },
  styleExercise: { amount: 5, description: "Solve a chess style exercise for the first time." },
  styleAssessment: { amount: 15, description: "Complete the optional chess style assessment." },
  multiplayerWin: { amount: 20, description: "Win a completed multiplayer game." },
  multiplayerDraw: { amount: 10, description: "Draw a completed multiplayer game." },
  multiplayerLoss: { amount: 5, description: "Finish a multiplayer game." },
  gameAnalysis: { amount: 5, description: "Complete a game analysis (once per day)." },
} as const satisfies Record<string, XpRule>;

export const DEFAULT_ACTIVITY_DURATION_SECONDS: Record<ActivityTypeName, number> = {
  PUZZLE: 60,
  PUZZLE_RUSH: 180,
  PUZZLE_SURVIVAL: 180,
  OPENING_PRACTICE: 90,
  OPENING_TRAP: 120,
  MIDDLEGAME_LESSON: 180,
  ENDGAME_LESSON: 180,
  CHECKMATE_EXERCISE: 60,
  STYLE_EXERCISE: 60,
  STYLE_ASSESSMENT: 300,
  MULTIPLAYER_GAME: 300,
  GAME_ANALYSIS: 180,
};

export function xpAmountForActivity(
  type: ActivityTypeName,
  module: ActivityModuleName,
  result: ActivityResultName,
): number {
  if (type === "PUZZLE") {
    return result === "SUCCESS" ? XP_RULES.puzzleSolved.amount : 0;
  }
  if (type === "PUZZLE_RUSH") {
    return result === "SUCCESS" ? XP_RULES.puzzleRushCompleted.amount : 0;
  }
  if (type === "PUZZLE_SURVIVAL") {
    return result === "SUCCESS" ? XP_RULES.puzzleSurvivalCompleted.amount : 0;
  }
  if (type === "OPENING_PRACTICE") {
    return result === "SUCCESS" ? XP_RULES.openingPractice.amount : 0;
  }
  if (type === "OPENING_TRAP") {
    return result === "SUCCESS" ? XP_RULES.openingTrap.amount : 0;
  }
  if (type === "MIDDLEGAME_LESSON") {
    return result === "SUCCESS" ? XP_RULES.middlegameLesson.amount : 0;
  }
  if (type === "ENDGAME_LESSON") {
    return result === "SUCCESS" ? XP_RULES.endgameLesson.amount : 0;
  }
  if (type === "CHECKMATE_EXERCISE") {
    return result === "SUCCESS" ? XP_RULES.checkmateExercise.amount : 0;
  }
  if (type === "STYLE_EXERCISE") {
    return result === "SUCCESS" ? XP_RULES.styleExercise.amount : 0;
  }
  if (type === "STYLE_ASSESSMENT") {
    return result === "SUCCESS" ? XP_RULES.styleAssessment.amount : 0;
  }
  if (type === "GAME_ANALYSIS") {
    return result === "SUCCESS" ? XP_RULES.gameAnalysis.amount : 0;
  }
  if (type === "MULTIPLAYER_GAME" || module === "MULTIPLAYER") {
    if (result === "SUCCESS") return XP_RULES.multiplayerWin.amount;
    if (result === "DRAW") return XP_RULES.multiplayerDraw.amount;
    return XP_RULES.multiplayerLoss.amount;
  }
  return 0;
}

export function defaultDurationSecondsForActivity(type: ActivityTypeName): number {
  return DEFAULT_ACTIVITY_DURATION_SECONDS[type];
}

/** Transient per-user XP multiplier hooks can be layered here for future challenges. */
export function xpMultiplierFor(_input: {
  userId: string;
  type: ActivityTypeName;
  dayKey: string;
}): number {
  return 1;
}
