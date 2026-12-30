import { Chess } from "chess.js";
import { z } from "zod";
import { STARTING_FEN } from "@/modules/chess/game";
import { validateLegalPositionFen } from "@/modules/checkmate-patterns/content-parse";
import { normalizeAcademySan, replayAcademyMoves } from "@/modules/academy/chess";
import {
  CHESS_STYLE_IDS,
  CHESS_STYLE_REQUIRED_TOPICS,
  STYLE_TENDENCIES,
  type ChessStyleDefinition,
  type ChessStyleExample,
  type ChessStyleExercise,
  type ChessStylesContentFile,
  type StyleAssessmentExercise,
} from "./types";

const sourceFieldsSchema = z.object({
  sourceName: z.string().trim().min(3).max(180),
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
  sourceLicense: z.string().trim().min(3).max(200),
  sourceNotes: z.string().trim().min(10).max(1200),
});

const topicSchema = z.object({
  name: z.string().trim().min(3).max(80),
  summary: z.string().trim().min(20).max(700),
  keyIdeas: z.array(z.string().trim().min(5).max(220)).min(2).max(6),
});

const alternativeMoveSchema = z.object({
  fen: z.string().trim().min(10).max(140).optional(),
  san: z.string().trim().min(2).max(24),
  verdict: z.enum(["best", "playable", "inferior"]),
  explanation: z.string().trim().min(15).max(700),
  strategicConsequence: z.string().trim().min(15).max(700),
});

const annotationSchema = z.object({
  ply: z.number().int().min(1).max(160),
  san: z.string().trim().min(2).max(24),
  text: z.string().trim().min(10).max(1400),
});

const historicalSchema = z.object({
  white: z.string().trim().min(2).max(120),
  black: z.string().trim().min(2).max(120),
  event: z.string().trim().min(2).max(160),
  year: z.number().int().min(1400).max(2100),
  result: z.enum(["1-0", "0-1", "1/2-1/2"]),
  termination: z.enum(["checkmate", "resignation", "draw", "fragment"]),
});

const exampleSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(120),
  kind: z.enum(["position", "game"]),
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(30).max(1200),
  startFen: z.string().trim().min(10).max(140).optional(),
  moves: z
    .array(z.string().trim().min(2).max(24))
    .min(1)
    .max(120),
  annotations: z.array(annotationSchema).min(1).max(120),
  alternatives: z.array(alternativeMoveSchema).min(1).max(5),
  historical: historicalSchema.optional(),
  ...sourceFieldsSchema.shape,
});

const exerciseSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(120),
  title: z.string().trim().min(3).max(180),
  prompt: z.string().trim().min(10).max(500),
  fen: z.string().trim().min(10).max(140),
  userSide: z.enum(["WHITE", "BLACK"]).optional(),
  acceptedMoves: z
    .array(z.string().trim().min(2).max(24))
    .min(1)
    .max(5),
  candidateMoves: z.array(alternativeMoveSchema).min(2).max(8),
  hints: z
    .array(z.string().trim().min(5).max(300))
    .min(1)
    .max(5),
  explanation: z.string().trim().min(30).max(1400),
  strategicConsequence: z.string().trim().min(20).max(800),
  planPoints: z.array(z.string().trim().min(5).max(300)).min(2).max(8),
});

const styleSchema = z.object({
  id: z.enum(CHESS_STYLE_IDS),
  name: z.string().trim().min(3).max(80),
  tagline: z.string().trim().min(10).max(220),
  philosophy: z.string().trim().min(60).max(2200),
  typicalPlans: z.array(z.string().trim().min(10).max(400)).min(3).max(8),
  strengths: z.array(z.string().trim().min(10).max(400)).min(2).max(6),
  weaknesses: z.array(z.string().trim().min(10).max(400)).min(2).max(6),
  topics: z.array(topicSchema).min(4).max(8),
  examples: z.array(exampleSchema).min(1).max(3),
  exercises: z.array(exerciseSchema).min(1).max(4),
  trainingAdvice: z.array(z.string().trim().min(10).max(400)).min(2).max(6),
  ...sourceFieldsSchema.shape,
});

const weightSchema = z.object({
  tactical: z.number().int().min(0).max(5).optional(),
  positional: z.number().int().min(0).max(5).optional(),
  aggressive: z.number().int().min(0).max(5).optional(),
  defensive: z.number().int().min(0).max(5).optional(),
  endgame: z.number().int().min(0).max(5).optional(),
});

const assessmentExerciseSchema = z.object({
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(140),
  title: z.string().trim().min(3).max(180),
  prompt: z.string().trim().min(15).max(600),
  fen: z.string().trim().min(10).max(140),
  userSide: z.enum(["WHITE", "BLACK"]).optional(),
  choices: z
    .array(
      z.object({
        id: z
          .string()
          .trim()
          .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
          .max(80),
        label: z.string().trim().min(3).max(160),
        description: z.string().trim().min(15).max(600),
        weights: weightSchema,
      }),
    )
    .min(3)
    .max(5),
});

const contentFileSchema = z.object({
  version: z.number().int().min(1).max(10),
  styles: z.array(styleSchema).min(1),
  assessment: z.array(assessmentExerciseSchema).min(5).max(20),
});

export class ChessStylesContentValidationError extends Error {
  readonly issues: string[];

  constructor(context: string, issues: string[]) {
    super(`${context}: ${issues.join("; ")}`);
    this.name = "ChessStylesContentValidationError";
    this.issues = issues;
  }
}

function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.length ? issue.path.join(".") : "root";
    return `${path}: ${issue.message}`;
  });
}

function sideToMoveFromFenLocal(fen: string): "WHITE" | "BLACK" {
  const parts = fen.trim().split(/\s+/);
  return parts[1] === "b" ? "BLACK" : "WHITE";
}

function validateAlternatives(
  context: string,
  defaultFen: string,
  alternatives: ChessStyleDefinition["examples"][number]["alternatives"],
): string[] {
  const issues: string[] = [];
  let hasBest = false;
  for (const [index, alternative] of alternatives.entries()) {
    const altContext = `${context} alternative ${index + 1}`;
    const fen = alternative.fen ?? defaultFen;
    const fenIssues = validateLegalPositionFen(fen, altContext);
    issues.push(...fenIssues);
    if (fenIssues.length > 0) continue;
    try {
      replayAcademyMoves(fen, [alternative.san]);
    } catch (error) {
      issues.push(
        `${altContext}: "${alternative.san}" is not legal in ${fen} (${
          error instanceof Error ? error.message : "illegal move"
        }).`,
      );
    }
    if (alternative.verdict === "best") hasBest = true;
  }
  if (!hasBest) {
    issues.push(`${context}: at least one alternative must be marked best.`);
  }
  return issues;
}

function validateExample(styleId: string, example: ChessStyleExample): string[] {
  const issues: string[] = [];
  const context = `${styleId} example ${example.id}`;
  const startFen = example.startFen ?? STARTING_FEN;
  issues.push(...validateLegalPositionFen(startFen, context));
  if (issues.length > 0) return issues;

  let replay: ReturnType<typeof replayAcademyMoves>;
  try {
    replay = replayAcademyMoves(startFen, example.moves);
  } catch (error) {
    issues.push(
      `${context}: ${error instanceof Error ? error.message : "illegal example line"}`,
    );
    return issues;
  }

  if (example.kind === "game" && !example.historical) {
    issues.push(`${context}: historical game examples must include game information.`);
  }
  if (example.kind === "position" && example.historical) {
    issues.push(`${context}: original position examples must not claim historical game attribution.`);
  }
  if (example.kind === "game" && example.historical) {
    const info = example.historical;
    if (info.termination === "checkmate") {
      const finalChess = new Chess(replay.moves.at(-1)!.fenAfter);
      if (!finalChess.isCheckmate()) {
        issues.push(`${context}: game marked as ending by checkmate is not checkmate.`);
      }
    }
  }

  const seenPlies = new Set<number>();
  for (const annotation of example.annotations) {
    if (seenPlies.has(annotation.ply)) {
      issues.push(`${context}: duplicate annotation for ply ${annotation.ply}.`);
    }
    seenPlies.add(annotation.ply);
    const actual = replay.moves[annotation.ply - 1];
    if (!actual) {
      issues.push(
        `${context}: annotation ply ${annotation.ply} is outside the ${replay.moves.length}-ply line.`,
      );
      continue;
    }
    if (normalizeAcademySan(annotation.san) !== normalizeAcademySan(actual.san)) {
      issues.push(
        `${context}: annotation ply ${annotation.ply} says "${annotation.san}" but the move is "${actual.san}".`,
      );
    }
  }

  issues.push(...validateAlternatives(context, startFen, example.alternatives));
  return issues;
}

function validateStyleExercise(
  styleId: string,
  exercise: ChessStyleExercise,
): string[] {
  const issues: string[] = [];
  const context = `${styleId} exercise ${exercise.id}`;
  issues.push(...validateLegalPositionFen(exercise.fen, context));
  if (issues.length > 0) return issues;

  const userSide = exercise.userSide ?? sideToMoveFromFenLocal(exercise.fen);
  if (userSide !== sideToMoveFromFenLocal(exercise.fen)) {
    issues.push(`${context}: userSide ${userSide} must match the side to move.`);
  }

  const acceptedNormalized = new Set(
    exercise.acceptedMoves.map((move) => normalizeAcademySan(move)),
  );
  const candidateSans = new Set<string>();
  for (const [index, candidate] of exercise.candidateMoves.entries()) {
    try {
      replayAcademyMoves(exercise.fen, [candidate.san]);
    } catch (error) {
      issues.push(
        `${context}: candidate move ${index + 1} "${candidate.san}" is illegal (${
          error instanceof Error ? error.message : "illegal move"
        }).`,
      );
    }
    const normalized = normalizeAcademySan(candidate.san);
    if (candidateSans.has(normalized)) {
      issues.push(`${context}: duplicate candidate move "${candidate.san}".`);
    }
    candidateSans.add(normalized);
    if (acceptedNormalized.has(normalized) && candidate.verdict !== "best") {
      issues.push(
        `${context}: accepted move "${candidate.san}" must be marked best.`,
      );
    }
  }

  for (const accepted of exercise.acceptedMoves) {
    const normalized = normalizeAcademySan(accepted);
    if (!candidateSans.has(normalized)) {
      issues.push(
        `${context}: accepted move "${accepted}" must appear in candidateMoves.`,
      );
    }
  }

  if (
    !exercise.candidateMoves.some(
      (candidate) => candidate.verdict === "best",
    )
  ) {
    issues.push(`${context}: at least one candidate move must be marked best.`);
  }

  return issues;
}

function validateAssessmentExercise(
  exercise: StyleAssessmentExercise,
): string[] {
  const issues: string[] = [];
  const context = `assessment ${exercise.slug}`;
  issues.push(...validateLegalPositionFen(exercise.fen, context));
  if (issues.length > 0) return issues;

  const side = sideToMoveFromFenLocal(exercise.fen);
  const userSide = exercise.userSide ?? side;
  if (userSide !== side) {
    issues.push(`${context}: userSide ${userSide} must match the side to move.`);
  }

  const seenChoiceIds = new Set<string>();
  for (const choice of exercise.choices) {
    if (seenChoiceIds.has(choice.id)) {
      issues.push(`${context}: duplicate choice id "${choice.id}".`);
    }
    seenChoiceIds.add(choice.id);
    const entries = Object.entries(choice.weights).filter(
      ([, value]) => typeof value === "number" && value > 0,
    );
    if (entries.length === 0) {
      issues.push(`${context}: choice "${choice.id}" must assign at least one tendency weight.`);
    }
    for (const key of Object.keys(choice.weights)) {
      if (!STYLE_TENDENCIES.includes(key as (typeof STYLE_TENDENCIES)[number])) {
        issues.push(`${context}: unknown tendency "${key}" in choice "${choice.id}".`);
      }
    }
  }
  return issues;
}


export function parseChessStyleDefinition(raw: unknown): ChessStyleDefinition {
  const parsed = styleSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ChessStylesContentValidationError(
      "Chess style content failed schema validation",
      formatZodIssues(parsed.error),
    );
  }
  const style = parsed.data as ChessStyleDefinition;
  const issues: string[] = [];
  const requiredTopics = CHESS_STYLE_REQUIRED_TOPICS[style.id] ?? [];
  const topicNames = new Set(style.topics.map((topic) => topic.name.toLowerCase()));
  if (topicNames.size !== style.topics.length) {
    issues.push(`${style.id}: duplicate topic names.`);
  }
  for (const required of requiredTopics) {
    if (!topicNames.has(required.toLowerCase())) {
      issues.push(`${style.id}: missing required topic "${required}".`);
    }
  }
  for (const example of style.examples) {
    issues.push(...validateExample(style.id, example));
  }
  for (const exercise of style.exercises) {
    issues.push(...validateStyleExercise(style.id, exercise));
  }
  if (issues.length > 0) {
    throw new ChessStylesContentValidationError(
      "Chess style content failed chess validation",
      issues,
    );
  }
  return style;
}

export function parseStyleAssessmentExercise(
  raw: unknown,
): StyleAssessmentExercise {
  const parsed = assessmentExerciseSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ChessStylesContentValidationError(
      "Style assessment exercise failed schema validation",
      formatZodIssues(parsed.error),
    );
  }
  const exercise = parsed.data as StyleAssessmentExercise;
  const issues = validateAssessmentExercise(exercise);
  if (issues.length > 0) {
    throw new ChessStylesContentValidationError(
      "Style assessment exercise failed chess validation",
      issues,
    );
  }
  return exercise;
}

export function parseChessStylesContent(
  raw: unknown,
): ChessStylesContentFile {
  const parsed = contentFileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ChessStylesContentValidationError(
      "Chess styles content failed schema validation",
      formatZodIssues(parsed.error),
    );
  }

  const issues: string[] = [];
  const seenStyleIds = new Set<string>();
  const seenExampleIds = new Set<string>();
  const seenExerciseIds = new Set<string>();

  for (const style of parsed.data.styles as ChessStyleDefinition[]) {
    if (seenStyleIds.has(style.id)) {
      issues.push(`duplicate style id "${style.id}".`);
    }
    seenStyleIds.add(style.id);

    const requiredTopics = CHESS_STYLE_REQUIRED_TOPICS[style.id] ?? [];
    const topicNames = new Set(style.topics.map((topic) => topic.name.toLowerCase()));
    if (topicNames.size !== style.topics.length) {
      issues.push(`${style.id}: duplicate topic names.`);
    }
    for (const required of requiredTopics) {
      if (!topicNames.has(required.toLowerCase())) {
        issues.push(`${style.id}: missing required topic "${required}".`);
      }
    }

    for (const example of style.examples) {
      if (seenExampleIds.has(example.id)) {
        issues.push(`duplicate example id "${example.id}" across styles.`);
      }
      seenExampleIds.add(example.id);
      issues.push(...validateExample(style.id, example));
    }
    for (const exercise of style.exercises) {
      if (seenExerciseIds.has(exercise.id)) {
        issues.push(`duplicate exercise id "${exercise.id}" across styles.`);
      }
      seenExerciseIds.add(exercise.id);
      issues.push(...validateStyleExercise(style.id, exercise));
    }
  }

  for (const requiredId of CHESS_STYLE_IDS) {
    if (!seenStyleIds.has(requiredId)) {
      issues.push(`missing required style "${requiredId}".`);
    }
  }

  const tendencyTotals: Record<string, number> = {};
  const seenAssessmentSlugs = new Set<string>();
  for (const exercise of parsed.data.assessment as StyleAssessmentExercise[]) {
    if (seenAssessmentSlugs.has(exercise.slug)) {
      issues.push(`duplicate assessment exercise slug "${exercise.slug}".`);
    }
    seenAssessmentSlugs.add(exercise.slug);
    issues.push(...validateAssessmentExercise(exercise));
    for (const choice of exercise.choices) {
      for (const [tendency, weight] of Object.entries(choice.weights)) {
        if (typeof weight === "number" && weight > 0) {
          tendencyTotals[tendency] = (tendencyTotals[tendency] ?? 0) + weight;
        }
      }
    }
  }
  for (const tendency of STYLE_TENDENCIES) {
    if ((tendencyTotals[tendency] ?? 0) <= 0) {
      issues.push(`assessment never offers any weight for tendency "${tendency}".`);
    }
  }

  if (issues.length > 0) {
    throw new ChessStylesContentValidationError(
      "Chess styles content failed chess validation",
      issues,
    );
  }

  return {
    version: parsed.data.version,
    styles: parsed.data.styles as ChessStyleDefinition[],
    assessment: parsed.data.assessment as StyleAssessmentExercise[],
  };
}
