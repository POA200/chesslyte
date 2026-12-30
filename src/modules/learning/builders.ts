import { Chess } from "chess.js";
import {
  LESSON_ARROW_COLOR,
} from "@/modules/chess/annotations";
import {
  STARTING_FEN,
  promotionToSymbol,
  type PromotionPiece,
} from "@/modules/chess/game";
import { boardSideFromColor, type BoardSide } from "@/modules/chess/orientation";
import type { Square } from "@/modules/chess/types";
import { splitSanLine } from "@/modules/openings/content-parse";
import type { MoveAnnotation } from "@/modules/openings/types";
import type { AcademyExample } from "@/modules/academy/types";
import type { TrapDetailView } from "@/modules/openings/view-types";
import {
  normalizeAcademySan,
} from "@/modules/academy/chess";
import {
  sideToMoveFromFen,
} from "@/modules/chess/game";
import type {
  LearningSessionDefinition,
  LearningStep,
  LearningVariation,
} from "./types";

export interface LearningLineMoveInput {
  san: string;
  text?: string;
  title?: string;
  shortExplanation?: string;
  variations?: LearningVariation[];
}

export interface BuildLearningLineSessionInput {
  lessonKey: string;
  module: string;
  title: string;
  subtitle?: string;
  description?: string;
  startFen?: string;
  userSide?: BoardSide;
  moves: Array<string | LearningLineMoveInput>;
  annotations?: readonly MoveAnnotation[];
  hints?: string[];
  trainingStartPly?: number;
  practiceStartPly?: number;
  masteryStartPly?: number;
  includeIntroStep?: boolean;
  introTitle?: string;
  introText?: string;
  sourceName?: string;
  sourceUrl?: string;
  sourceLicense?: string;
  metadata?: Record<string, string | string[] | undefined>;
}

function promotionFromChess(promotion: string | undefined): PromotionPiece | undefined {
  if (!promotion) return undefined;
  const map: Record<string, PromotionPiece> = {
    q: "queen",
    r: "rook",
    b: "bishop",
    n: "knight",
  };
  return map[promotion.toLowerCase()];
}

function shortenText(text: string | undefined, fallback: string): string {
  if (!text?.trim()) return fallback;
  const clean = text.trim().replace(/\s+/g, " ");
  if (clean.length <= 120) return clean;
  const firstSentence = clean.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim();
  if (firstSentence && firstSentence.length <= 160) return firstSentence;
  return `${clean.slice(0, 117).trimEnd()}…`;
}

/**
 * Builds step-by-step learning data from a legal SAN line. Each move becomes a
 * step with its position before/after, arrow and square highlights, and the
 * expected user move flag derived from the side the learner plays.
 */
export function buildLearningLineSession(
  input: BuildLearningLineSessionInput,
): LearningSessionDefinition {
  const startFen = input.startFen?.trim() || STARTING_FEN;
  const chess = new Chess(startFen);
  const userSide = input.userSide ?? sideToMoveFromFen(startFen);
  const annotationsByPly = new Map<number, MoveAnnotation>();
  for (const annotation of input.annotations ?? []) {
    annotationsByPly.set(annotation.ply, annotation);
  }

  const steps: LearningStep[] = [];
  if (input.includeIntroStep) {
    const introTitle = input.introTitle ?? input.title;
    const introText = input.introText ?? input.description ?? "";
    steps.push({
      id: `${input.lessonKey}-intro`,
      stepNumber: 1,
      title: introTitle,
      shortExplanation: shortenText(introText, "Overview"),
      mainText: introText || input.description || introTitle,
      fen: startFen,
      fenBefore: startFen,
      fenAfter: startFen,
      move: null,
      arrows: [],
      squareHighlights: [],
      pieceHighlights: [],
      annotations: input.description ? [input.description] : [],
      variations: [],
      expectedUserMove: false,
      completionCondition: "read",
    });
  }

  input.moves.forEach((rawMove, index) => {
    const moveInput: LearningLineMoveInput =
      typeof rawMove === "string" ? { san: rawMove } : rawMove;
    const fenBefore = chess.fen();
    const san = normalizeAcademySan(moveInput.san);
    let move;
    try {
      move = chess.move(san);
    } catch (error) {
      throw new Error(
        `Could not build learning step ${index + 1} for "${input.title}": ${
          error instanceof Error ? error.message : "illegal move"
        }`,
      );
    }
    if (!move) {
      throw new Error(
        `Could not build learning step ${index + 1} for "${input.title}": illegal move "${moveInput.san}".`,
      );
    }
    const fenAfter = chess.fen();
    const color = move.color === "w" ? "white" : "black";
    const promotion = promotionFromChess(move.promotion);
    const ply = index + 1;
    const annotation = annotationsByPly.get(ply);
    const text = moveInput.text ?? annotation?.text ?? input.description ?? "";
    const moveNumber =
      Number.parseInt(fenBefore.split(/\s+/)[5] ?? "1", 10) || 1;
    const isUserMove = color === userSide;
    const from = move.from as Square;
    const to = move.to as Square;
    const defaultTitle = `${moveNumber}${color === "white" ? "." : "..."} ${move.san}`;
    const step: LearningStep = {
      id: `${input.lessonKey}-step-${ply}`,
      stepNumber: (input.includeIntroStep ? 1 : 0) + ply + (input.includeIntroStep ? 0 : 0),
      title: moveInput.title ?? defaultTitle,
      shortExplanation:
        moveInput.shortExplanation ??
        shortenText(text, isUserMove ? `Find ${move.san}.` : `Opponent plays ${move.san}.`),
      mainText:
        text ||
        (isUserMove
          ? `Play ${move.san} in this position.`
          : `The opponent plays ${move.san}.`),
      fen: fenBefore,
      fenBefore,
      fenAfter,
      move: {
        san: move.san,
        uci: `${move.from}${move.to}${promotion ? promotionToSymbol(promotion) : ""}`,
        from,
        to,
        ...(promotion ? { promotion } : {}),
        color,
        moveNumber,
        ply,
        fenBefore,
        fenAfter,
      },
      arrows: [
        {
          from,
          to,
          color: LESSON_ARROW_COLOR,
        },
      ],
      squareHighlights: [
        { square: from, color: "#facc15", opacity: 0.32 },
        { square: to, color: "#22c55e", opacity: 0.32 },
      ],
      pieceHighlights: [
        { square: to, color: "#f59e0b", style: "glow" },
      ],
      annotations: text ? [text] : [],
      variations: moveInput.variations ?? [],
      expectedUserMove: isUserMove,
      completionCondition: ply === input.moves.length ? "line" : "move",
    };
    steps.push(step);
  });

  // Step numbers are 1-based across intro + moves.
  steps.forEach((step, index) => {
    step.stepNumber = index + 1;
  });

  return {
    id: input.lessonKey,
    lessonKey: input.lessonKey,
    module: input.module,
    title: input.title,
    subtitle: input.subtitle,
    description: input.description,
    startFen,
    userSide,
    steps,
    trainingStartPly: input.trainingStartPly,
    practiceStartPly: input.practiceStartPly,
    masteryStartPly: input.masteryStartPly,
    hints: input.hints,
    sourceName: input.sourceName,
    sourceUrl: input.sourceUrl,
    sourceLicense: input.sourceLicense,
    metadata: input.metadata,
  };
}

export interface BuildAcademyLessonSessionInput {
  lessonKey: string;
  lessonTitle: string;
  module?: string;
  example: AcademyExample;
  exampleIndex?: number;
  description?: string;
  hints?: string[];
  includeIntroStep?: boolean;
  userSide?: BoardSide;
  sourceName?: string;
  sourceUrl?: string;
  sourceLicense?: string;
}

export function buildAcademyExampleSession(
  input: BuildAcademyLessonSessionInput,
): LearningSessionDefinition {
  const startFen = input.example.startFen?.trim() || STARTING_FEN;
  const moves: LearningLineMoveInput[] = input.example.moves.map((san, index) => {
    const annotation = input.example.annotations.find(
      (item) => item.ply === index + 1,
    );
    return {
      san,
      text: annotation?.text ?? input.example.description,
    };
  });
  const introText = [input.example.description, input.description]
    .filter((part): part is string => Boolean(part?.trim()))
    .join("\n\n");
  return buildLearningLineSession({
    lessonKey: input.lessonKey,
    module: input.module ?? "academy",
    title:
      input.exampleIndex !== undefined
        ? `${input.lessonTitle} — ${input.example.title}`
        : input.lessonTitle,
    subtitle: input.example.title,
    description: input.example.description,
    startFen,
    userSide: input.userSide ?? sideToMoveFromFen(startFen),
    moves,
    hints: input.hints,
    includeIntroStep: input.includeIntroStep,
    introTitle: input.example.title || input.lessonTitle,
    introText: introText || input.example.description,
    sourceName: input.sourceName,
    sourceUrl: input.sourceUrl,
    sourceLicense: input.sourceLicense,
  });
}

export interface BuildOpeningSessionInput {
  lessonKey: string;
  openingSlug?: string;
  title: string;
  subtitle?: string;
  description?: string;
  startFen?: string;
  userSide: BoardSide;
  moves: string | readonly string[];
  annotations?: readonly MoveAnnotation[];
  includeIntroStep?: boolean;
  introTitle?: string;
  introText?: string;
  sourceName?: string;
  sourceUrl?: string;
  sourceLicense?: string;
  metadata?: Record<string, string | string[] | undefined>;
}

export function buildOpeningVariationSession(
  input: BuildOpeningSessionInput,
): LearningSessionDefinition {
  const sans =
    typeof input.moves === "string"
      ? splitSanLine(input.moves)
      : [...input.moves];
  const startFen = input.startFen?.trim() || STARTING_FEN;
  return buildLearningLineSession({
    lessonKey: input.lessonKey,
    module: "openings",
    title: input.title,
    subtitle: input.subtitle,
    description: input.description,
    startFen,
    userSide: input.userSide,
    moves: sans,
    annotations: input.annotations,
    includeIntroStep: input.includeIntroStep,
    introTitle: input.introTitle ?? input.title,
    introText: input.introText ?? input.description,
    sourceName: input.sourceName,
    sourceUrl: input.sourceUrl,
    sourceLicense: input.sourceLicense,
    metadata: input.metadata,
  });
}

export interface BuildTrapSessionInput {
  trap: TrapDetailView;
  includeIntroStep?: boolean;
  /** Customize the learner's side (defaults to the trap-setting side). */
  userSide?: BoardSide;
}

export function buildTrapSession(
  input: BuildTrapSessionInput,
): LearningSessionDefinition {
  const { trap } = input;
  const trapSide = boardSideFromColor(trap.side ?? "WHITE");
  const sans = splitSanLine(trap.moves);
  const definition = buildLearningLineSession({
    lessonKey: `trap:${trap.slug}`,
    module: "traps",
    title: trap.title,
    subtitle: trap.openingLabel ?? undefined,
    description: trap.description,
    startFen: trap.startingFen || STARTING_FEN,
    userSide: input.userSide ?? trapSide,
    moves: sans,
    annotations: trap.moveExplanations,
    includeIntroStep: input.includeIntroStep,
    introTitle: trap.title,
    introText: trap.description,
    sourceName: trap.sourceName ?? undefined,
    sourceUrl: trap.sourceUrl ?? undefined,
    sourceLicense: trap.sourceLicense ?? undefined,
    metadata: {
      opening: trap.openingLabel ?? "",
      eco: trap.ecoCode ?? "",
    },
  });

  // Practice starts with the punishing continuation after the critical mistake.
  const userSide = definition.userSide;
  const firstPracticeStep = definition.steps.findIndex(
    (step, index) =>
      index >= Math.max(0, trap.criticalMistakePly) &&
      step.move?.color === userSide,
  );
  return {
    ...definition,
    practiceStartPly: firstPracticeStep >= 0 ? firstPracticeStep : 0,
    metadata: {
      ...definition.metadata,
      criticalMistake: trap.criticalMistake,
      punishment: trap.punishment,
      explanation: trap.explanation,
      defensiveContinuation: trap.defensiveContinuation,
    },
  };
}

export function firstUserStepIndex(
  definition: Pick<LearningSessionDefinition, "steps" | "userSide">,
  fromIndex = 0,
): number {
  for (let index = Math.max(0, fromIndex); index < definition.steps.length; index += 1) {
    const step = definition.steps[index];
    if (step.move?.color === definition.userSide) return index;
  }
  return Math.min(Math.max(0, fromIndex), Math.max(0, definition.steps.length - 1));
}

export function stepHasMove(step: LearningStep): boolean {
  return step.move !== null;
}
