import { describe, expect, it } from "vitest";
import {
  MAX_MASTERY_HINTS,
  advanceAutomaticStep,
  autoAdvanceAll,
  createInitialLearningState,
  firstTrainingStep,
  goToTrainingStep,
  lastTrainingStep,
  nextTrainingStep,
  persistenceSnapshot,
  previousTrainingStep,
  requestLearningHint,
  restartLearningMode,
  submitLearningMove,
  switchLearningMode,
} from "@/modules/learning/engine";
import {
  buildAcademyExampleSession,
  buildLearningLineSession,
  buildOpeningVariationSession,
  firstUserStepIndex,
} from "@/modules/learning/builders";
import { annotationsForLearningState } from "@/modules/learning/visuals";
import { STARTING_FEN } from "@/modules/chess/game";

function lineDefinition() {
  return buildLearningLineSession({
    lessonKey: "test:line",
    module: "openings",
    title: "Italian line",
    moves: ["e4", "e5", "Nf3"],
    userSide: "white",
  });
}

const E4 = { from: "e2", to: "e4" } as const;
const D4 = { from: "d2", to: "d4" } as const;
const NF3 = { from: "g1", to: "f3" } as const;

describe("learning line builders", () => {
  it("builds moves with positions, arrows, and expected user moves", () => {
    const definition = lineDefinition();
    expect(definition.steps).toHaveLength(3);
    expect(definition.userSide).toBe("white");
    expect(definition.steps.map((step) => step.move?.san)).toEqual([
      "e4",
      "e5",
      "Nf3",
    ]);
    expect(definition.steps.map((step) => step.expectedUserMove)).toEqual([
      true,
      false,
      true,
    ]);
    expect(definition.steps[0].arrows[0]).toMatchObject({
      from: "e2",
      to: "e4",
    });
    expect(definition.steps[0].fenBefore).toBe(STARTING_FEN);
    expect(definition.steps[0].fenAfter).not.toBe(STARTING_FEN);
    expect(definition.steps[1].fenBefore).toBe(
      definition.steps[0].fenAfter,
    );
  });

  it("supports intro read steps and opening/academy builders", () => {
    const withIntro = buildLearningLineSession({
      lessonKey: "test:intro",
      module: "academy",
      title: "Intro line",
      moves: ["e4"],
      userSide: "white",
      includeIntroStep: true,
      introTitle: "Welcome",
      introText: "Read this first.",
    });
    expect(withIntro.steps[0].move).toBeNull();
    expect(withIntro.steps[0].completionCondition).toBe("read");
    expect(withIntro.steps[0].title).toBe("Welcome");
    expect(withIntro.steps[1].stepNumber).toBe(2);
    expect(firstUserStepIndex(withIntro)).toBe(1);

    const opening = buildOpeningVariationSession({
      lessonKey: "opening:test",
      title: "Italian",
      userSide: "black",
      moves: "e4 e5 Nf3 Nc6",
    });
    expect(opening.module).toBe("openings");
    expect(opening.steps).toHaveLength(4);
    expect(opening.steps[0].expectedUserMove).toBe(false);
    expect(opening.steps[1].expectedUserMove).toBe(true);

    const academy = buildAcademyExampleSession({
      lessonKey: "academy:test",
      lessonTitle: "Lesson",
      example: {
        id: "ex1",
        title: "Example",
        fen: STARTING_FEN,
        moves: ["e4", "e5"],
        annotations: [],
        description: "Example description",
      } as never,
      includeIntroStep: true,
    });
    expect(academy.steps[0].completionCondition).toBe("read");
    expect(academy.steps[1].move?.san).toBe("e4");
  });
});

describe("training mode", () => {
  it("navigates steps automatically with the move demonstrated", () => {
    const definition = lineDefinition();
    let state = createInitialLearningState(definition, "training");
    expect(state.mode).toBe("training");
    expect(state.stepIndex).toBe(0);
    expect(state.fen).toBe(definition.steps[0].fenAfter);
    expect(state.completed).toBe(false);

    state = nextTrainingStep(state);
    expect(state.stepIndex).toBe(1);
    expect(state.fen).toBe(definition.steps[1].fenAfter);
    state = nextTrainingStep(state);
    expect(state.stepIndex).toBe(2);
    expect(state.completed).toBe(true);

    state = previousTrainingStep(state);
    expect(state.stepIndex).toBe(1);
    expect(state.completed).toBe(false);
    state = firstTrainingStep(state);
    expect(state.stepIndex).toBe(0);
    state = lastTrainingStep(state);
    expect(state.stepIndex).toBe(2);
    expect(state.completed).toBe(true);

    // Training ignores user move submissions.
    const result = submitLearningMove(
      createInitialLearningState(definition, "training"),
      E4,
    );
    expect(result.outcome).toBe("ignored");
  });
});

describe("practice mode", () => {
  it("auto-advances opponent moves and validates user moves", () => {
    const definition = lineDefinition();
    const state = autoAdvanceAll(
      createInitialLearningState(definition, "practice"),
    );
    expect(state.stepIndex).toBe(0);
    expect(state.fen).toBe(STARTING_FEN);
    expect(annotationsForLearningState(state).arrows?.length).toBeGreaterThan(0);

    const wrong = submitLearningMove(state, D4);
    expect(wrong.outcome).toBe("incorrect");
    expect(wrong.state.stepIndex).toBe(0);
    expect(wrong.state.fen).toBe(STARTING_FEN);
    expect(wrong.state.practiceWrongMoves).toBe(1);
    expect(wrong.state.feedback?.kind).toBe("error");

    const first = submitLearningMove(wrong.state, E4);
    expect(first.outcome).toBe("correct");
    expect(first.state.stepIndex).toBe(1);
    expect(first.state.fen).toBe(definition.steps[1].fenBefore);

    const afterOpponent = autoAdvanceAll(first.state);
    expect(afterOpponent.stepIndex).toBe(2);
    expect(afterOpponent.feedback?.text).toContain("e5");

    const finished = submitLearningMove(afterOpponent, NF3);
    expect(finished.outcome).toBe("completed");
    expect(finished.state.completed).toBe(true);
    expect(finished.state.modeProgress.practice.completed).toBe(true);
    const snapshot = persistenceSnapshot(finished.state);
    expect(snapshot).toMatchObject({
      mode: "practice",
      completed: true,
      stepsCompleted: 3,
      stepsTotal: 3,
      mistakes: 1,
    });
  });

  it("restarts practice while preserving previous hints count semantics", () => {
    const definition = lineDefinition();
    const state = autoAdvanceAll(
      createInitialLearningState(definition, "practice"),
    );
    const hint = requestLearningHint(state);
    expect(hint.shown).toBe(true);
    expect(hint.state.hintVisible).toBe(true);
    expect(hint.state.practiceHints).toBe(1);
    const restarted = restartLearningMode(hint.state);
    expect(restarted.stepIndex).toBe(0);
    expect(restarted.practiceHints).toBe(0);
    expect(restarted.hintVisible).toBe(false);
  });
});

describe("mastery mode", () => {
  it("scores correct moves, penalises hints, and hides visual hints", () => {
    const definition = lineDefinition();
    let state = createInitialLearningState(definition, "mastery");
    expect(annotationsForLearningState(state)).toEqual({});

    const hinted = requestLearningHint(state);
    expect(hinted.shown).toBe(true);
    expect(hinted.state.mastery.hintsUsed).toBe(1);
    expect(hinted.state.mastery.score).toBe(0);
    expect(annotationsForLearningState(hinted.state).arrows?.length).toBe(1);
    state = hinted.state;

    const first = submitLearningMove(state, E4);
    expect(first.outcome).toBe("correct");
    expect(first.state.mastery.correctMoves).toBe(1);
    expect(first.state.mastery.score).toBe(5);

    const afterOpponent = autoAdvanceAll(first.state);
    expect(afterOpponent.stepIndex).toBe(2);
    const completed = submitLearningMove(afterOpponent, NF3);
    expect(completed.outcome).toBe("completed");
    expect(completed.state.completed).toBe(true);
    expect(completed.state.mastery.completed).toBe(true);
    expect(completed.state.mastery.score).toBe(15);
    expect(completed.state.mastery.maxHints).toBe(MAX_MASTERY_HINTS);
    expect(completed.state.mastery.completedAt).not.toBeNull();
  });

  it("resets the whole sequence on a wrong move", () => {
    const definition = lineDefinition();
    let state = createInitialLearningState(definition, "mastery");
    state = submitLearningMove(state, E4).state;
    state = autoAdvanceAll(state);
    expect(state.stepIndex).toBe(2);
    expect(state.mastery.correctMoves).toBe(1);

    const wrong = submitLearningMove(state, D4);
    expect(wrong.outcome).toBe("reset");
    expect(wrong.state.stepIndex).toBe(0);
    expect(wrong.state.completed).toBe(false);
    expect(wrong.state.mastery.correctMoves).toBe(0);
    expect(wrong.state.mastery.mistakes).toBe(1);
    expect(wrong.state.mastery.attempts).toBe(2);
    expect(wrong.state.feedback?.kind).toBe("error");
  });

  it("limits mastery hints to five per session", () => {
    const definition = lineDefinition();
    let state = createInitialLearningState(definition, "mastery");
    for (let index = 0; index < MAX_MASTERY_HINTS; index += 1) {
      const result = requestLearningHint(state);
      expect(result.shown).toBe(true);
      state = result.state;
    }
    expect(state.mastery.hintsUsed).toBe(MAX_MASTERY_HINTS);
    const extra = requestLearningHint(state);
    expect(extra.shown).toBe(false);
    expect(extra.state.mastery.hintsUsed).toBe(MAX_MASTERY_HINTS);
    expect(extra.state.feedback?.kind).toBe("error");
  });

  it("restores completed mastery progress from persistence", () => {
    const definition = lineDefinition();
    const restored = createInitialLearningState(definition, "mastery", {
      modeProgress: { mastery: { stepIndex: 2, completed: true } },
      mastery: {
        hintsUsed: 1,
        mistakes: 0,
        score: 15,
        rawScore: 15,
        attempts: 2,
        completed: true,
        timeSeconds: 12,
      },
    });
    expect(restored.completed).toBe(true);
    expect(restored.mastery.completed).toBe(true);
    expect(restored.mastery.score).toBeGreaterThanOrEqual(15);
    expect(restored.fen).toBe(
      definition.steps[definition.steps.length - 1].fenAfter,
    );
    expect(restored.lastMove).toMatchObject({ from: "g1", to: "f3" });
  });
});

describe("mode switching and persistence", () => {
  it("preserves progress per mode when switching", () => {
    const definition = lineDefinition();
    let state = createInitialLearningState(definition, "training");
    state = goToTrainingStep(state, 1);
    state = switchLearningMode(state, "practice");
    expect(state.mode).toBe("practice");
    expect(state.stepIndex).toBe(0);
    state = autoAdvanceAll(state);
    state = submitLearningMove(state, E4).state;
    state = switchLearningMode(state, "training");
    expect(state.mode).toBe("training");
    expect(state.stepIndex).toBe(1);
    expect(state.modeProgress.practice.stepIndex).toBe(1);
  });

  it("keeps completed practice progress when switching modes", () => {
    const definition = lineDefinition();
    let state = autoAdvanceAll(
      createInitialLearningState(definition, "practice"),
    );
    state = submitLearningMove(state, E4).state;
    state = autoAdvanceAll(state);
    state = submitLearningMove(state, NF3).state;
    expect(state.completed).toBe(true);

    state = switchLearningMode(state, "mastery");
    expect(state.mode).toBe("mastery");
    expect(state.completed).toBe(false);
    state = switchLearningMode(state, "practice");
    expect(state.mode).toBe("practice");
    expect(state.completed).toBe(true);
    expect(state.fen).toBe(
      definition.steps[definition.steps.length - 1].fenAfter,
    );
    state = switchLearningMode(state, "training");
    expect(state.mode).toBe("training");
    state = restartLearningMode(state);
    expect(state.stepIndex).toBe(0);
    expect(state.completed).toBe(false);
    expect(state.modeProgress.training.completed).toBe(false);
    expect(state.fen).toBe(definition.steps[0].fenAfter);
  });

  it("does not spend a hint while an opponent move is advancing", () => {
    const definition = lineDefinition();
    let state = createInitialLearningState(definition, "practice");
    state = submitLearningMove(autoAdvanceAll(state), E4).state;
    expect(state.stepIndex).toBe(1);
    // The step now belongs to the opponent and is still auto-advancing.
    const hint = requestLearningHint(state);
    expect(hint.shown).toBe(false);
    expect(hint.state.practiceHints).toBe(0);
  });

  it("does not advance automatic steps in training or after completion", () => {
    const definition = lineDefinition();
    const training = createInitialLearningState(definition, "training");
    expect(advanceAutomaticStep(training)).toBeNull();
    const practice = autoAdvanceAll(
      createInitialLearningState(definition, "practice"),
    );
    expect(advanceAutomaticStep(practice)).toBeNull();
  });
});
