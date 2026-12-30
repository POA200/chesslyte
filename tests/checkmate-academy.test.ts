import { describe, expect, it } from "vitest";
import { loadContentFromDisk } from "@/server/content/load-content";
import {
  CheckmateContentValidationError,
  buildCheckmatePatternSession,
  buildIdentifyOptions,
  evaluateCheckmateMove,
  parseCheckmatePatternContent,
  parseCheckmatePatternsContent,
  toClientExercise,
} from "@/modules/checkmate-patterns";
import { replayAcademyMoves } from "@/modules/academy/chess";
import { Chess } from "chess.js";

const content = loadContentFromDisk();
const patterns = content.checkmatePatterns;
const bySlug = new Map(patterns.map((pattern) => [pattern.slug, pattern]));

function clonePattern(slug: string) {
  const pattern = bySlug.get(slug);
  if (!pattern) throw new Error(`Missing pattern ${slug}`);
  return structuredClone(pattern);
}

describe("checkmate academy content", () => {
  it("covers every required pattern by difficulty and marks the Greek gift as an attacking motif", () => {
    const required = {
      BEGINNER: [
        "King and Queen Mate",
        "King and Rook Mate",
        "Back-Rank Mate",
        "Ladder Mate",
        "Corridor Mate",
      ],
      INTERMEDIATE: [
        "Smothered Mate",
        "Arabian Mate",
        "Anastasia's Mate",
        "Boden's Mate",
        "Damiano's Mate",
        "Epaulette Mate",
        "Hook Mate",
        "Legal's Mate",
        "Morphy's Mate",
        "Opera Mate",
        "Blind Swine Mate",
      ],
      ADVANCED: [
        "Bishop and Knight Mate",
        "Two-Bishop Mating Pattern",
        "Queen and Bishop Combination",
        "Rook and Minor-Piece Mating Pattern",
        "Complex Mating Net",
        "Advanced King Hunt",
      ],
    } as const;

    expect(patterns).toHaveLength(25);
    for (const difficulty of ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const) {
      const names = new Set(
        patterns
          .filter((pattern) => pattern.difficulty === difficulty)
          .map((pattern) => pattern.name),
      );
      for (const name of required[difficulty]) {
        expect(names.has(name), `${difficulty} ${name}`).toBe(true);
      }
    }
    const greek = bySlug.get("greek-gift-sacrifice");
    expect(greek?.name).toBe("Greek Gift Sacrifice");
    expect(greek?.kind).toBe("attacking-motif");
    expect(greek?.description.toLowerCase()).toContain("not a");
    expect(greek?.tacticalExplanation.toLowerCase()).toContain("rather than assuming a forced mate");
    expect(greek?.sourceNotes.toLowerCase()).toContain("original");
    expect(bySlug.get("dovetail-mate")?.name).toBe("Dovetail Mate");
    expect(bySlug.get("corner-mate")?.name).toBe("Corner Mate");
  });

  it("uses legal demonstration positions and verified checkmating lines", () => {
    for (const pattern of patterns) {
      expect(pattern.description.length, pattern.slug).toBeGreaterThan(40);
      expect(pattern.tacticalExplanation.length, pattern.slug).toBeGreaterThan(40);
      expect(pattern.pieceCoordination.length, pattern.slug).toBeGreaterThan(30);
      expect(pattern.whyDefenseFails.length, pattern.slug).toBeGreaterThan(30);
      expect(pattern.alternativeDefenses.length, pattern.slug).toBeGreaterThanOrEqual(1);
      expect(pattern.annotations).toHaveLength(pattern.moves.length);
      const replay = replayAcademyMoves(pattern.startFen, pattern.moves);
      const finalPosition = new Chess(replay.moves.at(-1)!.fenAfter);
      if (pattern.kind === "checkmate-pattern") {
        expect(finalPosition.isCheckmate(), pattern.slug).toBe(true);
      } else {
        expect(finalPosition.isCheckmate(), pattern.slug).toBe(false);
      }
      for (const annotation of pattern.annotations) {
        expect(annotation.text.length).toBeGreaterThanOrEqual(10);
        expect(replay.moves[annotation.ply - 1]?.san).toBe(annotation.san);
      }
    }
  });

  it("provides every required practice type and validates solutions through the evaluator", () => {
    const typeCounts = new Map<string, number>();
    for (const pattern of patterns) {
      for (const exercise of pattern.practiceExercises) {
        typeCounts.set(exercise.type, (typeCounts.get(exercise.type) ?? 0) + 1);
        expect(exercise.hints.length).toBeGreaterThanOrEqual(1);
        expect(exercise.explanation.length).toBeGreaterThanOrEqual(20);
        if (exercise.type === "identify-pattern") {
          const client = toClientExercise(pattern, exercise, patterns);
          expect(client.options).toHaveLength(4);
          const slugs = client.options?.map((option) => option.patternSlug) ?? [];
          expect(new Set(slugs).size).toBe(4);
          expect(slugs).toContain(pattern.slug);
          expect(client.patternName).toBe("Pattern recognition");
          expect(client.patternName).not.toBe(pattern.name);
          expect(client.title.toLowerCase()).not.toContain(pattern.name.toLowerCase());
          for (const hint of client.hints) {
            expect(hint.toLowerCase()).not.toContain(pattern.name.toLowerCase());
          }
          expect(JSON.stringify(client)).not.toContain("solutionLines");
          expect(client).not.toHaveProperty("explanation");
          continue;
        }
        expect(exercise.solutionLines.length).toBeGreaterThanOrEqual(1);
        const line = exercise.solutionLines[0];
        const replay = replayAcademyMoves(exercise.fen, line);
        const finalChess = new Chess(replay.moves.at(-1)!.fenAfter);
        if (exercise.type === "attacking-sacrifice") {
          expect(finalChess.isCheckmate()).toBe(false);
        } else {
          expect(finalChess.isCheckmate(), exercise.id).toBe(true);
        }

        let priorMoves: string[] = [];
        let completed = false;
        for (let ply = 0; ply < line.length; ply += 2) {
          const expected = replay.moves[ply];
          const evaluation = evaluateCheckmateMove(
            exercise,
            priorMoves,
            expected.uci,
          );
          const isLastUserMove = ply + 1 >= line.length;
          if (isLastUserMove) {
            expect(evaluation.kind, exercise.id).toBe("complete");
            completed = true;
            if (evaluation.kind === "complete") {
              expect(evaluation.solutionSan).toEqual(
                replay.moves.map((move) => move.san),
              );
            }
          } else {
            expect(evaluation.kind, exercise.id).toBe("correct-step");
            if (evaluation.kind === "correct-step") {
              const expectedReply = replay.moves[ply + 1];
              expect(evaluation.autoReply.uci).toBe(expectedReply.uci);
              expect(evaluation.autoReply.san).toBe(expectedReply.san);
              priorMoves = [
                ...priorMoves,
                expected.uci,
                expectedReply.uci,
              ];
            }
          }
        }
        expect(completed, exercise.id).toBe(true);

        // A legal-but-wrong move is rejected and a stale prefix is rejected.
        const wrongMove = replay.moves[0].uci === "a1a8" ? "b1b8" : "a1a8";
        const wrong = evaluateCheckmateMove(exercise, [], wrongMove);
        expect(wrong.kind, exercise.id).toBe("wrong");
        const stale = evaluateCheckmateMove(exercise, ["e2e4"], replay.moves[0].uci);
        expect(stale.kind, exercise.id).toBe("invalid-prefix");
      }
    }

    for (const requiredType of [
      "identify-pattern",
      "find-mating-move",
      "complete-combination",
      "mate-in-1",
      "mate-in-2",
      "mate-in-3",
      "advanced-mating-net",
      "attacking-sacrifice",
    ]) {
      expect(typeCounts.get(requiredType) ?? 0, requiredType).toBeGreaterThan(0);
    }
  });

  it("builds interactive learning sessions and balanced identification options", () => {
    const greek = bySlug.get("greek-gift-sacrifice")!;
    const session = buildCheckmatePatternSession(greek);
    expect(session.title).toBe("Greek Gift Sacrifice");
    expect(session.startFen).toBe(greek.startFen);
    expect(session.steps).toHaveLength(greek.moves.length + 1);
    expect(session.steps[0]?.completionCondition).toBe("read");
    expect(session.steps[1]?.move?.san).toBe(greek.moves[0]);
    expect(session.steps[1]?.mainText).toContain(greek.annotations[0].text);
    expect(session.metadata?.kind).toBe("Attacking motif");

    const first = buildIdentifyOptions(greek, patterns);
    const second = buildIdentifyOptions(greek, patterns);
    expect(first).toEqual(second);
    expect(first).toHaveLength(4);
    expect(first.filter((option) => option.patternSlug === greek.slug)).toHaveLength(1);
    expect(new Set(first.map((option) => option.patternSlug)).size).toBe(4);
  });

  it("rejects illegal or misleading checkmate content", () => {
    const invalidFen = clonePattern("back-rank-mate");
    invalidFen.startFen = "not-a-fen";
    expect(() => parseCheckmatePatternContent(invalidFen)).toThrow(
      CheckmateContentValidationError,
    );

    const illegalMove = clonePattern("back-rank-mate");
    illegalMove.moves = ["Qz9"];
    expect(() => parseCheckmatePatternContent(illegalMove)).toThrow(
      CheckmateContentValidationError,
    );

    const notMate = clonePattern("back-rank-mate");
    notMate.moves = ["Re7"];
    notMate.annotations = [
      { ply: 1, san: "Re7", text: "Re7 is a legal rook move but not checkmate." },
    ];
    notMate.practiceExercises = notMate.practiceExercises.map((exercise) =>
      exercise.type === "identify-pattern"
        ? exercise
        : {
            ...exercise,
            solutionLines: [["Re7"]],
            type: "find-mating-move" as const,
          },
    );
    expect(() => parseCheckmatePatternContent(notMate)).toThrow(
      /checkmate/i,
    );

    const mislabeledGreek = clonePattern("greek-gift-sacrifice");
    mislabeledGreek.kind = "checkmate-pattern";
    expect(() => parseCheckmatePatternContent(mislabeledGreek)).toThrow(
      /checkmate/i,
    );

    const badAnnotation = clonePattern("arabian-mate");
    badAnnotation.annotations[0].san = "Rh8#";
    expect(() => parseCheckmatePatternContent(badAnnotation)).toThrow(
      /annotation/i,
    );

    const badIdentify = clonePattern("arabian-mate");
    badIdentify.practiceExercises[0].solutionLines = [["Rh8#"]];
    expect(() => parseCheckmatePatternContent(badIdentify)).toThrow(
      /identify-pattern/i,
    );

    const badMateDistance = clonePattern("smothered-mate");
    const mateInTwo = badMateDistance.practiceExercises.find(
      (exercise) => exercise.type === "mate-in-2",
    )!;
    mateInTwo.solutionLines = [["Qg8+"]];
    expect(() => parseCheckmatePatternContent(badMateDistance)).toThrow(
      /mate-in-2/i,
    );

    const duplicateIds = patterns.map((pattern) => structuredClone(pattern));
    duplicateIds[1].practiceExercises[0].id =
      duplicateIds[0].practiceExercises[0].id;
    expect(() =>
      parseCheckmatePatternsContent({ version: 1, patterns: duplicateIds }),
    ).toThrow(CheckmateContentValidationError);
  });
});
