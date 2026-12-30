import { Chess } from "chess.js";
import { z } from "zod";
import { isValidFen } from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import { normalizeAcademySan, replayAcademyMoves } from "@/modules/academy/chess";
import {
  CHECKMATE_EXERCISE_TYPES,
  CHECKMATE_PATTERN_DIFFICULTIES,
  type CheckmatePatternDefinition,
  type CheckmatePatternsContentFile,
  type CheckmatePracticeExercise,
} from "./types";

const annotationSchema = z.object({
  ply: z.number().int().min(1).max(60),
  san: z.string().trim().min(2).max(24),
  text: z.string().trim().min(10).max(1200),
});

const defensiveAlternativeSchema = z.object({
  defense: z.string().trim().min(3).max(240),
  refutation: z.string().trim().min(10).max(800),
});

const exerciseSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(160),
  type: z.enum(CHECKMATE_EXERCISE_TYPES),
  title: z.string().trim().min(3).max(160),
  prompt: z.string().trim().min(10).max(500),
  fen: z.string().trim().min(10).max(140),
  userSide: z.enum(["WHITE", "BLACK"]).optional(),
  solutionLines: z
    .array(
      z
        .array(z.string().trim().min(2).max(24))
        .min(1)
        .max(40),
    )
    .max(4),
  hints: z
    .array(z.string().trim().min(5).max(300))
    .min(1)
    .max(5),
  explanation: z.string().trim().min(20).max(1500),
});

const patternSchema = z.object({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(140),
  name: z.string().trim().min(3).max(120),
  difficulty: z.enum(CHECKMATE_PATTERN_DIFFICULTIES),
  kind: z.enum(["checkmate-pattern", "attacking-motif"]),
  order: z.number().int().min(1).max(999),
  tagline: z.string().trim().min(10).max(220),
  description: z.string().trim().min(40).max(1800),
  startFen: z.string().trim().min(10).max(140),
  moves: z
    .array(z.string().trim().min(2).max(24))
    .min(1)
    .max(40),
  annotations: z.array(annotationSchema).min(1).max(40),
  tacticalExplanation: z.string().trim().min(40).max(2400),
  pieceCoordination: z.string().trim().min(30).max(1800),
  whyDefenseFails: z.string().trim().min(30).max(1800),
  alternativeDefenses: z.array(defensiveAlternativeSchema).min(1).max(4),
  practiceExercises: z.array(exerciseSchema).min(1).max(6),
  sourceName: z.string().trim().min(3).max(160),
  sourceUrl: z
    .string()
    .trim()
    .url()
    .max(500)
    .refine(
      (value) => /^https?:\/\//i.test(value),
      "Source URL must use http or https.",
    )
    .optional(),
  sourceLicense: z.string().trim().min(3).max(160),
  sourceNotes: z.string().trim().min(10).max(1000),
});

const contentFileSchema = z.object({
  version: z.number().int().min(1).max(10),
  patterns: z.array(patternSchema).min(1),
});

export class CheckmateContentValidationError extends Error {
  readonly issues: string[];

  constructor(context: string, issues: string[]) {
    super(`${context}: ${issues.join("; ")}`);
    this.name = "CheckmateContentValidationError";
    this.issues = issues;
  }
}

function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.length ? issue.path.join(".") : "root";
    return `${path}: ${issue.message}`;
  });
}

function findKingSquare(chess: Chess, color: "w" | "b"): Square | null {
  const board = chess.board();
  for (let row = 0; row < 8; row += 1) {
    for (let column = 0; column < 8; column += 1) {
      const piece = board[row]?.[column];
      if (piece?.type === "k" && piece.color === color) {
        return `${String.fromCharCode(97 + column)}${8 - row}` as Square;
      }
    }
  }
  return null;
}

/**
 * Checks that a FEN is readable, has one king per side, is not already over,
 * and does not leave the side that is not to move in check — the common sign
 * of a fabricated or impossible demonstration position.
 */
export function validateLegalPositionFen(
  fen: string,
  context: string,
): string[] {
  const issues: string[] = [];
  if (!isValidFen(fen)) {
    return [`${context}: invalid FEN "${fen}".`];
  }
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch (error) {
    return [
      `${context}: could not load FEN "${
        error instanceof Error ? error.message : "invalid position"
      }".`,
    ];
  }
  const whiteKing = findKingSquare(chess, "w");
  const blackKing = findKingSquare(chess, "b");
  if (!whiteKing || !blackKing) {
    issues.push(`${context}: position must contain exactly one king per side.`);
    return issues;
  }
  if (chess.isGameOver()) {
    issues.push(`${context}: starting position is already game over.`);
  }
  const turn = chess.turn();
  const opponent = turn === "w" ? "b" : "w";
  const opponentKing = opponent === "w" ? whiteKing : blackKing;
  if (chess.isAttacked(opponentKing, turn)) {
    issues.push(
      `${context}: the side not to move (${opponent === "w" ? "White" : "Black"}) is in check.`,
    );
  }
  return issues;
}

function normalizeFen(fen: string): string {
  try {
    return new Chess(fen).fen();
  } catch {
    return fen.trim();
  }
}

function validateExercise(
  pattern: CheckmatePatternDefinition,
  exercise: CheckmatePracticeExercise,
): string[] {
  const issues: string[] = [];
  const context = `${pattern.slug} exercise ${exercise.id}`;
  const fenContext = context;
  issues.push(...validateLegalPositionFen(exercise.fen, fenContext));
  if (issues.length > 0) return issues;

  const sideToMove = new Chess(exercise.fen).turn();
  const expectedSide = exercise.userSide ?? (sideToMove === "w" ? "WHITE" : "BLACK");
  if (sideToMove !== (expectedSide === "WHITE" ? "w" : "b")) {
    issues.push(
      `${context}: userSide ${expectedSide} must match the side to move.`,
    );
  }

  if (exercise.type === "identify-pattern") {
    if (exercise.solutionLines.length > 0) {
      issues.push(`${context}: identify-pattern exercises must not include solution lines.`);
    }
    return issues;
  }

  if (exercise.solutionLines.length === 0) {
    issues.push(`${context}: ${exercise.type} requires at least one solution line.`);
    return issues;
  }

  const sideChar = expectedSide === "WHITE" ? "w" : "b";
  for (const [lineIndex, line] of exercise.solutionLines.entries()) {
    const lineContext = `${context} line ${lineIndex + 1}`;
    let replay: ReturnType<typeof replayAcademyMoves>;
    try {
      replay = replayAcademyMoves(exercise.fen, line);
    } catch (error) {
      issues.push(
        `${lineContext}: ${error instanceof Error ? error.message : "illegal line"}`,
      );
      continue;
    }
    if (line.length % 2 === 0) {
      issues.push(`${lineContext}: a user-solving line must end with the user's move.`);
    }
    if (replay.moves[0]?.color !== (sideChar === "w" ? "white" : "black")) {
      issues.push(`${lineContext}: first move must be played by the user.`);
    }
    const finalMove = replay.moves.at(-1);
    if (finalMove && finalMove.color !== (sideChar === "w" ? "white" : "black")) {
      issues.push(`${lineContext}: last move must be played by the user.`);
    }

    if (exercise.type === "find-mating-move" || exercise.type === "mate-in-1") {
      if (line.length !== 1) {
        issues.push(`${lineContext}: ${exercise.type} must be a one-move line.`);
      }
    } else if (exercise.type === "mate-in-2") {
      if (line.length !== 3) {
        issues.push(`${lineContext}: mate-in-2 must contain exactly three plies.`);
      }
    } else if (exercise.type === "mate-in-3") {
      if (line.length !== 5) {
        issues.push(`${lineContext}: mate-in-3 must contain exactly five plies.`);
      }
    } else if (exercise.type === "complete-combination") {
      if (line.length < 3) {
        issues.push(`${lineContext}: complete-combination needs at least three plies.`);
      }
    } else if (exercise.type === "advanced-mating-net") {
      if (line.length < 5) {
        issues.push(`${lineContext}: advanced-mating-net needs at least five plies.`);
      }
    } else if (exercise.type === "attacking-sacrifice") {
      if (line.length < 3) {
        issues.push(`${lineContext}: attacking-sacrifice needs at least three plies.`);
      }
    }

    if (exercise.type !== "attacking-sacrifice") {
      const finalChess = new Chess(replay.moves.at(-1)!.fenAfter);
      if (!finalChess.isCheckmate()) {
        issues.push(`${lineContext}: solution line must finish with checkmate.`);
      }
    } else {
      const finalChess = new Chess(replay.moves.at(-1)!.fenAfter);
      if (finalChess.isCheckmate()) {
        issues.push(
          `${lineContext}: an attacking-sacrifice motif must not be presented as a forced checkmate line.`,
        );
      }
    }
  }
  return issues;
}

function validatePattern(pattern: CheckmatePatternDefinition): string[] {
  const issues: string[] = [];
  const fenIssues = validateLegalPositionFen(pattern.startFen, pattern.slug);
  issues.push(...fenIssues);
  if (fenIssues.length > 0) return issues;

  if (pattern.moves.length % 2 === 0) {
    issues.push(
      `${pattern.slug}: demonstration line should start and finish with the same side (odd number of plies).`,
    );
  }

  let replay: ReturnType<typeof replayAcademyMoves>;
  try {
    replay = replayAcademyMoves(pattern.startFen, pattern.moves);
  } catch (error) {
    issues.push(
      `${pattern.slug}: ${error instanceof Error ? error.message : "illegal demonstration line"}`,
    );
    return issues;
  }

  if (pattern.annotations.length !== pattern.moves.length) {
    issues.push(
      `${pattern.slug}: every move needs exactly one annotation (got ${pattern.annotations.length} for ${pattern.moves.length} moves).`,
    );
  }
  const seenPlies = new Set<number>();
  for (const annotation of pattern.annotations) {
    if (seenPlies.has(annotation.ply)) {
      issues.push(`${pattern.slug}: duplicate annotation for ply ${annotation.ply}.`);
    }
    seenPlies.add(annotation.ply);
    const actual = replay.moves[annotation.ply - 1];
    if (!actual) {
      issues.push(
        `${pattern.slug}: annotation ply ${annotation.ply} is outside the ${replay.moves.length}-ply line.`,
      );
      continue;
    }
    if (normalizeAcademySan(annotation.san) !== normalizeAcademySan(actual.san)) {
      issues.push(
        `${pattern.slug}: annotation ply ${annotation.ply} says "${annotation.san}" but the move is "${actual.san}".`,
      );
    }
  }

  const finalChess = new Chess(replay.moves.at(-1)!.fenAfter);
  if (pattern.kind === "checkmate-pattern") {
    if (!finalChess.isCheckmate()) {
      issues.push(`${pattern.slug}: checkmate pattern line must end in checkmate.`);
    }
  } else if (finalChess.isCheckmate()) {
    issues.push(
      `${pattern.slug}: attacking-motif entry must not claim a forced checkmate.`,
    );
  }

  const seenExerciseIds = new Set<string>();
  for (const exercise of pattern.practiceExercises) {
    if (seenExerciseIds.has(exercise.id)) {
      issues.push(`${pattern.slug}: duplicate exercise id "${exercise.id}".`);
    }
    seenExerciseIds.add(exercise.id);
    issues.push(...validateExercise(pattern, exercise));
  }

  const mainNormalized = pattern.moves
    .map((move) => normalizeAcademySan(move))
    .join(" ");
  const startFenNormalized = normalizeFen(pattern.startFen);
  const hasVerifiedMainExercise = pattern.practiceExercises.some(
    (exercise) =>
      exercise.type !== "identify-pattern" &&
      normalizeFen(exercise.fen) === startFenNormalized &&
      exercise.solutionLines.some(
        (line) =>
          line.map((move) => normalizeAcademySan(move)).join(" ") ===
          mainNormalized,
      ),
  );
  if (!hasVerifiedMainExercise) {
    issues.push(
      `${pattern.slug}: practice exercises must include the verified demonstration line from the starting position.`,
    );
  }

  return issues;
}


export function parseCheckmatePatternContent(
  raw: unknown,
): CheckmatePatternDefinition {
  const parsed = patternSchema.safeParse(raw);
  if (!parsed.success) {
    throw new CheckmateContentValidationError(
      "Checkmate pattern content failed schema validation",
      formatZodIssues(parsed.error),
    );
  }
  const pattern = parsed.data as CheckmatePatternDefinition;
  const issues = validatePattern(pattern);
  if (issues.length > 0) {
    throw new CheckmateContentValidationError(
      "Checkmate pattern content failed chess validation",
      issues,
    );
  }
  return pattern;
}

export function parseCheckmatePatternsContent(
  raw: unknown,
): CheckmatePatternsContentFile {
  const parsed = contentFileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new CheckmateContentValidationError(
      "Checkmate patterns content failed schema validation",
      formatZodIssues(parsed.error),
    );
  }

  const issues: string[] = [];
  const slugs = new Set<string>();
  const names = new Set<string>();
  const exerciseIds = new Set<string>();
  const orders = new Set<number>();

  for (const pattern of parsed.data.patterns) {
    if (slugs.has(pattern.slug)) {
      issues.push(`duplicate pattern slug "${pattern.slug}".`);
    }
    slugs.add(pattern.slug);
    if (names.has(pattern.name.toLowerCase())) {
      issues.push(`duplicate pattern name "${pattern.name}".`);
    }
    names.add(pattern.name.toLowerCase());
    if (orders.has(pattern.order)) {
      issues.push(`duplicate pattern order ${pattern.order}.`);
    }
    orders.add(pattern.order);
    for (const exercise of pattern.practiceExercises) {
      if (exerciseIds.has(exercise.id)) {
        issues.push(`duplicate exercise id "${exercise.id}" across patterns.`);
      }
      exerciseIds.add(exercise.id);
    }
    issues.push(...validatePattern(pattern as CheckmatePatternDefinition));
  }

  if (issues.length > 0) {
    throw new CheckmateContentValidationError(
      "Checkmate patterns content failed chess validation",
      issues,
    );
  }

  return {
    version: parsed.data.version,
    patterns: parsed.data.patterns as CheckmatePatternDefinition[],
  };
}

/** Returns a deterministic, balanced set of four pattern-name options. */
export function buildIdentifyOptions(
  definition: CheckmatePatternDefinition,
  allPatterns: readonly CheckmatePatternDefinition[],
): Array<{ patternSlug: string; name: string }> {
  const seed = [...definition.slug].reduce(
    (total, character) => total + character.charCodeAt(0),
    0,
  );
  const pool = allPatterns
    .filter((pattern) => pattern.slug !== definition.slug)
    .sort((a, b) => {
      const aScore = [...a.slug].reduce(
        (total, character) => total + character.charCodeAt(0),
        0,
      );
      const bScore = [...b.slug].reduce(
        (total, character) => total + character.charCodeAt(0),
        0,
      );
      return ((aScore + seed) % 997) - ((bScore + seed) % 997);
    });
  const distractors = pool.slice(0, 3);
  const options = [
    { patternSlug: definition.slug, name: definition.name },
    ...distractors.map((pattern) => ({
      patternSlug: pattern.slug,
      name: pattern.name,
    })),
  ];
  options.sort((a, b) => {
    const aKey = (seed + a.patternSlug.length * 17) % 101;
    const bKey = (seed + b.patternSlug.length * 17) % 101;
    return aKey - bKey || a.name.localeCompare(b.name);
  });
  return options;
}
