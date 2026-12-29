import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { loadContentFromDisk } from "@/server/content/load-content";
import { STARTING_FEN } from "@/modules/chess/game";
import {
  findCuratedOpeningForLine,
  normalizeFamilyName,
  parsePgnMoves,
  parseUserMoveInput,
  splitSanLine,
  validateMoveAnnotations,
} from "@/modules/openings/content-parse";
import {
  applyPracticeResult,
  INITIAL_PRACTICE_PROGRESS,
  isDueForReview,
  masteryLabel,
} from "@/modules/openings/practice";
import {
  advanceAutoFrames,
  buildPracticeFrames,
  moveInputsEqual,
} from "@/modules/openings/session";
import {
  buildTrapDefensePlan,
  buildTrapFramesForContent,
  buildTrapPracticePlan,
  oppositeTrapSide,
} from "@/modules/openings/traps";
import {
  currentPathUcis,
  lineUcis,
  selectLineInTree,
} from "@/modules/openings/tree";
import { createAnalysisTree, goToRoot } from "@/modules/analysis/tree";

const REQUIRED_SLUGS = [
  "italian-game",
  "ruy-lopez",
  "scotch-game",
  "vienna-game",
  "kings-gambit",
  "queens-gambit",
  "london-system",
  "english-opening",
  "reti-opening",
  "catalan-opening",
  "sicilian-defense",
  "french-defense",
  "caro-kann-defense",
  "scandinavian-defense",
  "pirc-defense",
  "kings-indian-defense",
  "nimzo-indian-defense",
  "grunfeld-defense",
  "slav-defense",
  "semi-slav-defense",
  "dutch-defense",
  "modern-defense",
  "alekhines-defense",
];

const REQUIRED_TRAP_SLUGS = [
  "fried-liver-attack",
  "legals-mate",
  "blackburne-shilling-gambit",
  "englund-gambit-trap",
  "stafford-gambit-bg5-trap",
  "fishing-pole-trap",
  "noahs-ark-trap",
  "elephant-trap",
  "halosar-trap",
  "siberian-trap",
  "lasker-trap",
  "magnus-smith-trap",
];

const content = loadContentFromDisk();

describe("curated opening content", () => {
  it("includes every required opening with complete metadata", () => {
    const slugs = content.curatedOpenings.map((opening) => opening.slug);
    for (const slug of REQUIRED_SLUGS) {
      expect(slugs).toContain(slug);
    }
    for (const opening of content.curatedOpenings) {
      expect(opening.description.length).toBeGreaterThan(40);
      expect(opening.history?.length ?? 0).toBeGreaterThan(20);
      expect(opening.strategicPlans.length).toBeGreaterThan(0);
      expect(opening.pawnStructures.length).toBeGreaterThan(0);
      expect(opening.tacticalMotifs.length).toBeGreaterThan(0);
      expect(opening.strengths.length).toBeGreaterThan(0);
      expect(opening.weaknesses.length).toBeGreaterThan(0);
      expect(opening.commonMistakes.length).toBeGreaterThan(0);
      expect(opening.recommendedSkill.length).toBeGreaterThan(3);
      expect(opening.variations.some((variation) => variation.isMainLine)).toBe(true);
      expect(opening.variations.length).toBeGreaterThanOrEqual(3);
      expect(opening.references.length).toBeGreaterThan(0);
    }
  });

  it("has legal move sequences and aligned move-by-move explanations", () => {
    for (const opening of content.curatedOpenings) {
      for (const variation of opening.variations) {
        const moves = splitSanLine(variation.moves);
        const chess = new Chess();
        for (const san of moves) {
          expect(() => chess.move(san)).not.toThrow();
        }
        const issues = validateMoveAnnotations(
          `${opening.slug}/${variation.name}`,
          moves,
          variation.annotations,
          { requireAllPlies: Boolean(variation.isMainLine) },
        );
        expect(issues).toEqual([]);
        expect(variation.annotations.every((note) => note.text.length > 10)).toBe(true);
      }
    }
  });

  it("supports branching variations within an opening", () => {
    const italian = content.curatedOpenings.find(
      (opening) => opening.slug === "italian-game",
    );
    expect(italian).toBeDefined();
    expect(italian!.variations.length).toBeGreaterThanOrEqual(3);
    const opening = content.curatedOpenings.find((item) => item.slug === "queens-gambit");
    expect(opening).toBeDefined();
    // Curated openings should contain multiple lines; at least one family has
    // lines that share an opening prefix so branching is possible.
    const sharedPrefix = italian!.variations.some((variation, index) =>
      italian!.variations.some((other, otherIndex) => {
        if (index === otherIndex) return false;
        const a = splitSanLine(variation.moves);
        const b = splitSanLine(other.moves);
        return a.slice(0, 4).join(" ") === b.slice(0, 4).join(" ");
      }),
    );
    expect(sharedPrefix).toBe(true);
  });
});

describe("Lichess reference data import", () => {
  it("parses the maintained dataset with attribution metadata", () => {
    expect(content.referenceLines.length).toBeGreaterThan(3000);
    for (const line of content.referenceLines) {
      expect(line.eco).toMatch(/^[A-E]\d{2}$/);
      expect(line.name.length).toBeGreaterThan(2);
      expect(line.moves.length).toBeGreaterThan(0);
      expect(line.sourceName).toContain("Lichess");
      expect(line.sourceLicense).toContain("CC0");
      expect(line.finalFen.split(" ").length).toBeGreaterThanOrEqual(4);
      expect(line.moveExplanations.length).toBe(line.moves.length);
    }
    const names = new Set(content.referenceLines.map((line) => line.name));
    expect([...names].some((name) => name.includes("Sicilian Defense"))).toBe(true);
    expect([...names].some((name) => name.includes("Ruy Lopez"))).toBe(true);
    expect([...names].some((name) => name.includes("King's Indian Defense"))).toBe(true);
  });

  it("maps Lichess lines to curated families and creates reference families for others", () => {
    const matched = content.referenceLines.filter((line) =>
      findCuratedOpeningForLine(line.name, content.curatedOpenings),
    );
    expect(matched.length).toBeGreaterThan(2000);
    expect(
      findCuratedOpeningForLine("Sicilian Defense: Najdorf Variation", content.curatedOpenings),
    ).toBe("sicilian-defense");
    expect(
      findCuratedOpeningForLine("Italian Game: Evans Gambit", content.curatedOpenings),
    ).toBe("italian-game");
    const unmatchedFamilies = new Set(
      content.referenceLines
        .filter(
          (line) => !findCuratedOpeningForLine(line.name, content.curatedOpenings),
        )
        .map((line) => normalizeFamilyName(line.family)),
    );
    expect(unmatchedFamilies.size).toBeGreaterThan(20);
    expect(unmatchedFamilies.has("Benoni Defense")).toBe(true);
    expect(unmatchedFamilies.has("Queen's Indian Defense")).toBe(true);
  });

  it("parses PGN movetext and user SAN/PGN input reliably", () => {
    const parsed = parsePgnMoves("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O");
    expect(parsed.san).toEqual(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O"]);
    const user = parseUserMoveInput(
      "[Event \"Test\"]\n[White \"A\"]\n\n1. d4 d5 2. c4 e6 3. Nc3 Nf6",
    );
    expect(user).toEqual(["d4", "d5", "c4", "e6", "Nc3", "Nf6"]);
    expect(() => parseUserMoveInput("1. e4 e5 2. Qh5 Nc6 3. Qxf7")).not.toThrow();
    expect(() => parseUserMoveInput("1. e4 e5 2. Ke3")).toThrow();
    expect(() => parseUserMoveInput("")).toThrow();
  });
});

describe("trap content", () => {
  it("includes all required traps with verified legal lines and defenses", () => {
    const slugs = content.traps.map((trap) => trap.slug);
    for (const slug of REQUIRED_TRAP_SLUGS) {
      expect(slugs).toContain(slug);
    }
    for (const trap of content.traps) {
      expect(trap.moves.length).toBeGreaterThanOrEqual(10);
      expect(trap.criticalMistakePly).toBeGreaterThan(0);
      expect(trap.criticalMistakePly).toBeLessThan(trap.moves.length);
      expect(trap.criticalMistakeText.length).toBeGreaterThan(20);
      expect(trap.punishmentText.length).toBeGreaterThan(20);
      expect(trap.explanation.length).toBeGreaterThan(40);
      expect(trap.defensiveContinuation.length).toBeGreaterThan(20);
      expect(trap.sourceUrl).toContain("wikipedia.org");
      const frames = buildTrapFramesForContent(trap, STARTING_FEN);
      expect(frames).toHaveLength(trap.moves.length);
      const critical = frames[trap.criticalMistakePly - 1];
      expect(critical.isCriticalMistake).toBe(true);
      expect(critical.side).toBe(oppositeTrapSide(trap.side));
      const defenseFrames = buildTrapFramesForContent(trap, STARTING_FEN);
      expect(defenseFrames[trap.criticalMistakePly - 1].san).toBe(
        trap.moves[trap.criticalMistakePly - 1],
      );
      // Verify defense line legal from the same prefix.
      const chess = new Chess();
      for (let ply = 0; ply < trap.criticalMistakePly - 1; ply += 1) {
        chess.move(trap.moves[ply]);
      }
      chess.move(trap.defenseMoves[trap.criticalMistakePly - 1]);
      for (let ply = trap.criticalMistakePly; ply < trap.defenseMoves.length; ply += 1) {
        chess.move(trap.defenseMoves[ply]);
      }
    }
  });

  it("marks known mating traps as checkmate at the end of the line", () => {
    const mateTraps = [
      "legals-mate",
      "blackburne-shilling-gambit",
      "englund-gambit-trap",
      "stafford-gambit-bg5-trap",
      "fishing-pole-trap",
      "halosar-trap",
      "siberian-trap",
    ];
    for (const slug of mateTraps) {
      const trap = content.traps.find((item) => item.slug === slug);
      expect(trap, slug).toBeDefined();
      const chess = new Chess();
      trap!.moves.forEach((san) => chess.move(san));
      expect(chess.isCheckmate(), `${slug} should end in checkmate`).toBe(true);
    }
  });

  it("builds interactive practice and defense sequences", () => {
    for (const trap of content.traps) {
      const plan = buildTrapPracticePlan(trap);
      expect(plan.targetKey).toBe(`trap:${trap.slug}`);
      expect(plan.userPlies.length).toBeGreaterThan(0);
      expect(plan.initialFen).toBe(
        buildTrapFramesForContent(trap, STARTING_FEN)[trap.criticalMistakePly - 1].fenAfter,
      );
      const defense = buildTrapDefensePlan(trap);
      expect(defense.victimSide).toBe(oppositeTrapSide(trap.side));
      expect(defense.safeDefenseSan).not.toBe(defense.criticalMistakeSan);
      expect(defense.defenseFrames.length).toBeGreaterThanOrEqual(trap.criticalMistakePly);
      // Safe defense move is legal in the critical position.
      const chess = new Chess();
      for (let ply = 0; ply < trap.criticalMistakePly - 1; ply += 1) {
        chess.move(trap.moves[ply]);
      }
      expect(() => chess.move(defense.safeDefenseInput as never)).not.toThrow();
    }
  });
});

describe("spaced repetition and practice sessions", () => {
  it("applies the documented mastery and interval schedule", () => {
    const now = new Date("2026-12-29T12:00:00Z");
    const first = applyPracticeResult(INITIAL_PRACTICE_PROGRESS, true, now);
    expect(first.mastery).toBe(1);
    expect(first.streak).toBe(1);
    expect(first.intervalDays).toBe(1);
    expect(first.easeFactor).toBeCloseTo(2.6);
    expect(first.nextReviewAt?.toISOString().slice(0, 10)).toBe("2026-12-30");
    expect(isDueForReview(first, now)).toBe(false);
    expect(isDueForReview(first, new Date("2026-12-31T12:00:00Z"))).toBe(true);

    const second = applyPracticeResult(first, true, now);
    expect(second.mastery).toBe(2);
    expect(second.intervalDays).toBe(3);
    expect(masteryLabel(second.mastery)).toBe("Familiar");

    const third = applyPracticeResult(second, true, now);
    expect(third.mastery).toBe(3);
    expect(third.intervalDays).toBe(Math.round(3 * 2.8));

    const fourth = applyPracticeResult(third, true, now);
    expect(fourth.mastery).toBe(4);
    expect(fourth.intervalDays).toBeGreaterThan(third.intervalDays);

    const mistake = applyPracticeResult(fourth, false, now);
    expect(mistake.mastery).toBe(3);
    expect(mistake.streak).toBe(0);
    expect(mistake.intervalDays).toBe(1);
    expect(mistake.attempts).toBe(5);
    expect(mistake.correct).toBe(4);
    expect(mistake.nextReviewAt?.toISOString().slice(0, 10)).toBe("2026-12-30");
    const recovery = applyPracticeResult(mistake, true, now);
    expect(recovery.streak).toBe(1);
    expect(recovery.intervalDays).toBe(1);
    expect(isDueForReview(null, now)).toBe(true);
  });

  it("builds user-turn frames for either side and skips opponent moves", () => {
    const moves = "e4 e5 Nf3 Nc6 Bc4 Nf6";
    const asWhite = buildPracticeFrames(moves, STARTING_FEN, "WHITE");
    expect(asWhite.map((frame) => frame.san)).toEqual(["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6"]);
    expect(asWhite.map((frame) => frame.isUserMove)).toEqual([true, false, true, false, true, false]);
    expect(advanceAutoFrames(asWhite, 0, "WHITE")).toBe(0);
    const asBlack = buildPracticeFrames(moves, STARTING_FEN, "BLACK");
    expect(asBlack.map((frame) => frame.isUserMove)).toEqual([false, true, false, true, false, true]);
    expect(advanceAutoFrames(asBlack, 0, "BLACK")).toBe(1);
    expect(moveInputsEqual(asWhite[0].input, asBlack[1].input)).toBe(false);
    expect(
      moveInputsEqual(
        { from: "e2", to: "e4" },
        { from: "e2", to: "e4" },
      ),
    ).toBe(true);
  });
});

describe("opening variation tree", () => {
  it("matches the final FEN of curated PGN lines in the tree", () => {
    const italian = content.curatedOpenings.find(
      (opening) => opening.slug === "italian-game",
    );
    expect(italian).toBeDefined();
    let tree = createAnalysisTree(STARTING_FEN);
    for (const variation of italian!.variations) {
      const moves = splitSanLine(variation.moves);
      const selected = selectLineInTree(tree, moves, STARTING_FEN);
      tree = selected.tree;
      const chess = new Chess();
      moves.forEach((san) => chess.move(san));
      expect(tree.nodes[selected.nodeId]?.fen).toBe(chess.fen());
      const pathNodes = selected.pathNodeIds.map((id) => tree.nodes[id]);
      expect(pathNodes.slice(1).map((node) => node.move?.san)).toEqual(moves);
    }
  });

  it("merges shared prefixes and follows the selected branch", () => {
    const startFen = STARTING_FEN;
    const tree0 = createAnalysisTree(startFen);
    const main = selectLineInTree(tree0, ["e4", "e5", "Nf3", "Nc6", "Bb5"], startFen);
    const branch = selectLineInTree(main.tree, ["e4", "e5", "Bc4"], startFen);
    expect(branch.pathNodeIds.length).toBe(4);
    // Shared prefix nodes are reused, only the divergent move adds a node.
    const nodeIds = new Set(branch.pathNodeIds);
    expect(nodeIds.size).toBe(4);
    expect(main.pathNodeIds.slice(0, 3).every((id) => nodeIds.has(id))).toBe(true);
    const root = goToRoot(branch.tree);
    expect(currentPathUcis(root)).toEqual([]);
    const afterOne = {
      ...root,
      currentId: root.nodes[root.rootId].children[0],
    };
    expect(afterOne.nodes[afterOne.currentId]?.move?.san).toBe("e4");
    const branchLine = lineUcis("e4 e5 Bc4", startFen);
    expect(branchLine).toHaveLength(3);
    expect(branchLine[2]).not.toBe(lineUcis("e4 e5 Nf3", startFen)[2]);
  });
});
