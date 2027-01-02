import type { BoardSide } from "@/modules/chess/orientation";
import type {
  LearningSessionDefinition,
  LearningSessionState,
  LearningStep,
} from "@/modules/learning/types";
import type { GameMoveReview, GameReview, MoveClassification } from "@/modules/analysis/review";
import type { PuzzleClientPayload } from "@/modules/puzzles/types";
import type { CheckmateAttemptFeedback } from "@/modules/checkmate-patterns/types";
import type {
  AcademyBestMoveExercise,
  AcademyBestMoveFeedback,
  AcademyEngineDrillExercise,
} from "@/modules/academy/types";
import { ACADEMY_OBJECTIVE_LABELS } from "@/modules/academy/types";
import {
  plainTextForSpeech,
  sanToSpeech,
  stripSanFromText,
  truncateForSpeech,
} from "./notation";
import type { NarrationContext } from "./types";

export interface NarrationCue {
  text: string;
  context: NarrationContext;
}

function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function ensureSentence(text: string): string {
  const clean = collapse(text);
  if (!clean) return "";
  return /[.!?]$/.test(clean) ? clean : `${clean}.`;
}

function firstSentence(text: string): string {
  const clean = collapse(text);
  if (!clean) return "";
  const match = clean.match(/^.*?[.!?](?:\s|$)/);
  return (match ? match[0] : clean).trim();
}

function sideLabel(side: BoardSide): string {
  return side === "white" ? "White" : "Black";
}

function practiceIdea(definition: LearningSessionDefinition): string {
  const source = definition.description ?? definition.subtitle ?? "";
  const cleaned = stripSanFromText(source)
    .replace(/\b\d+\.{1,3}\s*/g, " ")
    .replace(/^[\s,;:.-]+/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  const sentence = firstSentence(cleaned);
  if (!sentence || sentence.length < 12) return "";
  // Generic practice instructions ("Train White's moves in this line.") add
  // noise rather than guidance.
  if (/^(?:train|practice)\b/i.test(sentence)) return "";
  return truncateForSpeech(sentence, 140);
}

/**
 * Builds the spoken narration for the current step of any learning session.
 *
 * Mode rules:
 * - Training (studying): narrate the demonstrated move and explanation.
 * - Practice (practising): guide the learner without announcing the expected
 *   move; the board arrows already provide visual guidance.
 * - Mastery (solving): never speak move notation, step titles, annotations or
 *   hints before completion, so the narrator cannot give away the solution.
 */
export function buildLearningNarration({
  definition,
  state,
  step,
}: {
  definition: LearningSessionDefinition;
  state: LearningSessionState;
  step: LearningStep | null;
}): NarrationCue | null {
  const side = sideLabel(definition.userSide);
  const title = collapse(definition.title ?? "");

  // Training marks the final step as completed while still showing its move,
  // so only Practice and Mastery treat `completed` as the end of narration.
  if (state.completed && state.mode !== "training") {
    if (state.mode === "mastery") {
      return {
        text: `Mastery complete. Score ${state.mastery.score}.`,
        context: "solving",
      };
    }
    return { text: "Line complete. Well done.", context: "practising" };
  }

  if (!step) {
    if (state.completed) {
      return {
        text: `${title ? `${title}. ` : ""}Lesson complete. Well done.`,
        context: "study",
      };
    }
    return null;
  }

  if (state.mode === "training") {
    if (!step.move) {
      const main =
        collapse(step.mainText) || collapse(step.shortExplanation);
      const introTitle = title || collapse(step.title);
      const text = main && main !== introTitle ? `${introTitle}. ${main}` : introTitle;
      return text ? { text: ensureSentence(text), context: "study" } : null;
    }
    const colorName = step.move.color === "white" ? "White" : "Black";
    const explanation = collapse(step.mainText);
    const fallback = `Play ${step.move.san} in this position.`;
    const genericDescription = collapse(definition.description ?? "");
    const parts = [
      `Move ${step.move.moveNumber}. ${colorName} plays ${step.move.san}.`,
    ];
    if (
      explanation &&
      explanation.toLowerCase() !== fallback.toLowerCase() &&
      explanation.toLowerCase() !== step.move.san.toLowerCase() &&
      explanation.toLowerCase() !== genericDescription.toLowerCase()
    ) {
      parts.push(ensureSentence(explanation));
    }
    return { text: collapse(parts.join(" ")), context: "study" };
  }

  if (state.mode === "practice") {
    if (state.feedback?.kind === "error") {
      return {
        text: "Not quite. That's not the lesson move. Try again.",
        context: "practising",
      };
    }
    if (
      state.hintVisible &&
      state.feedback?.kind === "info" &&
      state.feedback.text.startsWith("Hint:")
    ) {
      // Hints are only spoken after the learner explicitly asks for one.
      return { text: state.feedback.text, context: "practising" };
    }
    if (!step.move) {
      return {
        text: `Practice mode. Reproduce the moves for ${side}. Wrong moves snap back so you can try again.`,
        context: "practising",
      };
    }
    const isUserMove = step.move.color === definition.userSide;
    if (!isUserMove) {
      const prefix = state.feedback?.kind === "success" ? "Correct. " : "";
      return {
        text: `${prefix}Opponent plays ${step.move.san}.`,
        context: "practising",
      };
    }
    const idea = practiceIdea(definition);
    const initial =
      state.stepIndex === (definition.practiceStartPly ?? 0) && !state.feedback;
    const prefix = initial ? "Practice mode. " : "";
    const base = `${prefix}Your move. Find the lesson move for ${side}.`;
    if (idea) {
      return {
        text: `${base} Remember: ${idea}`,
        context: "practising",
      };
    }
    return { text: base, context: "practising" };
  }

  // Mastery mode — keep this branch free of solution text.
  if (state.feedback?.kind === "error") {
    return {
      text: "Not quite. Restarting the mastery sequence from the beginning.",
      context: "solving",
    };
  }
  if (!step.move) {
    return {
      text: `Mastery mode. Reproduce the lesson moves for ${side} from memory.`,
      context: "solving",
    };
  }
  const isUserMove = step.move.color === definition.userSide;
  if (!isUserMove) {
    const prefix = state.feedback?.kind === "success" ? "Correct. " : "";
    return {
      text: `${prefix}Opponent plays ${step.move.san}.`,
      context: "solving",
    };
  }
  if (state.hintVisible) {
    return {
      text: "Hint shown. Use it carefully.",
      context: "solving",
    };
  }
  const initial =
    state.stepIndex === (definition.masteryStartPly ?? 0) && !state.feedback;
  if (initial) {
    return {
      text: `Mastery mode. Reproduce the lesson moves for ${side} from memory. Your move.`,
      context: "solving",
    };
  }
  return {
    text: "Your move. Find the lesson move from memory.",
    context: "solving",
  };
}

export interface PuzzleIntroNarrationInput {
  objective: string;
  sideToMove: PuzzleClientPayload["sideToMove"];
  setupMove?: { san: string } | null;
  timed?: boolean;
}

/**
 * Reads a puzzle's instructions before the learner's move. Never includes the
 * solution or theme hints that would give the tactic away.
 */
export function buildPuzzleIntroNarration(
  input: PuzzleIntroNarrationInput,
): NarrationCue {
  const side = input.sideToMove === "WHITE" ? "White" : "Black";
  const parts = [input.timed ? "Timed puzzle." : "Puzzle."];
  if (input.objective.trim()) parts.push(ensureSentence(input.objective));
  parts.push(`${side} to move.`);
  if (input.setupMove?.san) {
    parts.push(`Opponent played ${input.setupMove.san}.`);
  }
  parts.push("Find the best move.");
  return { text: collapse(parts.join(" ")), context: "solving" };
}

export type PuzzleFeedbackEvent =
  | "correct-step"
  | "solved"
  | "incorrect-retry"
  | "incorrect-final"
  | "revealed"
  | "hint";

export interface PuzzleFeedbackNarrationInput {
  event: PuzzleFeedbackEvent;
  explanation?: string | null;
  solutionSan?: readonly string[];
  hintSan?: string | null;
  /** Timed modes (Rush/Survival) keep feedback short. */
  concise?: boolean;
}

function sanSequenceLine(sans: readonly string[] | undefined): string {
  if (!sans || sans.length === 0) return "";
  return sans
    .slice(0, 8)
    .map((san) => sanToSpeech(san))
    .join(", ");
}

export function buildPuzzleFeedbackNarration(
  input: PuzzleFeedbackNarrationInput,
): NarrationCue {
  const explanation = collapse(input.explanation ?? "");
  const line = sanSequenceLine(input.solutionSan);
  let text = "";
  switch (input.event) {
    case "hint":
      text = input.hintSan
        ? `Hint: ${input.hintSan}.`
        : "Hint shown on the board.";
      break;
    case "correct-step":
      text = input.concise ? "Correct." : "Correct. Keep going.";
      break;
    case "solved": {
      text = input.concise
        ? "Correct. Puzzle solved."
        : "Correct. Puzzle solved. Well done.";
      if (!input.concise && explanation) {
        text = `${text} ${truncateForSpeech(explanation, 420)}`;
      }
      break;
    }
    case "incorrect-retry":
      text = input.concise
        ? "Not quite."
        : "Not quite. That's not the best move. Try again.";
      break;
    case "incorrect-final": {
      text = input.concise
        ? "Not quite. That's not the best move."
        : "Not quite. That's not the solution.";
      if (!input.concise && line) {
        text = `${text} The main line is ${line}.`;
      }
      break;
    }
    case "revealed": {
      text = "Solution revealed.";
      if (line) text = `${text} The main line is ${line}.`;
      if (explanation) text = `${text} ${truncateForSpeech(explanation, 420)}`;
      break;
    }
  }
  return { text: collapse(text), context: "solving" };
}

const CLASSIFICATION_SPEECH: Record<MoveClassification, string> = {
  brilliant: "a brilliant move",
  great: "a great move",
  best: "the best move",
  excellent: "an excellent move",
  good: "a good move",
  book: "a book move",
  inaccuracy: "an inaccuracy",
  mistake: "a mistake",
  blunder: "a blunder",
};

function classificationSentence(move: GameMoveReview): string {
  if (move.isBookMove) return "That is a verified opening book move.";
  if (move.isBestMove) return "That was the best move.";
  return `That is classified as ${CLASSIFICATION_SPEECH[move.classification]}.`;
}

/** Spoken explanation for one reviewed move in the game analysis workspace. */
export function buildReviewedMoveNarration(move: GameMoveReview): NarrationCue {
  const color = move.color === "white" ? "White" : "Black";
  const parts = [
    `Move ${move.moveNumber}. ${color} played ${move.san}.`,
    classificationSentence(move),
  ];
  if (!move.isBestMove && move.bestMoveSan) {
    parts.push(`The best move was ${move.bestMoveSan}.`);
  }
  if (move.missedOpportunity) {
    parts.push("This missed a winning opportunity.");
  }
  parts.push(`Accuracy ${Math.round(move.accuracy)} percent.`);
  return { text: collapse(parts.join(" ")), context: "reviewing" };
}

function importantReviewMove(moves: readonly GameMoveReview[]): GameMoveReview | null {
  const severity: Record<MoveClassification, number> = {
    blunder: 6,
    mistake: 5,
    inaccuracy: 4,
    brilliant: 3,
    great: 2,
    best: 1,
    excellent: 1,
    good: 0,
    book: 0,
  };
  let best: GameMoveReview | null = null;
  let bestScore = 0;
  for (const move of moves) {
    const score = severity[move.classification] + (move.missedOpportunity ? 1 : 0);
    if (score > bestScore) {
      best = move;
      bestScore = score;
    }
  }
  return bestScore >= 4 ? best : null;
}

function pluralCount(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/** Spoken game-review summary highlighting the key moments. */
export function buildReviewSummaryNarration(review: GameReview): NarrationCue {
  const parts = ["Game review complete."];
  if (review.opening?.name) {
    parts.push(`Opening: ${review.opening.name}.`);
  }
  if (review.moves.length > 0) {
    parts.push(`White accuracy ${Math.round(review.white.accuracy)} percent.`);
    parts.push(`Black accuracy ${Math.round(review.black.accuracy)} percent.`);
  }
  const blunders =
    review.white.counts.blunder + review.black.counts.blunder;
  const mistakes =
    review.white.counts.mistake + review.black.counts.mistake;
  const missed =
    review.white.missedOpportunities + review.black.missedOpportunities;
  if (blunders + mistakes + missed > 0) {
    parts.push(
      `There were ${pluralCount(blunders, "blunder")}, ${pluralCount(
        mistakes,
        "mistake",
      )}, and ${pluralCount(missed, "missed opportunity", "missed opportunities")}.`,
    );
  } else if (review.moves.length > 0) {
    parts.push("No major mistakes were found.");
  }
  const key = importantReviewMove(review.moves);
  if (key) {
    const color = key.color === "white" ? "White" : "Black";
    let moment = `The key moment was move ${key.moveNumber}: ${color} played ${key.san}, ${CLASSIFICATION_SPEECH[key.classification]}.`;
    if (!key.isBestMove && key.bestMoveSan) {
      moment += ` The best move was ${key.bestMoveSan}.`;
    }
    if (key.missedOpportunity) {
      moment += " This missed a winning opportunity.";
    }
    parts.push(moment);
  }
  return { text: collapse(parts.join(" ")), context: "reviewing" };
}

/** Narration for an AI-written game review (Markdown stripped and bounded). */
export function buildAiReviewNarration(content: string): NarrationCue | null {
  const plain = truncateForSpeech(plainTextForSpeech(content), 900);
  if (!plain) return null;
  return { text: plain, context: "reviewing" };
}

export interface CheckmateExerciseNarrationInput {
  patternName: string;
  type: string;
  prompt: string;
}

export function buildCheckmateExerciseIntroNarration(
  exercise: CheckmateExerciseNarrationInput,
): NarrationCue {
  const parts = ["Checkmate practice.", ensureSentence(exercise.patternName)];
  if (exercise.prompt.trim()) parts.push(ensureSentence(exercise.prompt));
  return { text: collapse(parts.join(" ")), context: "solving" };
}

export function buildCheckmateFeedbackNarration(
  feedback: CheckmateAttemptFeedback,
): NarrationCue {
  const parts = [ensureSentence(feedback.message)];
  if (feedback.correct) {
    if (feedback.complete) {
      if (feedback.explanation) parts.push(ensureSentence(feedback.explanation));
      const line = sanSequenceLine(feedback.solutionSan);
      if (line && !feedback.explanation) parts.push(`The line is ${line}.`);
    } else if (feedback.autoReply?.san) {
      parts.push(`Opponent replies ${feedback.autoReply.san}.`);
    }
  }
  return { text: collapse(parts.join(" ")), context: "solving" };
}

export function buildAcademyExerciseIntroNarration(
  exercise: AcademyBestMoveExercise | AcademyEngineDrillExercise,
): NarrationCue {
  const parts = [
    ensureSentence(exercise.prompt),
    `Objective: ${ensureSentence(exercise.objective)}`,
  ];
  if (exercise.kind === "play-vs-engine") {
    parts.push(`Goal: ${ACADEMY_OBJECTIVE_LABELS[exercise.objectiveType]}.`);
  }
  return { text: collapse(parts.join(" ")), context: "solving" };
}

export function buildAcademyBestMoveFeedbackNarration(
  feedback: AcademyBestMoveFeedback,
): NarrationCue {
  const parts = [ensureSentence(feedback.message)];
  if (feedback.explanation.trim()) parts.push(ensureSentence(feedback.explanation));
  return { text: collapse(parts.join(" ")), context: "solving" };
}

export interface EngineDrillFeedbackNarrationInput {
  kind: "success" | "failure";
  reason: string;
  explanation?: string;
}

export function buildEngineDrillFeedbackNarration(
  input: EngineDrillFeedbackNarrationInput,
): NarrationCue {
  const parts = [
    input.kind === "success" ? "Drill complete." : "Drill ended.",
    ensureSentence(input.reason),
  ];
  if (input.kind === "success" && input.explanation?.trim()) {
    parts.push(ensureSentence(input.explanation));
  }
  return { text: collapse(parts.join(" ")), context: "solving" };
}

export interface StyleLearnNarrationInput {
  styleName: string;
  exampleTitle: string;
  exampleDescription: string;
  ply: number;
  move: { moveNumber: number; color: "white" | "black"; san: string } | null;
  annotationText?: string | null;
}

export function buildStyleLearnNarration(
  input: StyleLearnNarrationInput,
): NarrationCue {
  if (input.ply > 0 && input.move) {
    const color = input.move.color === "white" ? "White" : "Black";
    const parts = [
      `Move ${input.move.moveNumber}. ${color} plays ${input.move.san}.`,
    ];
    if (input.annotationText?.trim()) {
      parts.push(ensureSentence(input.annotationText));
    }
    return { text: collapse(parts.join(" ")), context: "study" };
  }
  const parts = [
    ensureSentence(input.styleName),
    ensureSentence(input.exampleTitle),
    ensureSentence(input.exampleDescription),
  ];
  return { text: collapse(parts.filter(Boolean).join(" ")), context: "study" };
}

export function buildStylePracticeIntroNarration(input: {
  styleName: string;
  prompt: string;
}): NarrationCue {
  const parts = [
    `Style practice: ${ensureSentence(input.styleName)}`,
    ensureSentence(input.prompt),
  ];
  return { text: collapse(parts.join(" ")), context: "solving" };
}

export function buildStyleFeedbackNarration(feedback: {
  correct: boolean;
  message: string;
  explanation: string;
  strategicConsequence?: string;
}): NarrationCue {
  const parts = [ensureSentence(feedback.message)];
  if (feedback.explanation.trim()) parts.push(ensureSentence(feedback.explanation));
  if (feedback.strategicConsequence?.trim()) {
    parts.push(ensureSentence(feedback.strategicConsequence));
  }
  return { text: collapse(parts.join(" ")), context: "solving" };
}
