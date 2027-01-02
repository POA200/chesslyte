import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import {
  MAX_PREMOVES,
  PREMOVE_MODES,
  PREMOVE_MODE_LABELS,
  addPremove,
  applyPremove,
  computePremovePreview,
  ensurePlayerTurnFen,
  isPremoveMode,
  limitPremovesForMode,
  premoveSanForPosition,
  type Premove,
} from "@/modules/chess/premove";
import { getLegalMoves } from "@/modules/chess/game";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function fenAfter(sans: string[], startFen = START_FEN): string {
  const chess = new Chess(startFen);
  for (const san of sans) chess.move(san);
  return chess.fen();
}

describe("premove FEN preparation", () => {
  it("flips the side to move and clears en passant for the opponent's turn", () => {
    const afterE4 = fenAfter(["e4"]);
    expect(ensurePlayerTurnFen(afterE4, "white")).toBe(
      "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1",
    );
    expect(ensurePlayerTurnFen(afterE4, "black")).toBe(afterE4);
  });

  it("leaves a position where the player is already to move untouched", () => {
    // 1. e4 Nf6 2. e5 d5 — white has an en-passant capture available.
    const afterE4Nf6E5D5 = fenAfter(["e4", "Nf6", "e5", "d5"]);
    expect(afterE4Nf6E5D5).toContain(" w KQkq d6 ");
    expect(ensurePlayerTurnFen(afterE4Nf6E5D5, "white")).toBe(afterE4Nf6E5D5);
  });

  it("returns malformed FEN strings unchanged", () => {
    expect(ensurePlayerTurnFen("not-a-fen", "white")).toBe("not-a-fen");
  });
});

describe("premove preview", () => {
  it("returns the flipped position when no premoves are queued", () => {
    const afterE4 = fenAfter(["e4"]);
    const preview = computePremovePreview(afterE4, "white", []);
    expect(preview).toEqual({
      fen: ensurePlayerTurnFen(afterE4, "white"),
      sans: [],
      rejectedIndex: null,
    });
  });

  it("applies a single premove on the virtual board", () => {
    const afterE4 = fenAfter(["e4"]);
    const preview = computePremovePreview(afterE4, "white", [
      { from: "g1", to: "f3" },
    ]);
    expect(preview.sans).toEqual(["Nf3"]);
    expect(preview.rejectedIndex).toBeNull();
    const chess = new Chess(preview.fen);
    expect(chess.turn()).toBe("w");
    expect(chess.get("f3")).toMatchObject({ type: "n", color: "w" });
    expect(chess.get("g1")).toBeUndefined();
  });

  it("chains multiple premoves as if the opponent passed", () => {
    const afterE4 = fenAfter(["e4"]);
    const preview = computePremovePreview(afterE4, "white", [
      { from: "e4", to: "e5" },
      { from: "d2", to: "d4" },
    ]);
    expect(preview.sans).toEqual(["e5", "d4"]);
    expect(preview.rejectedIndex).toBeNull();
    const chess = new Chess(preview.fen);
    expect(chess.turn()).toBe("w");
    expect(chess.get("e5")).toMatchObject({ type: "p", color: "w" });
    expect(chess.get("d4")).toMatchObject({ type: "p", color: "w" });
  });

  it("stops at the first premove that no longer applies", () => {
    const afterE4 = fenAfter(["e4"]);
    const preview = computePremovePreview(afterE4, "white", [
      { from: "g1", to: "f3" },
      { from: "g1", to: "f3" },
    ]);
    expect(preview.sans).toEqual(["Nf3"]);
    expect(preview.rejectedIndex).toBe(1);
    const chess = new Chess(preview.fen);
    expect(chess.turn()).toBe("w");
    expect(chess.get("f3")).toMatchObject({ type: "n", color: "w" });
  });

  it("rejects king-capture candidates when the opponent is in check", () => {
    // 1. e4 f6 2. Qh5+ — black to move and in check.
    const inCheckFen = fenAfter(["e4", "f6", "Qh5"]);
    const preview = computePremovePreview(inCheckFen, "white", [
      { from: "h5", to: "e8" },
    ]);
    expect(preview.sans).toEqual([]);
    expect(preview.rejectedIndex).toBe(0);
    expect(preview.fen).toBe(ensurePlayerTurnFen(inCheckFen, "white"));

    const valid = computePremovePreview(inCheckFen, "white", [
      { from: "g1", to: "f3" },
    ]);
    expect(valid.sans).toEqual(["Nf3+"]);
    expect(valid.rejectedIndex).toBeNull();
  });

  it("filters king captures out of legal-move candidate lists", () => {
    const inCheckFen = fenAfter(["e4", "f6", "Qh5"]);
    const flipped = ensurePlayerTurnFen(inCheckFen, "white");
    // chess.js generates Qxe8 in the flipped position; the board must not.
    const raw = new Chess(flipped).moves({ verbose: true });
    expect(raw.some((move) => move.captured === "k")).toBe(true);
    const candidates = getLegalMoves(flipped);
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.some((move) => move.from === "h5" && move.to === "e8")).toBe(
      false,
    );
  });

  it("requires a promotion piece for promoting premoves", () => {
    // White pawn on a7, Black to move.
    const promoFen = "4k3/P7/8/8/8/8/8/4K3 b - - 0 1";
    const withQueen = computePremovePreview(promoFen, "white", [
      { from: "a7", to: "a8", promotion: "queen" },
    ]);
    expect(withQueen.sans[0]).toContain("a8=Q");
    expect(withQueen.rejectedIndex).toBeNull();

    const withoutPiece = computePremovePreview(promoFen, "white", [
      { from: "a7", to: "a8" },
    ]);
    expect(withoutPiece.sans).toEqual([]);
    expect(withoutPiece.rejectedIndex).toBe(0);
  });
});

describe("premove candidate validation", () => {
  it("returns the SAN of a legal premove candidate", () => {
    const preview = computePremovePreview(fenAfter(["e4"]), "white", []);
    expect(premoveSanForPosition(preview.fen, { from: "g1", to: "f3" })).toBe(
      "Nf3",
    );
    expect(premoveSanForPosition(preview.fen, { from: "e2", to: "e4" })).toBeNull();
    expect(premoveSanForPosition(preview.fen, { from: "g8", to: "f6" })).toBeNull();
    expect(premoveSanForPosition("not-a-fen", { from: "g1", to: "f3" })).toBeNull();
  });

  it("rejects king-capture candidates", () => {
    const inCheckFen = fenAfter(["e4", "f6", "Qh5"]);
    const flipped = ensurePlayerTurnFen(inCheckFen, "white");
    expect(premoveSanForPosition(flipped, { from: "h5", to: "e8" })).toBeNull();
  });
});

describe("applying premoves to the real position", () => {
  it("plays a legal premove on the player's turn", () => {
    const afterE4E5 = fenAfter(["e4", "e5"]);
    const applied = applyPremove(afterE4E5, "white", { from: "g1", to: "f3" });
    expect(applied).toEqual({
      san: "Nf3",
      fen: fenAfter(["e4", "e5", "Nf3"]),
    });
  });

  it("returns null when it is not the player's turn", () => {
    const afterE4 = fenAfter(["e4"]);
    expect(applyPremove(afterE4, "white", { from: "g1", to: "f3" })).toBeNull();
    expect(
      applyPremove(fenAfter(["e4", "e5"]), "black", { from: "g8", to: "f6" }),
    ).toBeNull();
  });

  it("discards premoves that are illegal or no longer resolve check", () => {
    // 1. e4 d5 2. exd5 Qxd5 3. Nc3 Qe5+ — white to move in check.
    const checkedFen = fenAfter(["e4", "d5", "exd5", "Qxd5", "Nc3", "Qe5"]);
    expect(applyPremove(checkedFen, "white", { from: "h2", to: "h3" })).toBeNull();
    expect(
      applyPremove(checkedFen, "white", { from: "g1", to: "e2" })?.san,
    ).toBe("Nge2");
    expect(applyPremove("not-a-fen", "white", { from: "g1", to: "f3" })).toBeNull();
  });

  it("handles promotion premoves and rejects missing promotion choices", () => {
    const promoFen = "4k3/P7/8/8/8/8/8/4K3 w - - 0 1";
    expect(
      applyPremove(promoFen, "white", {
        from: "a7",
        to: "a8",
        promotion: "queen",
      }),
    ).toEqual({
      san: "a8=Q+",
      fen: fenAfter(["a8=Q+"], promoFen),
    });
    expect(applyPremove(promoFen, "white", { from: "a7", to: "a8" })).toBeNull();
  });
});

describe("premove queue policies", () => {
  const knight: Premove = { from: "g1", to: "f3" };
  const bishop: Premove = { from: "f1", to: "c4" };
  const kingPawn: Premove = { from: "e2", to: "e4" };
  const queenPawn: Premove = { from: "d2", to: "d4" };

  it("exposes the supported premove modes", () => {
    expect(PREMOVE_MODES).toEqual(["OFF", "ONE", "MULTI"]);
    expect(PREMOVE_MODE_LABELS).toEqual({
      OFF: "Off",
      ONE: "One move",
      MULTI: "Multimove",
    });
    expect(isPremoveMode("ONE")).toBe(true);
    expect(isPremoveMode("MULTI")).toBe(true);
    expect(isPremoveMode("ALWAYS")).toBe(false);
    expect(isPremoveMode(null)).toBe(false);
    expect(MAX_PREMOVES).toBeGreaterThan(1);
  });

  it("rejects premoves when disabled", () => {
    expect(addPremove([], knight, "OFF")).toEqual({
      premoves: [],
      added: false,
    });
  });

  it("allows exactly one premove in one-move mode", () => {
    const first = addPremove([], knight, "ONE");
    expect(first).toEqual({ premoves: [knight], added: true });
    const second = addPremove(first.premoves, bishop, "ONE");
    expect(second).toEqual({ premoves: [knight], added: false });
  });

  it("appends premoves in multimove mode up to the limit", () => {
    let queue: Premove[] = [];
    for (const premove of [knight, bishop, kingPawn]) {
      const result = addPremove(queue, premove, "MULTI", 3);
      expect(result.added).toBe(true);
      queue = result.premoves;
    }
    expect(queue).toEqual([knight, bishop, kingPawn]);
    const full = addPremove(queue, queenPawn, "MULTI", 3);
    expect(full).toEqual({ premoves: queue, added: false });

    const defaultLimit = addPremove(
      Array.from({ length: MAX_PREMOVES }, () => knight),
      bishop,
      "MULTI",
    );
    expect(defaultLimit.added).toBe(false);
  });

  it("trims queued premoves when the mode changes", () => {
    const queue = [knight, bishop, kingPawn];
    expect(limitPremovesForMode(queue, "OFF")).toEqual([]);
    expect(limitPremovesForMode(queue, "ONE")).toEqual([knight]);
    expect(limitPremovesForMode(queue, "MULTI")).toEqual(queue);
  });
});
