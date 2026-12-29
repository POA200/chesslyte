import type { Color, Difficulty } from "@/generated/prisma/enums";

export interface PuzzleCategoryDefinition {
  id: string;
  label: string;
  description: string;
  /** Lichess puzzle theme tags that map to this category. */
  sourceThemes: readonly string[];
}

export const PUZZLE_CATEGORY_DEFINITIONS: readonly PuzzleCategoryDefinition[] = [
  {
    id: "mate-in-1",
    label: "Mate in 1",
    description: "Find a checkmate in a single move.",
    sourceThemes: ["mateIn1"],
  },
  {
    id: "mate-in-2",
    label: "Mate in 2",
    description: "Force checkmate within two moves.",
    sourceThemes: ["mateIn2"],
  },
  {
    id: "mate-in-3",
    label: "Mate in 3",
    description: "Force checkmate within three moves.",
    sourceThemes: ["mateIn3"],
  },
  {
    id: "mate-in-4-plus",
    label: "Mate in 4+",
    description: "Longer forced mating sequences of four or more moves.",
    sourceThemes: ["mateIn4", "mateIn5"],
  },
  {
    id: "forks",
    label: "Forks",
    description: "A single piece attacks two or more targets at once.",
    sourceThemes: ["fork"],
  },
  {
    id: "pins",
    label: "Pins",
    description: "A piece is pinned to a more valuable piece or the king.",
    sourceThemes: ["pin"],
  },
  {
    id: "skewers",
    label: "Skewers",
    description: "A valuable piece is attacked and must move, exposing another behind it.",
    sourceThemes: ["skewer"],
  },
  {
    id: "discovered-attacks",
    label: "Discovered attacks",
    description: "Moving one piece uncovers an attack from another.",
    sourceThemes: ["discoveredAttack", "discoveredCheck"],
  },
  {
    id: "double-attacks",
    label: "Double attacks",
    description: "Two threats are created at once (mapped from Lichess fork and double-check tags).",
    sourceThemes: ["fork", "doubleCheck"],
  },
  {
    id: "deflection",
    label: "Deflection",
    description: "A defender is forced or lured away from its duty.",
    sourceThemes: ["deflection"],
  },
  {
    id: "decoy",
    label: "Decoy",
    description: "An enemy piece is lured onto a harmful square (Lichess attraction tag).",
    sourceThemes: ["attraction"],
  },
  {
    id: "clearance",
    label: "Clearance",
    description: "A piece moves to clear a line or square for another piece.",
    sourceThemes: ["clearance"],
  },
  {
    id: "zwischenzug",
    label: "Zwischenzug",
    description: "An in-between move interrupts the expected sequence (Lichess intermezzo tag).",
    sourceThemes: ["intermezzo"],
  },
  {
    id: "back-rank-tactics",
    label: "Back-rank tactics",
    description: "Tactics exploiting a weak or trapped back rank.",
    sourceThemes: ["backRankMate"],
  },
  {
    id: "hanging-pieces",
    label: "Hanging pieces",
    description: "Unprotected enemy pieces can be won immediately.",
    sourceThemes: ["hangingPiece"],
  },
  {
    id: "trapped-pieces",
    label: "Trapped pieces",
    description: "An enemy piece is short of squares or escape routes.",
    sourceThemes: ["trappedPiece"],
  },
  {
    id: "promotion-tactics",
    label: "Promotion tactics",
    description: "Promotions, underpromotions, and advanced passed pawns decide the position.",
    sourceThemes: ["promotion", "underPromotion", "advancedPawn"],
  },
  {
    id: "sacrifices",
    label: "Sacrifices",
    description: "Material is deliberately given up for a forcing gain.",
    sourceThemes: ["sacrifice"],
  },
  {
    id: "defensive-tactics",
    label: "Defensive tactics",
    description: "Find the resource that saves, defends, or holds the position.",
    sourceThemes: ["defensiveMove", "zugzwang", "equality"],
  },
  {
    id: "endgame-tactics",
    label: "Endgame tactics",
    description: "Tactics and precise play in simplified endgame positions.",
    sourceThemes: [
      "endgame",
      "rookEndgame",
      "pawnEndgame",
      "bishopEndgame",
      "knightEndgame",
      "queenEndgame",
      "queenRookEndgame",
    ],
  },
  {
    id: "advanced-combinations",
    label: "Advanced combinations",
    description: "Deep or quiet combinations (Lichess veryLong, quietMove, and long forcing lines).",
    sourceThemes: ["veryLong", "quietMove"],
  },
] as const;

export const PUZZLE_CATEGORY_IDS = PUZZLE_CATEGORY_DEFINITIONS.map(
  (category) => category.id,
);

export const PUZZLE_CATEGORY_MAP = new Map(
  PUZZLE_CATEGORY_DEFINITIONS.map((category) => [category.id, category]),
);

export function getPuzzleCategory(
  id: string,
): PuzzleCategoryDefinition | undefined {
  return PUZZLE_CATEGORY_MAP.get(id);
}

export function isPuzzleCategoryId(value: string): boolean {
  return PUZZLE_CATEGORY_MAP.has(value);
}

const MATE_IN_N_PATTERN = /^mateIn(\d+)$/;

function matchesCategory(
  category: PuzzleCategoryDefinition,
  themes: readonly string[],
): boolean {
  const themeSet = new Set(themes);
  if (category.id === "mate-in-4-plus") {
    for (const theme of themes) {
      const match = MATE_IN_N_PATTERN.exec(theme);
      if (match && Number(match[1]) >= 4) return true;
    }
    return false;
  }
  if (category.id === "advanced-combinations") {
    if (themeSet.has("veryLong") || themeSet.has("quietMove")) return true;
    return (
      themeSet.has("long") &&
      (themeSet.has("sacrifice") ||
        themeSet.has("deflection") ||
        themeSet.has("clearance") ||
        themeSet.has("intermezzo") ||
        themeSet.has("zugzwang"))
    );
  }
  return category.sourceThemes.some((theme) => themeSet.has(theme));
}

/** Map raw Lichess theme tags to Chesslyte puzzle category ids. */
export function categorizePuzzleThemes(
  themes: readonly string[],
): string[] {
  const categories: string[] = [];
  for (const category of PUZZLE_CATEGORY_DEFINITIONS) {
    if (matchesCategory(category, themes)) categories.push(category.id);
  }
  return categories;
}

export function primaryCategoryForThemes(
  themes: readonly string[],
): string | null {
  return categorizePuzzleThemes(themes)[0] ?? null;
}

const THEME_LABELS: Record<string, string> = {
  advancedPawn: "Advanced pawn",
  advantage: "Advantage",
  attackingF2F7: "Attacking f2/f7",
  attraction: "Decoy / attraction",
  backRankMate: "Back-rank mate",
  bishopEndgame: "Bishop endgame",
  capture: "Capture",
  capturingDefender: "Capturing defender",
  castling: "Castling",
  clearance: "Clearance",
  crushing: "Crushing",
  defensiveMove: "Defensive move",
  deflection: "Deflection",
  discoveredAttack: "Discovered attack",
  discoveredCheck: "Discovered check",
  doubleCheck: "Double check",
  endgame: "Endgame",
  enPassant: "En passant",
  equality: "Equality",
  exposedKing: "Exposed king",
  fork: "Fork",
  hangingPiece: "Hanging piece",
  intermezzo: "Zwischenzug",
  interference: "Interference",
  kingsideAttack: "Kingside attack",
  knightEndgame: "Knight endgame",
  long: "Long combination",
  master: "Master game",
  masterVsMaster: "Master vs master",
  mate: "Mate",
  mateIn1: "Mate in 1",
  mateIn2: "Mate in 2",
  mateIn3: "Mate in 3",
  mateIn4: "Mate in 4",
  mateIn5: "Mate in 5",
  middlegame: "Middlegame",
  oneMove: "One move",
  opening: "Opening",
  pawnEndgame: "Pawn endgame",
  pin: "Pin",
  promotion: "Promotion",
  queenEndgame: "Queen endgame",
  queenRookEndgame: "Queen and rook endgame",
  queensideAttack: "Queenside attack",
  quietMove: "Quiet move",
  rookEndgame: "Rook endgame",
  sacrifice: "Sacrifice",
  short: "Short",
  skewer: "Skewer",
  smotheredMate: "Smothered mate",
  superGM: "Super-GM game",
  trappedPiece: "Trapped piece",
  underPromotion: "Underpromotion",
  veryLong: "Very long combination",
  xRayAttack: "X-ray attack",
  zugzwang: "Zugzwang",
  collinearMove: "Collinear move",
};

export function puzzleThemeLabel(theme: string): string {
  if (THEME_LABELS[theme]) return THEME_LABELS[theme];
  const mate = MATE_IN_N_PATTERN.exec(theme);
  if (mate) return `Mate in ${mate[1]}`;
  const spaced = theme
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/^./, (character) => character.toUpperCase());
  return spaced;
}

export function objectiveForPuzzle(themes: readonly string[]): string {
  const themeSet = new Set(themes);
  for (const count of [1, 2, 3, 4, 5]) {
    if (themeSet.has(`mateIn${count}`)) return `Mate in ${count}`;
  }
  if (themes.some((theme) => MATE_IN_N_PATTERN.test(theme))) {
    return "Find the forced mate";
  }
  if (themeSet.has("defensiveMove")) return "Find the defensive resource";
  if (themeSet.has("equality")) return "Find the drawing move";
  if (themeSet.has("promotion") || themeSet.has("underPromotion")) {
    return "Promote to win";
  }
  if (themeSet.has("hangingPiece")) return "Win the hanging piece";
  if (themeSet.has("advantage") || themeSet.has("crushing")) {
    return "Find the winning continuation";
  }
  if (themeSet.has("mate")) return "Find the mating attack";
  return "Find the best move";
}

export function difficultyForRating(rating: number): Difficulty {
  if (rating < 1200) return "BEGINNER";
  if (rating < 1800) return "INTERMEDIATE";
  return "ADVANCED";
}

export function sideToMoveLabel(side: Color | "white" | "black"): string {
  const normalized = side.toUpperCase();
  return normalized === "WHITE" ? "White to move" : "Black to move";
}
