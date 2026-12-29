import { describe, expect, it } from "vitest";
import { loadContentFromDisk } from "@/server/content/load-content";
import {
  AcademyContentValidationError,
  parseAcademyContentFile,
  parseAcademyLessonContent,
  validateAcademyLessonIssues,
} from "@/modules/academy/content-parse";
import {
  ENDGAME_CATEGORIES,
  LEARNING_PATHS,
  MIDDLEGAME_CATEGORIES,
  allTopicsForTrack,
} from "@/modules/academy/curriculum";
import {
  evaluateAcademyObjective,
  replayAcademyMoves,
  sanToUci,
  uciToSan,
} from "@/modules/academy/chess";
import {
  academyAccuracy,
  applyAcademyAttempt,
  masteryLabel,
} from "@/modules/academy/progress";
import type {
  AcademyEngineDrillExercise,
  AcademyLessonContent,
} from "@/modules/academy/types";

const content = loadContentFromDisk();

function cloneLesson(track: "middlegame" | "endgame"): AcademyLessonContent {
  const lesson = content.academyLessons.find((item) => item.track === track);
  if (!lesson) throw new Error(`Missing ${track} lesson`);
  return structuredClone(lesson);
}

describe("academy curriculum content", () => {
  it("imports every declared middlegame and endgame topic with validated examples and exercises", () => {
    const middlegame = content.academyLessons.filter(
      (lesson) => lesson.track === "middlegame",
    );
    const endgame = content.academyLessons.filter(
      (lesson) => lesson.track === "endgame",
    );
    expect(middlegame).toHaveLength(34);
    expect(endgame).toHaveLength(27);

    for (const category of MIDDLEGAME_CATEGORIES) {
      for (const topic of category.topics) {
        const lesson = middlegame.find((item) => item.slug === topic.slug);
        expect(lesson, `middlegame topic ${topic.slug}`).toBeDefined();
        expect(lesson?.category).toBe(category.id);
        expect(lesson?.title.toLowerCase()).toContain(topic.title.toLowerCase());
        expect(lesson?.exercise.kind).toBe("best-move");
      }
    }
    for (const category of ENDGAME_CATEGORIES) {
      for (const topic of category.topics) {
        const lesson = endgame.find((item) => item.slug === topic.slug);
        expect(lesson, `endgame topic ${topic.slug}`).toBeDefined();
        expect(lesson?.category).toBe(category.id);
        expect(lesson?.title.toLowerCase()).toContain(topic.title.toLowerCase());
        expect(lesson?.exercise.kind).toBe("play-vs-engine");
      }
    }
    expect(allTopicsForTrack("middlegame")).toHaveLength(34);
    expect(allTopicsForTrack("endgame")).toHaveLength(27);
  });

  it("uses all five curriculum levels across both tracks", () => {
    for (const track of ["middlegame", "endgame"] as const) {
      const levels = new Set(
        content.academyLessons
          .filter((lesson) => lesson.track === track)
          .map((lesson) => lesson.level),
      );
      expect(levels).toEqual(
        new Set(["BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT", "MASTER"]),
      );
    }
  });

  it("covers every lesson in a valid learning path and has honest source metadata", () => {
    for (const track of ["middlegame", "endgame"] as const) {
      const lessons = content.academyLessons.filter(
        (lesson) => lesson.track === track,
      );
      const lessonSlugs = new Set(lessons.map((lesson) => lesson.slug));
      const pathSlugs = LEARNING_PATHS.filter(
        (path) => path.track === track,
      ).flatMap((path) => [...path.lessonSlugs]);
      expect(new Set(pathSlugs)).toEqual(lessonSlugs);
      expect(pathSlugs).toHaveLength(lessons.length);
    }

    for (const lesson of content.academyLessons) {
      expect(lesson.examples.length, lesson.slug).toBeGreaterThanOrEqual(1);
      expect(lesson.commonMistakes.length, lesson.slug).toBeGreaterThanOrEqual(2);
      expect(lesson.sourceName.length, lesson.slug).toBeGreaterThan(3);
      expect(lesson.sourceLicense.length, lesson.slug).toBeGreaterThan(3);
      expect(lesson.sourceNotes.length, lesson.slug).toBeGreaterThan(10);
      const serialized = JSON.stringify(lesson);
      expect(serialized, `${lesson.slug} placeholder text`).not.toMatch(
        /\b[a-h]\?/,
      );
      expect(serialized, `${lesson.slug} placeholder text`).not.toContain(
        "orange?",
      );
    }
  });

  it("rejects malformed, unsafe, or inconsistent lesson content", () => {
    const invalidFen = cloneLesson("middlegame");
    invalidFen.examples[0].startFen = "invalid-fen-string";
    expect(validateAcademyLessonIssues(invalidFen).join(" ")).toMatch(/invalid starting FEN/i);

    const illegalMove = cloneLesson("middlegame");
    illegalMove.examples[0].moves[0] = "Qz9";
    expect(validateAcademyLessonIssues(illegalMove).join(" ")).toMatch(/illegal/i);

    const mismatchedAnnotation = cloneLesson("middlegame");
    mismatchedAnnotation.examples[0].annotations[0].san = "a3";
    expect(validateAcademyLessonIssues(mismatchedAnnotation).join(" ")).toMatch(
      /annotation ply/i,
    );

    const duplicateLesson = { ...cloneLesson("middlegame") };
    expect(() =>
      parseAcademyContentFile({
        track: "middlegame",
        lessons: [duplicateLesson, duplicateLesson],
      }),
    ).toThrow(AcademyContentValidationError);

    const illegalAccepted = cloneLesson("middlegame");
    if (illegalAccepted.exercise.kind === "best-move") {
      illegalAccepted.exercise.acceptedMoves = ["Qh8"];
      illegalAccepted.exercise.candidateMoves = [
        { san: "Qh8", verdict: "best", explanation: "This move is not legal." },
        {
          san: illegalAccepted.exercise.candidateMoves[0].san,
          verdict: "playable",
          explanation: "A legal alternative candidate move.",
        },
      ];
      expect(validateAcademyLessonIssues(illegalAccepted).join(" ")).toMatch(
        /accepted move .* not legal/i,
      );
    }

    const badEngineObjective = cloneLesson("endgame");
    if (badEngineObjective.exercise.kind === "play-vs-engine") {
      badEngineObjective.exercise = {
        ...badEngineObjective.exercise,
        objectiveType: "SURVIVE",
        targetPlies: undefined,
      };
      expect(validateAcademyLessonIssues(badEngineObjective).join(" ")).toMatch(
        /requires targetPlies/i,
      );
    }

    const terminalDrill = cloneLesson("endgame");
    if (terminalDrill.exercise.kind === "play-vs-engine") {
      terminalDrill.exercise = {
        ...terminalDrill.exercise,
        fen: "7k/6Q1/6K1/8/8/8/8/8 b - - 0 1",
      };
      expect(validateAcademyLessonIssues(terminalDrill).join(" ")).toMatch(
        /already game over|checkmate|stalemate/i,
      );
    }
  });

  it("parses a valid lesson object directly and normalizes move helpers", () => {
    const lesson = cloneLesson("middlegame");
    expect(parseAcademyLessonContent(lesson).slug).toBe(lesson.slug);
    const replay = replayAcademyMoves(undefined, ["e4", "e5", "Nf3"]);
    expect(replay.fens).toHaveLength(4);
    expect(replay.moves.map((move) => move.san)).toEqual(["e4", "e5", "Nf3"]);
    expect(replay.moves[0].color).toBe("white");
    expect(replay.moves[1].color).toBe("black");
    const uci = sanToUci("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "e4");
    expect(uci).toBe("e2e4");
    expect(uciToSan("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "e2e4")).toBe("e4");
    expect(uciToSan("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "e2e5")).toBeNull();
  });
});

describe("academy objective evaluation", () => {
  it("detects checkmate for the user and checkmate against the user", () => {
    const mateFen = "7k/8/6K1/8/8/8/8/R7 w - - 0 1";
    const exercise: AcademyEngineDrillExercise = {
      kind: "play-vs-engine",
      prompt: "Deliver checkmate in one.",
      fen: mateFen,
      objective: "Checkmate the black king.",
      evaluationKind: "technical",
      objectiveType: "CHECKMATE",
      userSide: "WHITE",
      planPoints: ["Use the rook on the eighth rank.", "Cover the escape squares."],
      hints: ["Look at the back rank."],
      explanation: "Ra8 is checkmate because the white king controls the escape squares.",
    };

    const won = evaluateAcademyObjective(exercise, ["Ra8#"]);
    expect(won.achieved).toBe(true);
    expect(won.failed).toBe(false);
    expect(won.terminal).toBe(true);
    expect(won.userColor).toBe("w");
    expect(won.reason).toMatch(/checkmate/i);

    const lost = evaluateAcademyObjective(
      { ...exercise, userSide: "BLACK" },
      ["Ra8#"],
    );
    expect(lost.achieved).toBe(false);
    expect(lost.failed).toBe(true);
    expect(lost.reason).toMatch(/checkmated/i);
  });

  it("detects promotion, draw, target plies, and illegal move input", () => {
    const promotion: AcademyEngineDrillExercise = {
      kind: "play-vs-engine",
      prompt: "Promote the pawn.",
      fen: "7k/P7/8/8/8/8/8/7K w - - 0 1",
      objective: "Promote the a-pawn.",
      evaluationKind: "technical",
      objectiveType: "PROMOTION",
      userSide: "WHITE",
      planPoints: ["Push the a-pawn.", "Promote on a8."],
      hints: ["The a8 square is empty."],
      explanation: "a8=Q promotes immediately.",
    };
    expect(evaluateAcademyObjective(promotion, ["a8=Q+"]).achieved).toBe(true);
    const notYet = evaluateAcademyObjective(promotion, ["Kh2"]);
    expect(notYet.achieved).toBe(false);
    expect(notYet.failed).toBe(false);
    expect(() => evaluateAcademyObjective(promotion, ["Qh8"])).toThrow(/illegal/i);

    const drawExercise: AcademyEngineDrillExercise = {
      ...promotion,
      fen: "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1",
      objectiveType: "DRAW",
      objective: "Hold the draw.",
      targetPlies: 4,
    };
    const draw = evaluateAcademyObjective(drawExercise, []);
    expect(draw.achieved).toBe(true);
    expect(draw.reason).toMatch(/draw/i);

    const surviveExercise: AcademyEngineDrillExercise = {
      ...promotion,
      fen: "8/8/8/4k3/8/8/4KP2/8 w - - 0 1",
      objectiveType: "SURVIVE",
      objective: "Survive two plies.",
      targetPlies: 2,
    };
    const survived = evaluateAcademyObjective(surviveExercise, ["Kf3", "Kd4"]);
    expect(survived.achieved).toBe(true);
    expect(survived.reason).toMatch(/survived 2 plies/i);
    expect(survived.plies).toBe(2);

    const practice = evaluateAcademyObjective(
      { ...surviveExercise, objectiveType: "PRACTICE" },
      ["Kf3"],
    );
    expect(practice.achieved).toBe(false);
    expect(practice.reason).toMatch(/play 2 plies/i);
  });
});

describe("academy progress calculations", () => {
  it("increments mastery only on success, caps it at 5, and tracks accuracy and best time", () => {
    let state = {
      attempts: 0,
      correct: 0,
      mastery: 0,
      exerciseCompleted: false,
      completed: false,
      bestTimeSeconds: null as number | null,
    };
    expect(masteryLabel(0)).toBe("Not started");
    expect(academyAccuracy({ attempts: 0, correct: 0 })).toBe(0);

    state = applyAcademyAttempt(state, { success: false, timeSeconds: 99 });
    expect(state).toMatchObject({
      attempts: 1,
      correct: 0,
      mastery: 0,
      exerciseCompleted: false,
      completed: false,
      bestTimeSeconds: null,
    });

    state = applyAcademyAttempt(state, { success: true, timeSeconds: 40 });
    expect(state).toMatchObject({
      attempts: 2,
      correct: 1,
      mastery: 1,
      exerciseCompleted: true,
      completed: true,
      bestTimeSeconds: 40,
    });
    expect(academyAccuracy(state)).toBe(50);

    for (let index = 0; index < 8; index += 1) {
      state = applyAcademyAttempt(state, { success: true, timeSeconds: 30 - index });
    }
    expect(state.mastery).toBe(5);
    expect(state.bestTimeSeconds).toBe(23);
    expect(state.attempts).toBe(10);
    expect(state.correct).toBe(9);
    expect(masteryLabel(state.mastery)).toBe("Mastered");
    expect(academyAccuracy(state)).toBe(90);

    state = applyAcademyAttempt(state, { success: false, timeSeconds: 5 });
    expect(state.mastery).toBe(5);
    expect(state.bestTimeSeconds).toBe(23);
    expect(academyAccuracy(state)).toBe(82);
  });
});
