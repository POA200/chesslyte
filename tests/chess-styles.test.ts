import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { loadContentFromDisk } from "@/server/content/load-content";
import {
  CHESS_STYLE_IDS,
  CHESS_STYLE_REQUIRED_TOPICS,
  ChessStylesContentValidationError,
  STYLE_TENDENCIES,
  TENDENCY_META,
  STYLE_PROFILE_DISCLAIMER,
  buildStyleProfileSummary,
  computeTendencyResults,
  parseChessStyleDefinition,
  parseChessStylesContent,
  parseStyleAssessmentExercise,
  toClientAssessmentExercise,
  toClientStyleExercise,
} from "@/modules/chess-styles";
import { replayAcademyMoves } from "@/modules/academy/chess";

const content = loadContentFromDisk();
const styles = content.chessStyles;
const assessment = content.styleAssessmentExercises;
const byId = new Map<string, (typeof styles)[number]>(styles.map((style) => [style.id, style]));

function cloneStyle(id: string) {
  const style = byId.get(id);
  if (!style) throw new Error(`Missing style ${id}`);
  return structuredClone(style);
}

describe("chess styles academy content", () => {
  it("covers all six styles and every required subtopic", () => {
    expect(styles.map((style) => style.id).sort()).toEqual(
      [...CHESS_STYLE_IDS].sort(),
    );
    for (const style of styles) {
      const topicNames = new Set(
        style.topics.map((topic) => topic.name.toLowerCase()),
      );
      for (const required of CHESS_STYLE_REQUIRED_TOPICS[style.id]) {
        expect(topicNames.has(required.toLowerCase()), `${style.id}: ${required}`).toBe(true);
      }
      expect(style.philosophy.length).toBeGreaterThan(60);
      expect(style.typicalPlans.length).toBeGreaterThanOrEqual(3);
      expect(style.strengths.length).toBeGreaterThanOrEqual(2);
      expect(style.weaknesses.length).toBeGreaterThanOrEqual(2);
      expect(style.trainingAdvice.length).toBeGreaterThanOrEqual(2);
      expect(style.examples.length).toBeGreaterThanOrEqual(1);
      expect(style.exercises.length).toBeGreaterThanOrEqual(2);
      expect(style.sourceLicense).toMatch(/original|public-domain/i);
      expect(style.sourceNotes.length).toBeGreaterThan(10);
    }
  });

  it("verifies annotated positions, alternative moves, and historical game scores", () => {
    const gameExamples = styles.flatMap((style) =>
      style.examples.filter((example) => example.kind === "game"),
    );
    expect(gameExamples).toHaveLength(4);
    const expectedGames = [
      {
        titleIncludes: "Immortal Game",
        white: "Adolf Anderssen",
        black: "Lionel Kieseritzky",
        year: 1851,
        result: "1-0",
      },
      {
        titleIncludes: "Evergreen Game",
        white: "Adolf Anderssen",
        black: "Jean Dufresne",
        year: 1852,
        result: "1-0",
      },
      {
        titleIncludes: "Opera Game",
        white: "Paul Morphy",
        black: "Duke Karl of Brunswick & Count Isouard",
        year: 1858,
        result: "1-0",
      },
      {
        titleIncludes: "Game of the Century",
        white: "Donald Byrne",
        black: "Bobby Fischer",
        year: 1956,
        result: "0-1",
      },
    ];
    for (const expected of expectedGames) {
      const game = gameExamples.find((example) =>
        example.title.includes(expected.titleIncludes),
      );
      expect(game, expected.titleIncludes).toBeDefined();
      expect(game?.historical).toMatchObject({
        white: expected.white,
        black: expected.black,
        year: expected.year,
        result: expected.result,
        termination: "checkmate",
      });
      expect(game?.moves.length).toBeGreaterThan(30);
      expect(game?.sourceUrl).toMatch(/^https:\/\/en\.wikipedia\.org\//);
      expect(game?.sourceLicense.toLowerCase()).toContain("public-domain");
      expect(game?.sourceNotes.toLowerCase()).toContain("original");
      expect(game?.sourceNotes.toLowerCase()).toContain("chess.js");
      const replay = replayAcademyMoves(game?.startFen, game!.moves);
      expect(new Chess(replay.moves.at(-1)!.fenAfter).isCheckmate()).toBe(true);
    }

    for (const style of styles) {
      for (const example of style.examples) {
        const replay = replayAcademyMoves(example.startFen, example.moves);
        expect(example.annotations.length).toBeGreaterThanOrEqual(1);
        for (const annotation of example.annotations) {
          expect(replay.moves[annotation.ply - 1]?.san).toBe(annotation.san);
        }
        expect(example.alternatives.length).toBeGreaterThanOrEqual(1);
        expect(example.alternatives.some((item) => item.verdict === "best")).toBe(true);
        for (const alternative of example.alternatives) {
          expect(() =>
            replayAcademyMoves(alternative.fen ?? example.startFen, [alternative.san]),
          ).not.toThrow();
          expect(alternative.explanation.length).toBeGreaterThanOrEqual(15);
          expect(alternative.strategicConsequence.length).toBeGreaterThanOrEqual(15);
        }
        if (example.kind === "game") {
          expect(example.historical).toBeDefined();
        } else {
          expect(example.historical).toBeUndefined();
        }
      }

      for (const exercise of style.exercises) {
        const accepted = exercise.acceptedMoves;
        expect(accepted.length).toBeGreaterThanOrEqual(1);
        for (const move of accepted) {
          expect(() => replayAcademyMoves(exercise.fen, [move])).not.toThrow();
          const candidate = exercise.candidateMoves.find(
            (item) => item.san === move,
          );
          expect(candidate?.verdict).toBe("best");
        }
        for (const candidate of exercise.candidateMoves) {
          expect(() =>
            replayAcademyMoves(exercise.fen, [candidate.san]),
          ).not.toThrow();
        }
        const client = toClientStyleExercise(style, exercise);
        expect(client.candidates.every((item) => Object.keys(item).join() === "san")).toBe(true);
        expect(client).not.toHaveProperty("acceptedMoves");
      }
    }
  });

  it("provides a complete legal assessment and computes tendency shares from real choices", () => {
    expect(assessment).toHaveLength(8);
    const offered = new Set<string>();
    for (const exercise of assessment) {
      expect(exercise.choices.length).toBeGreaterThanOrEqual(3);
      const seen = new Set<string>();
      for (const choice of exercise.choices) {
        expect(seen.has(choice.id)).toBe(false);
        seen.add(choice.id);
        const positive = Object.entries(choice.weights).filter(([, value]) => (value ?? 0) > 0);
        expect(positive.length).toBeGreaterThan(0);
        for (const [tendency] of positive) {
          expect(STYLE_TENDENCIES).toContain(tendency as (typeof STYLE_TENDENCIES)[number]);
          offered.add(tendency);
        }
      }
      const client = toClientAssessmentExercise(exercise);
      for (const choice of client.choices) {
        expect(Object.keys(choice).sort()).toEqual(["description", "id", "label"]);
      }
      expect(JSON.stringify(client)).not.toContain('"weights"');
    }
    expect([...offered].sort()).toEqual([...STYLE_TENDENCIES].sort());

    // Simulate one chosen option per exercise; every result is computed from those weights.
    const responses = assessment.map((exercise) => ({
      weights: exercise.choices[0].weights as Record<string, number>,
    }));
    const results = computeTendencyResults(responses);
    expect(results).toHaveLength(5);
    expect(results.reduce((sum, result) => sum + result.share, 0)).toBe(100);
    for (const result of results) {
      expect(result.weightedScore).toBeGreaterThan(0);
      expect(result.styleId).toBe(TENDENCY_META[result.tendency].styleId);
      expect(result.description).not.toMatch(/personality|you are/i);
    }
    expect(results.map((result) => result.share)).toEqual(
      [...results].sort((a, b) => b.share - a.share).map((result) => result.share),
    );

    const profile = buildStyleProfileSummary(responses, assessment.length);
    expect(profile.completed).toBe(true);
    expect(profile.answered).toBe(assessment.length);
    expect(profile.total).toBe(assessment.length);
    expect(profile.weakerAreas).toHaveLength(2);
    expect(profile.disclaimer).toBe(STYLE_PROFILE_DISCLAIMER);
    expect(profile.disclaimer.toLowerCase()).toContain("not fixed labels");
    expect(profile.disclaimer.toLowerCase()).toContain("personality");

    // Tendency results sort from strongest to strongest-adjacent weakest.
    const tacticalHeavy = computeTendencyResults([
      { weights: { tactical: 4, positional: 1 } },
      { weights: { aggressive: 2 } },
    ]);
    expect(tacticalHeavy[0]?.tendency).toBe("tactical");
    expect(tacticalHeavy[0]?.share).toBe(57);
    const empty = buildStyleProfileSummary([], assessment.length);
    expect(empty.completed).toBe(false);
    expect(empty.results).toEqual([]);
  });

  it("rejects misleading, illegal, or incomplete style content", () => {
    const badFen = cloneStyle("aggressive");
    badFen.examples[0].startFen = "invalid-fen";
    expect(() => parseChessStyleDefinition(badFen)).toThrow(
      ChessStylesContentValidationError,
    );

    const badTopic = cloneStyle("positional");
    badTopic.topics = badTopic.topics.filter(
      (topic) => topic.name !== "Pawn structure",
    );
    expect(() => parseChessStyleDefinition(badTopic)).toThrow(
      /missing required topic/i,
    );

    const fakeHistorical = cloneStyle("defensive");
    fakeHistorical.examples[0].kind = "game";
    fakeHistorical.examples[0].historical = {
      white: "Unknown Player",
      black: "Unknown Player",
      event: "Unknown",
      year: 2020,
      result: "1-0",
      termination: "checkmate",
    };
    expect(() => parseChessStyleDefinition(fakeHistorical)).toThrow(
      /checkmate/i,
    );

    const mislabeledPosition = cloneStyle("aggressive");
    mislabeledPosition.examples[0].historical = {
      white: "Someone",
      black: "Someone Else",
      event: "Invented",
      year: 1900,
      result: "1-0",
      termination: "checkmate",
    };
    expect(() => parseChessStyleDefinition(mislabeledPosition)).toThrow(
      /must not claim historical/i,
    );

    const badExercise = cloneStyle("dynamic");
    badExercise.exercises[0].acceptedMoves = ["Qz9"];
    expect(() => parseChessStyleDefinition(badExercise)).toThrow(
      ChessStylesContentValidationError,
    );

    const badAssessment = structuredClone(assessment[0]);
    badAssessment.choices[0].weights = {};
    expect(() => parseStyleAssessmentExercise(badAssessment)).toThrow(
      /tendency weight/i,
    );

    const duplicateStyles = styles.map((style) => structuredClone(style));
    duplicateStyles[1].id = duplicateStyles[0].id;
    expect(() =>
      parseChessStylesContent({
        version: 1,
        styles: duplicateStyles,
        assessment: structuredClone(assessment),
      }),
    ).toThrow(ChessStylesContentValidationError);
  });
});
