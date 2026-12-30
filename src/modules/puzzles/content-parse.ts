import { Chess, validateFen } from "chess.js";
import type { Color, Difficulty } from "@/generated/prisma/enums";
import {
  categorizePuzzleThemes,
  difficultyForRating,
  objectiveForPuzzle,
  primaryCategoryForThemes,
} from "./categories";
import {
  colorFromFen,
  isValidUciMove,
  puzzleSolverColorFromFen,
  replayUciLine,
} from "./solution";

export const PUZZLE_SOURCE_NAME = "Lichess puzzle database";
export const PUZZLE_SOURCE_URL = "https://database.lichess.org/#puzzles";
export const PUZZLE_SOURCE_LICENSE = "CC0 1.0 Universal (Public Domain)";
export const PUZZLE_SOURCE_NOTES =
  "Imported from the Lichess open puzzle database. Every stored position and solution line was validated with chess.js; categories are derived from the dataset's raw Lichess theme tags.";

export interface PuzzleCsvHeader {
  index: Record<string, number>;
  columns: string[];
}

export interface PuzzleImportRecord {
  externalId: string;
  fen: string;
  movesUci: string[];
  solutionSan: string[];
  acceptedLines: string[][] | null;
  themes: string[];
  categories: string[];
  primaryCategory: string | null;
  objective: string;
  rating: number;
  ratingDeviation: number;
  popularity: number;
  nbPlays: number;
  difficulty: Difficulty;
  sideToMove: Color;
  gameUrl: string | null;
  openingTags: string[];
  dailyDate: Date | null;
  source: string;
  sourceName: string;
  sourceUrl: string;
  sourceLicense: string;
  sourceNotes: string;
}

export interface PuzzleImportError {
  lineNumber: number;
  externalId?: string;
  reason: string;
}

/** Minimal CSV splitter supporting quoted fields and escaped quotes. */
export function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (inQuotes) {
      if (char === '"') {
        if (line[index + 1] === '"') {
          current += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      fields.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  fields.push(current);
  return fields;
}

export function parsePuzzleCsvHeader(headerLine: string): PuzzleCsvHeader {
  const columns = splitCsvLine(headerLine).map((column) => column.trim());
  const index: Record<string, number> = {};
  columns.forEach((column, position) => {
    index[column.toLowerCase()] = position;
  });
  const required = [
    "puzzleid",
    "fen",
    "moves",
    "rating",
    "ratingdeviation",
    "popularity",
    "nbplays",
    "themes",
    "gameurl",
    "openingtags",
  ];
  for (const column of required) {
    if (!(column in index)) {
      throw new Error(`Puzzle CSV is missing required column "${column}".`);
    }
  }
  return { index, columns };
}

function field(
  values: readonly string[],
  header: PuzzleCsvHeader,
  name: string,
): string {
  const position = header.index[name.toLowerCase()];
  return position === undefined ? "" : (values[position] ?? "").trim();
}

function parseInteger(value: string, fallback = 0): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : fallback;
}

function parseDailyDate(raw: string): Date | null {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    const date = new Date(`${raw.slice(0, 10)}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const timestamp = Number(raw);
  if (Number.isFinite(timestamp) && timestamp > 0) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return null;
    return new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    );
  }
  return null;
}

function parseAcceptedLines(
  raw: string,
  fen: string,
): { lines: string[][]; error?: string } {
  if (!raw.trim()) return { lines: [] };
  const lines: string[][] = [];
  for (const segment of raw.split("|")) {
    const moves = segment.trim().split(/\s+/).filter(Boolean);
    if (moves.length === 0) continue;
    if (moves.some((move) => !isValidUciMove(move))) {
      return { lines: [], error: "AcceptedLines contains an invalid UCI move." };
    }
    if (!replayUciLine(fen, moves)) {
      return { lines: [], error: "AcceptedLines contains an illegal line." };
    }
    lines.push(moves);
  }
  return { lines };
}

/**
 * Parse and validate one Lichess puzzle CSV row. Throws with a descriptive
 * message when a required field, FEN, or solution move is invalid.
 */
export function parsePuzzleCsvLine(
  line: string,
  header: PuzzleCsvHeader,
): PuzzleImportRecord {
  const values = splitCsvLine(line);
  const externalId = field(values, header, "puzzleid");
  if (!externalId) throw new Error("Missing PuzzleId.");
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(externalId)) {
    throw new Error(`Invalid PuzzleId "${externalId}".`);
  }

  const fen = field(values, header, "fen");
  if (!fen) throw new Error("Missing FEN.");
  if (fen.length > 120) throw new Error("FEN exceeds 120 characters.");
  const fenValidation = validateFen(fen);
  if (!fenValidation.ok) {
    throw new Error(`Invalid FEN: ${fenValidation.error ?? "unknown error"}`);
  }
  try {
    new Chess(fen);
  } catch {
    throw new Error("FEN could not be loaded by chess.js.");
  }

  const movesRaw = field(values, header, "moves");
  if (!movesRaw) throw new Error("Missing Moves.");
  const movesUci = movesRaw.split(/\s+/).filter(Boolean);
  if (movesUci.length < 2) {
    throw new Error("Solution must contain at least two plies.");
  }
  if (movesUci.length % 2 !== 0) {
    throw new Error("Lichess puzzle solutions must end with the solver's move.");
  }
  for (const move of movesUci) {
    if (!isValidUciMove(move)) {
      throw new Error(`Invalid UCI move "${move}" in Moves.`);
    }
  }
  const replayed = replayUciLine(fen, movesUci);
  if (!replayed || replayed.moves.length !== movesUci.length) {
    throw new Error("Solution moves are illegal from the puzzle FEN.");
  }
  const fenSide = colorFromFen(fen);
  const firstColor = replayed.moves[0]?.color;
  const expectedFenSide = fenSide === "WHITE" ? "white" : "black";
  if (firstColor !== expectedFenSide) {
    throw new Error(
      "Lichess puzzle solution must begin with the opponent's setup move.",
    );
  }
  const lastColor = replayed.moves[replayed.moves.length - 1]?.color;
  const expectedSolverSide = fenSide === "WHITE" ? "black" : "white";
  if (lastColor !== expectedSolverSide) {
    throw new Error(
      "Lichess puzzle solution must end with the solving side's move.",
    );
  }

  const ratingRaw = field(values, header, "rating");
  const rating = parseInteger(ratingRaw, NaN);
  if (!Number.isFinite(rating) || rating < 1 || rating > 4000) {
    throw new Error(`Invalid puzzle rating "${ratingRaw}".`);
  }
  const ratingDeviation = Math.max(
    0,
    parseInteger(field(values, header, "ratingdeviation"), 0),
  );
  const popularity = parseInteger(field(values, header, "popularity"), 0);
  const nbPlays = Math.max(0, parseInteger(field(values, header, "nbplays"), 0));

  const themes = [
    ...new Set(
      field(values, header, "themes")
        .split(/\s+/)
        .filter(Boolean)
        .filter((theme) => /^[A-Za-z0-9]+$/.test(theme)),
    ),
  ];
  if (themes.length === 0) throw new Error("Puzzle has no valid themes.");

  const openingTags = [
    ...new Set(
      field(values, header, "openingtags")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 20),
    ),
  ];

  const gameUrlRaw = field(values, header, "gameurl");
  const gameUrl = gameUrlRaw ? gameUrlRaw.slice(0, 500) : null;

  const dailyDate = parseDailyDate(field(values, header, "dailydate"));
  const acceptedRaw = field(values, header, "acceptedlines");
  const accepted = parseAcceptedLines(acceptedRaw, fen);
  if (accepted.error) throw new Error(accepted.error);

  const categories = categorizePuzzleThemes(themes);
  const acceptedLines = accepted.lines.length > 0 ? accepted.lines : null;
  return {
    externalId,
    fen,
    movesUci,
    solutionSan: replayed.moves.map((move) => move.san),
    acceptedLines,
    themes,
    categories,
    primaryCategory: primaryCategoryForThemes(themes),
    objective: objectiveForPuzzle(themes),
    rating,
    ratingDeviation,
    popularity,
    nbPlays,
    difficulty: difficultyForRating(rating),
    // The solver plays after the opponent setup move, so the solving side is
    // the opposite of the raw FEN side to move for Lichess puzzles.
    sideToMove: puzzleSolverColorFromFen(fen),
    gameUrl,
    openingTags,
    dailyDate,
    source: "lichess",
    sourceName: PUZZLE_SOURCE_NAME,
    sourceUrl: PUZZLE_SOURCE_URL,
    sourceLicense: PUZZLE_SOURCE_LICENSE,
    sourceNotes: PUZZLE_SOURCE_NOTES,
  };
}

export interface PuzzleValidationSummary {
  valid: boolean;
  errors: string[];
}

/** Validate an already-materialised puzzle record before database insertion. */
export function validatePuzzleImportRecord(
  record: PuzzleImportRecord,
): PuzzleValidationSummary {
  const errors: string[] = [];
  if (!record.externalId) errors.push("Missing externalId");
  if (!record.fen || record.fen.length > 120) errors.push("Invalid FEN length");
  else if (!validateFen(record.fen).ok) errors.push("Invalid FEN");
  if (record.movesUci.length < 2 || record.movesUci.length % 2 !== 0) {
    errors.push("Solution must have an even number of plies (at least 2)");
  }
  const replayed = replayUciLine(record.fen, record.movesUci);
  if (!replayed || replayed.moves.length !== record.movesUci.length) {
    errors.push("Solution moves are illegal");
  }
  if (record.solutionSan.length !== record.movesUci.length) {
    errors.push("SAN solution length mismatch");
  }
  if (record.rating < 1 || record.rating > 4000) errors.push("Invalid rating");
  if (record.themes.length === 0) errors.push("Missing themes");
  for (const line of record.acceptedLines ?? []) {
    if (!replayUciLine(record.fen, line)) errors.push("Accepted line is illegal");
  }
  return { valid: errors.length === 0, errors };
}
