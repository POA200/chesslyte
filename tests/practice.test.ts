import { describe, expect, it } from "vitest";
import {
  BOT_ACCENT_CLASSES,
  PRACTICE_BOTS,
  botSearchOptions,
  botStrengthPercent,
  chooseBotMove,
  getBotById,
} from "@/modules/practice/bots";
import {
  buildPracticePgn,
  replayPracticeMoves,
} from "@/modules/practice/game";

describe("practice bot roster", () => {
  it("covers a spread of Elo ratings from beginner to maximum strength", () => {
    expect(PRACTICE_BOTS.length).toBeGreaterThanOrEqual(6);
    const ids = PRACTICE_BOTS.map((bot) => bot.id);
    expect(new Set(ids).size).toBe(ids.length);

    const elos = PRACTICE_BOTS.map((bot) => bot.elo);
    expect(elos).toEqual([...elos].sort((a, b) => a - b));
    expect(new Set(elos).size).toBe(elos.length);
    expect(elos[0]).toBeLessThanOrEqual(500);
    expect(elos[elos.length - 1]).toBeGreaterThanOrEqual(2500);

    for (const bot of PRACTICE_BOTS) {
      expect(bot.name.length).toBeGreaterThan(0);
      expect(bot.description.length).toBeGreaterThan(0);
      expect(bot.initials.length).toBe(2);
      expect(BOT_ACCENT_CLASSES[bot.accent]).toBeTruthy();
      expect(bot.engine.skillLevel).toBeGreaterThanOrEqual(0);
      expect(bot.engine.skillLevel).toBeLessThanOrEqual(20);
      expect(bot.engine.depth).toBeGreaterThanOrEqual(1);
      expect(bot.engine.movetimeMs).toBeGreaterThan(0);
      expect(bot.engine.randomMoveChance).toBeGreaterThanOrEqual(0);
      expect(bot.engine.randomMoveChance).toBeLessThanOrEqual(1);
      if (bot.engine.elo !== undefined) {
        expect(bot.engine.elo).toBeGreaterThanOrEqual(1320);
        expect(bot.engine.elo).toBeLessThanOrEqual(3190);
      }
    }
  });

  it("finds bots by id and clamps relative strength percentages", () => {
    expect(getBotById("pawn-pip")?.elo).toBe(400);
    expect(getBotById("engine-titan")?.elo).toBe(2800);
    expect(getBotById("missing")).toBeUndefined();
    expect(botStrengthPercent(400)).toBe(0);
    expect(botStrengthPercent(2800)).toBe(100);
    expect(botStrengthPercent(9999)).toBe(100);
    expect(botStrengthPercent(0)).toBe(0);
  });

  it("builds Elo-limited engine options and compact mobile caps", () => {
    const titan = getBotById("engine-titan")!;
    expect(botSearchOptions(titan)).toMatchObject({
      skillLevel: 20,
      elo: 2800,
      limitStrength: true,
      depth: 10,
      movetimeMs: 750,
      multiPV: 1,
    });

    const compactTitan = botSearchOptions(titan, true);
    expect(compactTitan.depth).toBe(5);
    expect(compactTitan.movetimeMs).toBe(450);
    expect(compactTitan.elo).toBe(2800);

    const pip = getBotById("pawn-pip")!;
    const pipOptions = botSearchOptions(pip);
    expect(pipOptions.elo).toBeUndefined();
    expect(pipOptions.limitStrength).toBeUndefined();
    expect(pipOptions.depth).toBe(1);
  });
});

describe("bot move selection", () => {
  const legal = ["e2e4", "d2d4", "g1f3"];

  it("plays the engine's first legal candidate when not choosing randomly", () => {
    expect(
      chooseBotMove({
        legalMoves: legal,
        engineMoves: ["d2d4", "e2e4"],
        randomMoveChance: 0,
        random: () => 0,
      }),
    ).toBe("d2d4");
    // Engine output for an illegal move is ignored.
    expect(
      chooseBotMove({
        legalMoves: legal,
        engineMoves: ["e7e5", "g1f3"],
        randomMoveChance: 0,
        random: () => 0,
      }),
    ).toBe("g1f3");
  });

  it("picks a random legal move inside the random-move band", () => {
    const randomLegal = ["e2e4", "d2d4", "c2c4"];
    expect(
      chooseBotMove({
        legalMoves: randomLegal,
        engineMoves: ["e2e4"],
        randomMoveChance: 0.6,
        random: () => 0.05,
      }),
    ).toBe("e2e4");
    expect(
      chooseBotMove({
        legalMoves: randomLegal,
        engineMoves: ["e2e4"],
        randomMoveChance: 0.6,
        random: () => 0.35,
      }),
    ).toBe("d2d4");
    expect(
      chooseBotMove({
        legalMoves: randomLegal,
        engineMoves: ["e2e4"],
        randomMoveChance: 0.6,
        random: () => 0.59,
      }),
    ).toBe("c2c4");
    expect(
      chooseBotMove({
        legalMoves: randomLegal,
        engineMoves: ["e2e4"],
        randomMoveChance: 0.6,
        random: () => 0.9,
      }),
    ).toBe("e2e4");
  });

  it("falls back to legal moves and returns null when no legal moves exist", () => {
    expect(
      chooseBotMove({
        legalMoves: legal,
        engineMoves: [],
        randomMoveChance: 0,
      }),
    ).toBe("e2e4");
    expect(
      chooseBotMove({
        legalMoves: legal,
        engineMoves: ["not-a-move"],
        randomMoveChance: 0,
      }),
    ).toBe("e2e4");
    // With no engine candidates the fallback stays legal even when the roll is high.
    expect(
      legal.includes(
        chooseBotMove({
          legalMoves: legal,
          engineMoves: [],
          randomMoveChance: 0.5,
          random: () => 0.9,
        }) ?? "",
      ),
    ).toBe(true);
    expect(
      chooseBotMove({
        legalMoves: [],
        engineMoves: ["e2e4"],
        randomMoveChance: 0,
      }),
    ).toBeNull();
    expect(
      chooseBotMove({
        legalMoves: ["E2E4", "e2e4", "bad"],
        engineMoves: ["e2e4"],
        randomMoveChance: 0,
      }),
    ).toBe("e2e4");
  });
});

describe("practice game replay", () => {
  it("replays SAN moves into position, status, history, and material", () => {
    const snapshot = replayPracticeMoves([
      "e4",
      "d5",
      "exd5",
      "Qxd5",
      "Nc3",
      "Qa5",
    ]);
    expect(snapshot.plyCount).toBe(6);
    expect(snapshot.turn).toBe("white");
    expect(snapshot.status.isGameOver).toBe(false);
    expect(snapshot.lastMove).toEqual({ from: "d5", to: "a5" });
    expect(snapshot.moves[0]).toEqual({
      ply: 1,
      moveNumber: 1,
      color: "white",
      san: "e4",
    });
    expect(snapshot.moves[5]).toEqual({
      ply: 6,
      moveNumber: 3,
      color: "black",
      san: "Qa5",
    });
    expect(snapshot.captured.byWhite).toEqual(["pawn"]);
    expect(snapshot.captured.byBlack).toEqual(["pawn"]);
    expect(snapshot.captured.whiteAdvantage).toBe(0);
    expect(snapshot.checkSquare).toBeNull();
  });

  it("detects checkmate and the checked king square", () => {
    const mate = replayPracticeMoves(["f3", "e5", "g4", "Qh4#"]);
    expect(mate.status.isCheckmate).toBe(true);
    expect(mate.status.winner).toBe("black");
    expect(mate.checkSquare).toBe("e1");
    expect(mate.turn).toBe("white");
    expect(() => replayPracticeMoves(["e5"])).toThrow();
  });

  it("builds a PGN with players, result, and move text", () => {
    const pgn = buildPracticePgn(
      ["f3", "e5", "g4", "Qh4#"],
      {
        white: "You",
        black: "Pawn Pip",
        result: "0-1",
        date: "2027.01.01",
      },
    );
    expect(pgn).toContain('[Event "Chesslyte Bot Practice"]');
    expect(pgn).toContain('[White "You"]');
    expect(pgn).toContain('[Black "Pawn Pip"]');
    expect(pgn).toContain('[Result "0-1"]');
    expect(pgn).toContain("1. f3 e5 2. g4 Qh4# 0-1");
  });
});
