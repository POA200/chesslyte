import { describe, expect, it } from "vitest";
import {
  buildAcademyBestMoveFeedbackNarration,
  buildAcademyExerciseIntroNarration,
  buildAiReviewNarration,
  buildCheckmateExerciseIntroNarration,
  buildCheckmateFeedbackNarration,
  buildEngineDrillFeedbackNarration,
  buildLearningNarration,
  buildPuzzleFeedbackNarration,
  buildPuzzleIntroNarration,
  buildReviewSummaryNarration,
  buildReviewedMoveNarration,
  buildStyleFeedbackNarration,
  buildStyleLearnNarration,
  buildStylePracticeIntroNarration,
} from "@/modules/voice-coach/narration";
import type {
  AcademyBestMoveExercise,
  AcademyBestMoveFeedback,
  AcademyProgressSummary,
} from "@/modules/academy/types";
import { buildLearningLineSession } from "@/modules/learning/builders";
import {
  createInitialLearningState,
  goToTrainingStep,
  requestLearningHint,
  submitLearningMove,
  switchLearningMode,
} from "@/modules/learning/engine";
import type { GameMoveReview, GameReview } from "@/modules/analysis/review";

function line() {
  return buildLearningLineSession({
    lessonKey: "test:voice",
    module: "openings",
    title: "Italian Game",
    subtitle: "Giuoco Piano",
    description: "White develops pieces and aims the bishop at f7.",
    userSide: "white",
    moves: [
      { san: "e4", text: "Claim the centre with e4." },
      { san: "e5", text: "Black mirrors in the centre." },
      { san: "Nf3", text: "Nf3 develops the knight and attacks e5." },
      { san: "Nc6", text: "Black develops a knight toward the centre." },
    ],
  });
}

describe("learning narration mode rules", () => {
  it("narrates the demonstrated move and explanation in Training mode", () => {
    const definition = line();
    let state = createInitialLearningState(definition, "training");
    state = goToTrainingStep(state, 2);
    const cue = buildLearningNarration({
      definition,
      state,
      step: state.definition.steps[2],
    });
    expect(cue?.context).toBe("study");
    expect(cue?.text).toContain("Nf3");
    expect(cue?.text).toContain("develops the knight");
  });

  it("gives Practice guidance without revealing the expected move", () => {
    const definition = line();
    const state = createInitialLearningState(definition, "practice");
    const step = state.definition.steps[state.stepIndex];
    const cue = buildLearningNarration({ definition, state, step });
    expect(cue?.context).toBe("practising");
    expect(cue?.text.toLowerCase()).not.toContain(" nf3");
    expect(cue?.text.toLowerCase()).not.toContain("e4");
    expect(cue?.text).toContain("White");
  });

  it("reports incorrect Practice moves without revealing the answer", () => {
    const definition = line();
    let state = createInitialLearningState(definition, "practice");
    const result = submitLearningMove(state, { from: "d2", to: "d4" });
    state = result.state;
    const cue = buildLearningNarration({
      definition,
      state,
      step: state.definition.steps[state.stepIndex],
    });
    expect(cue?.text).toContain("Try again");
    expect(cue?.text.toLowerCase()).not.toContain("e4");
  });

  it("never reveals mastery moves, titles, annotations, or hints in speech", () => {
    const definition = line();
    let state = createInitialLearningState(definition, "mastery");
    // Advance to the first user move (step 0 is the user's e4).
    const expectedSan = definition.steps[state.stepIndex].move?.san;
    expect(expectedSan).toBe("e4");

    const initialCue = buildLearningNarration({
      definition,
      state,
      step: definition.steps[state.stepIndex],
    });
    expect(initialCue?.context).toBe("solving");
    expect(initialCue?.text).not.toContain("e4");
    expect(initialCue?.text).not.toContain("Claim the centre");

    const hint = requestLearningHint(state);
    state = hint.state;
    const hintCue = buildLearningNarration({
      definition,
      state,
      step: definition.steps[state.stepIndex],
    });
    expect(hintCue?.text).not.toContain("e4");

    const wrong = submitLearningMove(state, { from: "d2", to: "d4" });
    state = wrong.state;
    const resetCue = buildLearningNarration({
      definition,
      state,
      step: definition.steps[state.stepIndex],
    });
    expect(resetCue?.text).toContain("Restarting");
    expect(resetCue?.text).not.toContain("e4");
  });

  it("switches to Practice guidance without speaking SAN when switching modes", () => {
    const definition = line();
    let state = createInitialLearningState(definition, "training");
    state = switchLearningMode(state, "practice");
    const cue = buildLearningNarration({
      definition,
      state,
      step: definition.steps[state.stepIndex],
    });
    expect(cue?.text.toLowerCase()).not.toContain("e4");
  });
});

describe("puzzle narration", () => {
  it("reads instructions before the move without revealing the tactic", () => {
    const cue = buildPuzzleIntroNarration({
      objective: "Mate in 2",
      sideToMove: "WHITE",
      setupMove: { san: "Qh4" },
    });
    expect(cue.context).toBe("solving");
    expect(cue.text).toContain("Mate in 2");
    expect(cue.text).toContain("White to move");
    expect(cue.text).toContain("Opponent played Qh4");
    expect(cue.text).not.toMatch(/solution|knight|bishop/i);
  });

  it("gives brief spoken feedback for incorrect and correct moves", () => {
    expect(
      buildPuzzleFeedbackNarration({ event: "incorrect-retry" }).text,
    ).toContain("Try again");
    expect(
      buildPuzzleFeedbackNarration({ event: "correct-step" }).text,
    ).toBe("Correct. Keep going.");
    expect(
      buildPuzzleFeedbackNarration({ event: "correct-step", concise: true })
        .text,
    ).toBe("Correct.");
    expect(
      buildPuzzleFeedbackNarration({
        event: "incorrect-final",
        concise: true,
      }).text,
    ).toBe("Not quite. That's not the best move.");
    expect(
      buildPuzzleFeedbackNarration({
        event: "hint",
        hintSan: "Qxf7#",
      }).text,
    ).toBe("Hint: Qxf7#.");
    expect(
      buildPuzzleFeedbackNarration({
        event: "solved",
        explanation: "Mate in 2. The main line is Qxf7+ Nxf7.",
      }).text,
    ).toContain("Puzzle solved");
  });
});

const SAMPLE_MOVE: GameMoveReview = {
  ply: 1,
  moveNumber: 1,
  color: "white",
  san: "f3",
  uci: "f2f3",
  from: "f2",
  to: "f3",
  promotion: null,
  fenBefore: "",
  fenAfter: "",
  before: {
    fen: "",
    score: { type: "cp", value: 20 },
    whiteCp: 20,
    bestMove: "e2e4",
    depth: 12,
    terminal: null,
    winner: null,
  },
  after: {
    fen: "",
    score: { type: "cp", value: -200 },
    whiteCp: -200,
    bestMove: "e7e5",
    depth: 12,
    terminal: null,
    winner: null,
  },
  bestMove: "e2e4",
  bestMoveSan: "e4",
  cpLoss: 220,
  winProbabilityLoss: 15,
  accuracy: 42,
  classification: "blunder",
  isBestMove: false,
  isBookMove: false,
  missedOpportunity: false,
};

describe("game review narration", () => {
  it("describes a reviewed move, classification, and best move", () => {
    const cue = buildReviewedMoveNarration(SAMPLE_MOVE);
    expect(cue.context).toBe("reviewing");
    expect(cue.text).toContain("Move 1");
    expect(cue.text).toContain("f3");
    expect(cue.text).toContain("blunder");
    expect(cue.text).toContain("best move was e4");
    expect(cue.text).toContain("Accuracy 42 percent");
  });

  it("summarises accuracy and the key moment", () => {
    const review: GameReview = {
      initialFen: "",
      moves: [SAMPLE_MOVE],
      white: {
        moveCount: 1,
        accuracy: 42,
        averageCpLoss: 220,
        counts: {
          brilliant: 0,
          great: 0,
          best: 0,
          excellent: 0,
          good: 0,
          book: 0,
          inaccuracy: 0,
          mistake: 0,
          blunder: 1,
        },
        missedOpportunities: 0,
      },
      black: {
        moveCount: 0,
        accuracy: 0,
        averageCpLoss: 0,
        counts: {
          brilliant: 0,
          great: 0,
          best: 0,
          excellent: 0,
          good: 0,
          book: 0,
          inaccuracy: 0,
          mistake: 0,
          blunder: 0,
        },
        missedOpportunities: 0,
      },
      overallAccuracy: 42,
      opening: null,
      settings: {
        depth: 12,
        movetimeMs: 500,
        inaccuracyThresholdCp: 50,
        mistakeThresholdCp: 100,
        blunderThresholdCp: 250,
        winningThresholdCp: 200,
        mateScoreCp: 10000,
      },
      accuracyMethod: "winprob-logistic-v1",
      accuracyMethodDescription: "",
    };
    const cue = buildReviewSummaryNarration(review);
    expect(cue.text).toContain("White accuracy 42 percent");
    expect(cue.text).toContain("1 blunder");
    expect(cue.text).toContain("key moment");
  });
});

const PROGRESS: AcademyProgressSummary = {
  attempts: 1,
  correct: 1,
  mastery: 1,
  exerciseCompleted: true,
  completed: false,
  bestTimeSeconds: 12,
  lastPracticedAt: null,
};

describe("academy, checkmate, and style narration", () => {
  it("reads academy exercise instructions and feedback without the solution", () => {
    const exercise: AcademyBestMoveExercise = {
      kind: "best-move",
      prompt: "Black to move. Find a move that increases your piece activity.",
      fen: "r1bq1rk1/ppp2ppp/1bnp1n2/4p3/2B1P3/2NPBN2/PPP2PPP/R2QR1K1 b - - 5 8",
      objective: "Develop a piece with purpose and pressure.",
      evaluationKind: "strategic",
      acceptedMoves: ["Bg4"],
      candidateMoves: [],
      planPoints: [],
      hints: [],
      explanation: "Bg4 pins the knight and increases pressure.",
    };
    const intro = buildAcademyExerciseIntroNarration(exercise);
    expect(intro.context).toBe("solving");
    expect(intro.text).toContain("Find a move that increases your piece activity");
    expect(intro.text).toContain("Develop a piece with purpose and pressure");
    expect(intro.text).not.toContain("Bg4");

    const feedback: AcademyBestMoveFeedback = {
      correct: true,
      playedSan: "Bg4",
      playedUci: "c8g4",
      fenAfter: exercise.fen,
      evaluationKind: "strategic",
      acceptedMoves: [],
      candidateMoves: [],
      planPoints: [],
      explanation: "Bg4 pins the knight and increases pressure.",
      message: "Correct — this move fits the plan.",
      progress: PROGRESS,
      duplicate: false,
    };
    const spoken = buildAcademyBestMoveFeedbackNarration(feedback);
    expect(spoken.context).toBe("solving");
    expect(spoken.text).toContain("Correct");
    expect(spoken.text).toContain("increases pressure");
  });

  it("speaks checkmate prompts and feedback", () => {
    const intro = buildCheckmateExerciseIntroNarration({
      patternName: "King and Queen Mate",
      type: "mate-in-one",
      prompt: "Find the mating move.",
    });
    expect(intro.context).toBe("solving");
    expect(intro.text).toContain("King and Queen Mate");
    expect(intro.text).toContain("Find the mating move");

    const feedback = buildCheckmateFeedbackNarration({
      correct: true,
      message: "Correct — that is the mating move.",
      explanation: "The queen is protected by the king.",
      solutionSan: ["Qg7#"],
      exerciseId: "ex-1",
      complete: true,
    });
    expect(feedback.text).toContain("The queen is protected by the king");
  });

  it("speaks engine drill results concisely", () => {
    const success = buildEngineDrillFeedbackNarration({
      kind: "success",
      reason: "You promoted a pawn.",
      explanation: "Keep the king active.",
    });
    expect(success.text).toContain("Drill complete");
    expect(success.text).toContain("Keep the king active");
    const failure = buildEngineDrillFeedbackNarration({
      kind: "failure",
      reason: "The defending king reached the promotion square.",
      explanation: "Long explanation that should not play on failure.",
    });
    expect(failure.text).toContain("Drill ended");
    expect(failure.text).not.toContain("should not play");
  });

  it("narrates chess style examples, exercises, and feedback", () => {
    const intro = buildStyleLearnNarration({
      styleName: "Romantic",
      exampleTitle: "The Opera Game",
      exampleDescription: "Morphy develops quickly and attacks the king.",
      ply: 0,
      move: null,
    });
    expect(intro.context).toBe("study");
    expect(intro.text).toContain("The Opera Game");

    const move = buildStyleLearnNarration({
      styleName: "Romantic",
      exampleTitle: "The Opera Game",
      exampleDescription: "",
      ply: 3,
      move: { moveNumber: 2, color: "white", san: "Bc4" },
      annotationText: "Bc4 aims at f7.",
    });
    expect(move.text).toContain("White plays Bc4");
    expect(move.text).toContain("Bc4 aims at f7");

    const practice = buildStylePracticeIntroNarration({
      styleName: "Classical",
      prompt: "Choose the move that follows classical principles.",
    });
    expect(practice.context).toBe("solving");
    expect(practice.text).toContain("classical principles");

    const feedback = buildStyleFeedbackNarration({
      correct: true,
      message: "Correct — this is the principled move.",
      explanation: "It develops a piece toward the centre.",
      strategicConsequence: "White gains space and activity.",
    });
    expect(feedback.text).toContain("gains space and activity");
  });

  it("strips Markdown when narrating an AI game review", () => {
    const cue = buildAiReviewNarration(
      "## Key moments\n\n- **Move 8**: you missed e4.\n- Castle early.",
    );
    expect(cue?.context).toBe("reviewing");
    expect(cue?.text).toBe("Key moments Move 8: you missed e4. Castle early.");
  });
});
