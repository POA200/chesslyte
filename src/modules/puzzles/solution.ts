import { Chess } from "chess.js";
import type { Color } from "@/generated/prisma/enums";
import type { MoveInput, PromotionPiece } from "@/modules/chess/game";
import type { PuzzleLineMove, PuzzleSolution } from "./types";
import {
  categorizePuzzleThemes,
  getPuzzleCategory,
  objectiveForPuzzle,
  primaryCategoryForThemes,
  puzzleThemeLabel,
} from "./categories";

const UCI_PATTERN = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const PROMOTION_MAP: Record<string, PromotionPiece | undefined> = {
  q: "queen",
  r: "rook",
  b: "bishop",
  n: "knight",
};

export function isValidUciMove(uci: string): boolean {
  return UCI_PATTERN.test(uci);
}

export function uciToMoveInput(uci: string): MoveInput | null {
  if (!UCI_PATTERN.test(uci)) return null;
  const promotion = uci[4] ? PROMOTION_MAP[uci[4]] : undefined;
  return {
    from: uci.slice(0, 2) as MoveInput["from"],
    to: uci.slice(2, 4) as MoveInput["to"],
    ...(promotion ? { promotion } : {}),
  };
}

function toColor(color: "w" | "b"): "white" | "black" {
  return color === "w" ? "white" : "black";
}

function toPrismaColor(color: "w" | "b"): Color {
  return color === "w" ? "WHITE" : "BLACK";
}

export function colorFromFen(fen: string): Color {
  return fen.split(" ")[1] === "b" ? "BLACK" : "WHITE";
}

export function oppositeColor(color: Color): Color {
  return color === "WHITE" ? "BLACK" : "WHITE";
}

/**
 * Lichess puzzle FENs describe the position *before* the opponent's setup
 * move, so the side to move in the raw FEN is the opponent and the puzzle
 * solver plays the opposite colour. Use this only when the puzzle dataset is
 * known to follow the Lichess convention (all vendored puzzles do).
 */
export function puzzleSolverColorFromFen(fen: string): Color {
  return oppositeColor(colorFromFen(fen));
}

export interface ReplayedLine {
  moves: PuzzleLineMove[];
  finalFen: string;
}

/** Replay a UCI sequence from a FEN, returning SAN/UCI frames. Returns null if illegal. */
export function replayUciLine(
  fen: string,
  lineUci: readonly string[],
): ReplayedLine | null {
  try {
    const chess = new Chess(fen);
    const moves: PuzzleLineMove[] = [];
    for (const uci of lineUci) {
      if (!isValidUciMove(uci)) return null;
      const moveNumber =
        Number.parseInt(chess.fen().split(" ")[5] ?? "1", 10) || 1;
      const fenBefore = chess.fen();
      const moved = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci[4],
      });
      if (!moved) return null;
      moves.push({
        uci,
        san: moved.san,
        from: moved.from,
        to: moved.to,
        color: toColor(moved.color),
        moveNumber,
        fenBefore,
        fenAfter: chess.fen(),
      });
    }
    return { moves, finalFen: chess.fen() };
  } catch {
    return null;
  }
}

export function parseAcceptedLinesJson(value: unknown): string[][] {
  if (!Array.isArray(value)) return [];
  const lines: string[][] = [];
  for (const entry of value) {
    if (
      Array.isArray(entry) &&
      entry.length > 0 &&
      entry.every((move) => typeof move === "string" && isValidUciMove(move))
    ) {
      lines.push(entry as string[]);
    }
  }
  return lines;
}

export interface PuzzleLineSet {
  linesUci: string[][];
  linesSan: string[][];
  mainLineUci: string[];
  mainLineSan: string[];
  finalFen: string;
  mainLineMoves: PuzzleLineMove[];
  /** True when the first stored move is the opponent's setup move. */
  hasSetup: boolean;
  /** Opponent setup move (Lichess convention) or null for direct positions. */
  setupMove: PuzzleLineMove | null;
  setupUci: string | null;
  /** Position after the setup move — where the solver starts. */
  setupFen: string;
  solverColor: Color;
  solverSide: "white" | "black";
}

/**
 * Interprets a stored puzzle solution. Lichess puzzles store the position
 * before the opponent's setup move and include that setup move as the first
 * element of the move list, so the actual solving side is the opposite of the
 * raw FEN side to move. Solutions that start directly with the side to move
 * (length 1 or a custom non-Lichess position) are still handled gracefully.
 */
export function puzzleSetupFromLine(
  fen: string,
  movesUci: readonly string[],
  replayed?: ReplayedLine | null,
): {
  hasSetup: boolean;
  setupMove: PuzzleLineMove | null;
  setupUci: string | null;
  setupFen: string;
  solverColor: Color;
  solverSide: "white" | "black";
} {
  const line = replayed ?? replayUciLine(fen, movesUci);
  const fenSide = colorFromFen(fen);
  const first = line?.moves[0] ?? null;
  const hasSetup =
    Boolean(first) &&
    movesUci.length >= 2 &&
    toPrismaColor(first!.color === "white" ? "w" : "b") === fenSide;
  const solverColor = hasSetup
    ? oppositeColor(fenSide)
    : first
      ? toPrismaColor(first.color === "white" ? "w" : "b")
      : puzzleSolverColorFromFen(fen);
  return {
    hasSetup,
    setupMove: hasSetup ? first : null,
    setupUci: hasSetup ? movesUci[0] : null,
    setupFen: hasSetup && first ? first.fenAfter : fen,
    solverColor,
    solverSide: solverColor === "WHITE" ? "white" : "black",
  };
}

export function buildPuzzleLineSet(
  fen: string,
  movesUci: readonly string[],
  acceptedLines: readonly string[][] = [],
): PuzzleLineSet | null {
  const main = replayUciLine(fen, movesUci);
  if (!main || main.moves.length === 0) return null;
  const linesUci: string[][] = [[...movesUci]];
  const linesSan: string[][] = [main.moves.map((move) => move.san)];
  for (const line of acceptedLines) {
    if (line.length === 0) continue;
    if (line.join(" ") === movesUci.join(" ")) continue;
    const replayed = replayUciLine(fen, line);
    if (!replayed) return null;
    linesUci.push([...line]);
    linesSan.push(replayed.moves.map((move) => move.san));
  }
  const setup = puzzleSetupFromLine(fen, movesUci, main);
  return {
    linesUci,
    linesSan,
    mainLineUci: [...movesUci],
    mainLineSan: main.moves.map((move) => move.san),
    finalFen: main.finalFen,
    mainLineMoves: main.moves,
    ...setup,
  };
}

export function lineMatchesPrefix(
  line: readonly string[],
  prefix: readonly string[],
): boolean {
  if (prefix.length > line.length) return false;
  for (let index = 0; index < prefix.length; index += 1) {
    if (line[index] !== prefix[index]) return false;
  }
  return true;
}

export function matchingLinesForPrefix(
  linesUci: readonly string[][],
  playedMoves: readonly string[],
): string[][] {
  return linesUci
    .filter((line) => lineMatchesPrefix(line, playedMoves))
    .map((line) => [...line]);
}

export function matchingLinesForMove(
  linesUci: readonly string[][],
  playedMoves: readonly string[],
  candidateMove: string,
): string[][] {
  const index = playedMoves.length;
  return linesUci
    .filter(
      (line) =>
        lineMatchesPrefix(line, playedMoves) && line[index] === candidateMove,
    )
    .map((line) => [...line]);
}

export function nextExpectedMove(
  linesUci: readonly string[][],
  playedMoves: readonly string[],
): string | null {
  const index = playedMoves.length;
  for (const line of linesUci) {
    if (lineMatchesPrefix(line, playedMoves) && line[index]) return line[index];
  }
  return null;
}

export function moveToLineMove(
  fen: string,
  uci: string,
): PuzzleLineMove | null {
  const replayed = replayUciLine(fen, [uci]);
  if (!replayed || replayed.moves.length !== 1) return null;
  return replayed.moves[0];
}

const CATEGORY_TIPS: Record<string, string> = {
  "mate-in-1": "Look for a forcing check that leaves the king no escape.",
  "mate-in-2": "Start with a forcing move and calculate the reply.",
  "mate-in-3": "A forcing sequence of checks and threats leads to mate.",
  "mate-in-4-plus": "Calculate the forcing mating sequence carefully.",
  forks: "Look for a move that attacks two valuable targets at once.",
  pins: "Exploit a piece that cannot move without exposing something more valuable.",
  skewers: "Attack a valuable piece so it must move, exposing what stands behind it.",
  "discovered-attacks": "Move one piece to unleash an attack from another.",
  "double-attacks": "Create two simultaneous threats so the opponent cannot meet both.",
  deflection: "Force or lure a defender away from the square it guards.",
  decoy: "Lure an enemy piece onto a square where it can be exploited.",
  clearance: "Move a piece out of the way to open a line or square for another piece.",
  zwischenzug: "Consider an in-between move instead of following the expected exchange.",
  "back-rank-tactics": "The opponent's back rank may be vulnerable to a mating attack.",
  "hanging-pieces": "Scan for undefended pieces that can be captured favorably.",
  "trapped-pieces": "Look for a piece with too few escape squares.",
  "promotion-tactics": "Advanced pawns and promotion threats can decide the position.",
  sacrifices: "Give up material to gain a forcing tactical advantage.",
  "defensive-tactics": "Look for the precise resource that saves the position.",
  "endgame-tactics": "Use precise endgame technique and tactical motifs together.",
  "advanced-combinations": "The combination is long or quiet; calculate the full sequence.",
};

export function buildPuzzleExplanation(input: {
  themes: readonly string[];
  mainLineSan: readonly string[];
  acceptedLineCount?: number;
}): string {
  const categories = categorizePuzzleThemes(input.themes);
  const objective = objectiveForPuzzle(input.themes);
  const motifLabels = categories
    .map((id) => getPuzzleCategory(id)?.label)
    .filter((label): label is string => Boolean(label));
  const sentences: string[] = [];
  sentences.push(
    `${objective}. The main line is ${input.mainLineSan.join(" ")}.`,
  );
  if (motifLabels.length > 0) {
    sentences.push(`Themes: ${motifLabels.join(", ")}.`);
  }
  const tip = categories
    .map((id) => CATEGORY_TIPS[id])
    .find((text): text is string => Boolean(text));
  if (tip) sentences.push(tip);
  if ((input.acceptedLineCount ?? 0) > 0) {
    sentences.push("Alternative accepted lines are included for this puzzle.");
  }
  return sentences.join(" ");
}

export function buildPuzzleSolution(input: {
  fen: string;
  movesUci: readonly string[];
  acceptedLines?: readonly string[][];
  themes: readonly string[];
  sourceName?: string | null;
  sourceUrl?: string | null;
  sourceLicense?: string | null;
  sourceNotes?: string | null;
}): PuzzleSolution | null {
  const lineSet = buildPuzzleLineSet(input.fen, input.movesUci, input.acceptedLines);
  if (!lineSet) return null;
  return {
    linesSan: lineSet.linesSan,
    linesUci: lineSet.linesUci,
    mainLineSan: lineSet.mainLineSan,
    mainLineUci: lineSet.mainLineUci,
    explanation: buildPuzzleExplanation({
      themes: input.themes,
      mainLineSan: lineSet.mainLineSan,
      acceptedLineCount: lineSet.linesUci.length - 1,
    }),
    finalFen: lineSet.finalFen,
    sourceName: input.sourceName ?? null,
    sourceUrl: input.sourceUrl ?? null,
    sourceLicense: input.sourceLicense ?? null,
    sourceNotes: input.sourceNotes ?? null,
  };
}

export function puzzleSideFromFen(fen: string): Color {
  return puzzleSolverColorFromFen(fen);
}

export function sideToColorLabel(side: Color): "White" | "Black" {
  return side === "WHITE" ? "White" : "Black";
}

export function themeSummary(themes: readonly string[], limit = 4): string[] {
  const labels: string[] = [];
  for (const theme of themes) {
    const label = puzzleThemeLabel(theme);
    if (!labels.includes(label)) labels.push(label);
    if (labels.length >= limit) break;
  }
  return labels;
}

export function normalizeCategoriesFromThemes(themes: readonly string[]): {
  categories: string[];
  primaryCategory: string | null;
  objective: string;
} {
  return {
    categories: categorizePuzzleThemes(themes),
    primaryCategory: primaryCategoryForThemes(themes),
    objective: objectiveForPuzzle(themes),
  };
}

export { toPrismaColor };
