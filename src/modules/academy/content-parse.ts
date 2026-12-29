import { Chess } from "chess.js";
import { z } from "zod";
import { STARTING_FEN, isValidFen } from "@/modules/chess/game";
import {
  allTopicsForTrack,
  getAcademyCategory,
  type AcademyTrack,
} from "./curriculum";
import {
  normalizeAcademySan,
  replayAcademyMoves,
} from "./chess";
import type {
  AcademyBestMoveExercise,
  AcademyContentFile,
  AcademyEngineDrillExercise,
  AcademyExample,
  AcademyLessonContent,
} from "./types";

const levelSchema = z.enum([
  "BEGINNER",
  "INTERMEDIATE",
  "ADVANCED",
  "EXPERT",
  "MASTER",
]);

const annotationSchema = z.object({
  ply: z.number().int().min(1).max(80),
  san: z.string().trim().min(2).max(16),
  text: z.string().trim().min(10).max(800),
});

const exampleSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(400),
  startFen: z.string().trim().min(10).max(140).optional(),
  moves: z.array(z.string().trim().min(2).max(16)).min(1).max(40),
  annotations: z.array(annotationSchema).min(1).max(40),
});

const commonMistakeSchema = z.object({
  mistake: z.string().trim().min(10).max(400),
  correction: z.string().trim().min(10).max(500),
});

const candidateMoveSchema = z.object({
  san: z.string().trim().min(2).max(16),
  verdict: z.enum(["best", "playable", "inferior"]),
  explanation: z.string().trim().min(10).max(500),
});

const bestMoveExerciseSchema = z.object({
  kind: z.literal("best-move"),
  prompt: z.string().trim().min(8).max(400),
  fen: z.string().trim().min(10).max(140),
  objective: z.string().trim().min(8).max(300),
  evaluationKind: z.enum(["strategic", "tactical"]),
  acceptedMoves: z.array(z.string().trim().min(2).max(16)).min(1).max(8),
  candidateMoves: z.array(candidateMoveSchema).min(2).max(10),
  planPoints: z.array(z.string().trim().min(5).max(400)).min(2).max(8),
  hints: z.array(z.string().trim().min(5).max(300)).min(1).max(6),
  explanation: z.string().trim().min(30).max(1500),
});

const engineSettingsSchema = z.object({
  skillLevel: z.number().int().min(0).max(20),
  depth: z.number().int().min(1).max(30),
  movetimeMs: z.number().int().min(100).max(5000),
});

const engineDrillExerciseSchema = z.object({
  kind: z.literal("play-vs-engine"),
  prompt: z.string().trim().min(8).max(400),
  fen: z.string().trim().min(10).max(140),
  objective: z.string().trim().min(8).max(300),
  evaluationKind: z.enum(["strategic", "tactical", "technical"]),
  objectiveType: z.enum([
    "CHECKMATE",
    "WIN",
    "PROMOTION",
    "DRAW",
    "SURVIVE",
    "PRACTICE",
  ]),
  userSide: z.enum(["WHITE", "BLACK"]).optional(),
  targetPlies: z.number().int().min(2).max(80).optional(),
  planPoints: z.array(z.string().trim().min(5).max(400)).min(2).max(8),
  hints: z.array(z.string().trim().min(5).max(300)).min(1).max(6),
  explanation: z.string().trim().min(30).max(1500),
  engine: engineSettingsSchema.optional(),
});

const exerciseSchema = z.discriminatedUnion("kind", [
  bestMoveExerciseSchema,
  engineDrillExerciseSchema,
]);

const lessonSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(140),
  track: z.enum(["middlegame", "endgame"]),
  title: z.string().trim().min(3).max(160),
  category: z.string().trim().min(2).max(80),
  level: levelSchema,
  estimatedMinutes: z.number().int().min(3).max(60),
  summary: z.string().trim().min(10).max(300),
  objective: z.string().trim().min(20).max(500),
  explanation: z.string().trim().min(60).max(6000),
  examples: z.array(exampleSchema).min(1).max(4),
  commonMistakes: z.array(commonMistakeSchema).min(2).max(8),
  exercise: exerciseSchema,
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
  track: z.enum(["middlegame", "endgame"]),
  lessons: z.array(lessonSchema).min(1),
});

export class AcademyContentValidationError extends Error {
  readonly issues: string[];

  constructor(context: string, issues: string[]) {
    super(`${context}: ${issues.join("; ")}`);
    this.name = "AcademyContentValidationError";
    this.issues = issues;
  }
}

function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.length ? issue.path.join(".") : "root";
    return `${path}: ${issue.message}`;
  });
}

function validateExample(
  lessonSlug: string,
  example: AcademyExample,
  index: number,
): string[] {
  const issues: string[] = [];
  const context = `${lessonSlug} example ${index + 1}`;
  const startFen = example.startFen ?? STARTING_FEN;
  if (!isValidFen(startFen)) {
    issues.push(`${context}: invalid starting FEN "${startFen}".`);
    return issues;
  }
  let moves: string[];
  try {
    moves = replayAcademyMoves(startFen, example.moves).moves.map(
      (move) => move.san,
    );
  } catch (error) {
    issues.push(
      `${context}: ${error instanceof Error ? error.message : "illegal line"}`,
    );
    return issues;
  }
  if (example.annotations.length !== example.moves.length) {
    issues.push(
      `${context}: every move needs exactly one annotation (got ${example.annotations.length} annotations for ${example.moves.length} moves).`,
    );
  }
  const seen = new Set<number>();
  for (const annotation of example.annotations) {
    if (seen.has(annotation.ply)) {
      issues.push(`${context}: duplicate annotation for ply ${annotation.ply}.`);
    }
    seen.add(annotation.ply);
    const actual = moves[annotation.ply - 1];
    if (!actual) {
      issues.push(
        `${context}: annotation ply ${annotation.ply} is outside the ${moves.length}-ply line.`,
      );
      continue;
    }
    if (normalizeAcademySan(annotation.san) !== normalizeAcademySan(actual)) {
      issues.push(
        `${context}: annotation ply ${annotation.ply} says "${annotation.san}" but the move is "${actual}".`,
      );
    }
  }
  return issues;
}

function countUserPieces(
  chess: Chess,
  color: "w" | "b",
): { pawns: number; nonKing: number; material: number } {
  let pawns = 0;
  let nonKing = 0;
  let material = 0;
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  for (const row of chess.board()) {
    for (const piece of row) {
      if (!piece || piece.color !== color) continue;
      if (piece.type === "p") pawns += 1;
      if (piece.type !== "k") {
        nonKing += 1;
        material += values[piece.type] ?? 0;
      }
    }
  }
  return { pawns, nonKing, material };
}

function validateBestMoveExercise(
  lessonSlug: string,
  exercise: AcademyBestMoveExercise,
): string[] {
  const issues: string[] = [];
  const context = `${lessonSlug} exercise`;
  if (!isValidFen(exercise.fen)) {
    issues.push(`${context}: invalid FEN "${exercise.fen}".`);
    return issues;
  }
  let chess: Chess;
  try {
    chess = new Chess(exercise.fen);
  } catch {
    issues.push(`${context}: FEN cannot be loaded.`);
    return issues;
  }
  if (chess.isGameOver()) {
    issues.push(`${context}: position is already game over.`);
  }
  const legal = new Set(chess.moves().map((move) => normalizeAcademySan(move)));
  if (legal.size === 0) {
    issues.push(`${context}: position has no legal moves.`);
  }
  const accepted = new Set<string>();
  for (const raw of exercise.acceptedMoves) {
    const san = normalizeAcademySan(raw);
    if (!legal.has(san)) {
      issues.push(`${context}: accepted move "${raw}" is not legal in the FEN.`);
    }
    if (accepted.has(san)) {
      issues.push(`${context}: duplicate accepted move "${raw}".`);
    }
    accepted.add(san);
  }
  const candidateSans = new Set<string>();
  let bestCount = 0;
  for (const candidate of exercise.candidateMoves) {
    const san = normalizeAcademySan(candidate.san);
    if (!legal.has(san)) {
      issues.push(
        `${context}: candidate move "${candidate.san}" is not legal in the FEN.`,
      );
    }
    if (candidateSans.has(san)) {
      issues.push(`${context}: duplicate candidate move "${candidate.san}".`);
    }
    candidateSans.add(san);
    if (candidate.verdict === "best") bestCount += 1;
    if (accepted.has(san) && candidate.verdict === "inferior") {
      issues.push(
        `${context}: accepted move "${candidate.san}" cannot be marked inferior.`,
      );
    }
  }
  for (const acceptedSan of accepted) {
    if (!candidateSans.has(acceptedSan)) {
      issues.push(
        `${context}: accepted move "${acceptedSan}" must also appear in candidateMoves for comparison.`,
      );
    }
  }
  if (bestCount === 0) {
    issues.push(`${context}: at least one candidate move must be marked best.`);
  }
  return issues;
}

function validateEngineDrillExercise(
  lessonSlug: string,
  exercise: AcademyEngineDrillExercise,
): string[] {
  const issues: string[] = [];
  const context = `${lessonSlug} exercise`;
  if (!isValidFen(exercise.fen)) {
    issues.push(`${context}: invalid FEN "${exercise.fen}".`);
    return issues;
  }
  let chess: Chess;
  try {
    chess = new Chess(exercise.fen);
  } catch {
    issues.push(`${context}: FEN cannot be loaded.`);
    return issues;
  }
  if (chess.isGameOver()) {
    issues.push(`${context}: endgame drill position is already game over.`);
  }
  const userColor: "w" | "b" =
    exercise.userSide === "WHITE"
      ? "w"
      : exercise.userSide === "BLACK"
        ? "b"
        : chess.turn();
  const pieces = countUserPieces(chess, userColor);
  if (
    (exercise.objectiveType === "CHECKMATE" ||
      exercise.objectiveType === "WIN") &&
    pieces.nonKing === 0
  ) {
    issues.push(
      `${context}: checkmate objective requires the learner to have at least one non-king piece.`,
    );
  }
  if (exercise.objectiveType === "PROMOTION" && pieces.pawns === 0) {
    issues.push(
      `${context}: promotion objective requires the learner to have a pawn.`,
    );
  }
  if (
    (exercise.objectiveType === "SURVIVE" ||
      exercise.objectiveType === "PRACTICE") &&
    exercise.targetPlies === undefined
  ) {
    issues.push(
      `${context}: ${exercise.objectiveType.toLowerCase()} objective requires targetPlies.`,
    );
  }
  if (
    exercise.targetPlies !== undefined &&
    exercise.objectiveType !== "SURVIVE" &&
    exercise.objectiveType !== "PRACTICE" &&
    exercise.objectiveType !== "DRAW"
  ) {
    issues.push(
      `${context}: targetPlies is only meaningful for DRAW, SURVIVE, and PRACTICE objectives.`,
    );
  }
  return issues;
}

function validateLesson(lesson: AcademyLessonContent): void {
  const issues: string[] = [];
  const categories = allTopicsForTrack(lesson.track).map((topic) => topic.slug);
  const category = getAcademyCategory(lesson.category);
  if (!category || category.track !== lesson.track) {
    issues.push(
      `Lesson "${lesson.slug}" uses category "${lesson.category}" which is not part of the ${lesson.track} track.`,
    );
  }
  if (!categories.includes(lesson.slug)) {
    issues.push(
      `Lesson "${lesson.slug}" is not one of the declared ${lesson.track} topics in curriculum.ts.`,
    );
  }
  lesson.examples.forEach((example, index) => {
    issues.push(...validateExample(lesson.slug, example, index));
  });
  if (lesson.exercise.kind === "best-move") {
    issues.push(...validateBestMoveExercise(lesson.slug, lesson.exercise));
  } else {
    issues.push(...validateEngineDrillExercise(lesson.slug, lesson.exercise));
  }
  if (issues.length > 0) {
    throw new AcademyContentValidationError(`Academy lesson "${lesson.slug}"`, issues);
  }
}

export function parseAcademyLessonContent(raw: unknown): AcademyLessonContent {
  const parsed = lessonSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AcademyContentValidationError(
      "Academy lesson",
      formatZodIssues(parsed.error),
    );
  }
  const lesson = parsed.data as AcademyLessonContent;
  validateLesson(lesson);
  return lesson;
}

export function parseAcademyContentFile(raw: unknown): AcademyContentFile {
  const parsed = contentFileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AcademyContentValidationError(
      "Academy content file",
      formatZodIssues(parsed.error),
    );
  }
  const file = parsed.data as AcademyContentFile;
  const issues: string[] = [];
  const slugs = new Set<string>();
  for (const lesson of file.lessons) {
    if (lesson.track !== file.track) {
      issues.push(
        `Lesson "${lesson.slug}" track "${lesson.track}" does not match file track "${file.track}".`,
      );
    }
    if (slugs.has(lesson.slug)) {
      issues.push(`Duplicate academy lesson slug "${lesson.slug}".`);
    }
    slugs.add(lesson.slug);
    try {
      validateLesson(lesson);
    } catch (error) {
      if (error instanceof AcademyContentValidationError) {
        issues.push(...error.issues);
      } else {
        issues.push(
          `Lesson "${lesson.slug}": ${
            error instanceof Error ? error.message : "invalid lesson"
          }`,
        );
      }
    }
  }
  if (issues.length > 0) {
    throw new AcademyContentValidationError("Academy content file", issues);
  }
  return file;
}

export function validateAcademyLessonIssues(raw: unknown): string[] {
  try {
    parseAcademyLessonContent(raw);
    return [];
  } catch (error) {
    return error instanceof AcademyContentValidationError
      ? error.issues
      : [error instanceof Error ? error.message : "Invalid academy lesson."];
  }
}

export function normalizedTrack(track: string): AcademyTrack {
  if (track === "middlegame" || track === "endgame") return track;
  throw new Error(`Unknown academy track "${track}".`);
}
