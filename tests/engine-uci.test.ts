import { describe, expect, it } from "vitest";
import {
  formatWhiteScore,
  MATE_SCORE_CP,
  sideToMoveFromFen,
  toWhiteCentipawns,
  toWhitePerspective,
} from "@/modules/engine/evaluation";
import {
  parseBestMoveLine,
  parseIdLine,
  parseInfoLine,
  parseOptionLine,
  parseUciLine,
  splitUciChunk,
} from "@/modules/engine/uci";

describe("UCI info parsing", () => {
  it("parses depth, multipv, score, nodes, and principal variation", () => {
    const info = parseInfoLine(
      "info depth 12 seldepth 18 multipv 2 score cp -45 nodes 70353 nps 312680 hashfull 25 tbhits 0 time 225 pv d2d4 g8f6 c2c4",
    );
    expect(info).toMatchObject({
      depth: 12,
      seldepth: 18,
      multipv: 2,
      nodes: 70353,
      nps: 312680,
      hashfull: 25,
      timeMs: 225,
      score: { type: "cp", value: -45 },
      pv: ["d2d4", "g8f6", "c2c4"],
    });
  });

  it("parses mate scores and bounds", () => {
    const mate = parseInfoLine(
      "info depth 5 seldepth 9 multipv 1 score mate -3 nodes 120 nps 1200 time 100 pv e2e4",
    );
    expect(mate?.score).toEqual({ type: "mate", value: -3 });
    expect(mate?.multipv).toBe(1);

    const bound = parseInfoLine(
      "info depth 7 score cp 120 lowerbound nodes 1000 pv e2e4 e7e5",
    );
    expect(bound?.score).toEqual({
      type: "cp",
      value: 120,
      bound: "lowerbound",
    });
  });

  it("parses wdl and info strings", () => {
    const wdl = parseInfoLine(
      "info depth 10 score cp 30 wdl 400 500 100 nodes 10 nps 20 time 5 pv e2e4",
    );
    expect(wdl?.wdl).toEqual({ win: 400, draw: 500, loss: 100 });

    const stringLine = parseInfoLine("info string NNUE evaluation using net");
    expect(stringLine?.stringMessage).toBe("NNUE evaluation using net");
    expect(stringLine?.depth).toBeUndefined();
  });

  it("returns null for non-info or malformed lines", () => {
    expect(parseInfoLine("bestmove e2e4")).toBeNull();
    expect(parseInfoLine("info")).toEqual({});
    expect(parseInfoLine("")).toBeNull();
  });
});

describe("UCI protocol parsing", () => {
  it("parses bestmove lines including ponder and none", () => {
    expect(parseBestMoveLine("bestmove e2e4 ponder e7e6")).toEqual({
      bestMove: "e2e4",
      ponder: "e7e6",
    });
    expect(parseBestMoveLine("bestmove (none)")).toEqual({
      bestMove: null,
      ponder: null,
    });
    expect(parseBestMoveLine("bestmove 0000")).toEqual({
      bestMove: null,
      ponder: null,
    });
    expect(parseBestMoveLine("info depth 1")).toBeNull();
  });

  it("parses id and option lines", () => {
    expect(parseIdLine("id name Stockfish 19 Lite WASM")).toEqual({
      name: "Stockfish 19 Lite WASM",
    });
    expect(parseIdLine("id author the Stockfish developers")).toEqual({
      author: "the Stockfish developers",
    });

    expect(
      parseOptionLine("option name MultiPV type spin default 1 min 1 max 256"),
    ).toEqual({
      name: "MultiPV",
      type: "spin",
      defaultValue: "1",
      min: 1,
      max: 256,
    });
    expect(
      parseOptionLine(
        "option name EvalFile type string default nn-61e7af4bb97d.nnue",
      ),
    ).toEqual({
      name: "EvalFile",
      type: "string",
      defaultValue: "nn-61e7af4bb97d.nnue",
    });
    expect(parseOptionLine("option name Clear Hash type button")).toEqual({
      name: "Clear Hash",
      type: "button",
    });
  });

  it("dispatches line types", () => {
    expect(parseUciLine("uciok")).toEqual({ kind: "uciok" });
    expect(parseUciLine("readyok")).toEqual({ kind: "readyok" });
    expect(parseUciLine("bestmove e2e4")).toMatchObject({ kind: "bestmove" });
    expect(parseUciLine("info depth 1 pv e2e4")).toMatchObject({
      kind: "info",
    });
    expect(parseUciLine("id name Stockfish")).toMatchObject({
      kind: "id",
      name: "Stockfish",
    });
    expect(parseUciLine("Stockfish 19")).toMatchObject({ kind: "text" });
    expect(parseUciLine("unknown thing")).toEqual({
      kind: "other",
      line: "unknown thing",
    });
  });

  it("splits multiline worker chunks", () => {
    expect(splitUciChunk("info depth 1 pv e2e4\r\nbestmove e2e4\n\n")).toEqual([
      "info depth 1 pv e2e4",
      "bestmove e2e4",
    ]);
  });
});

describe("engine evaluation helpers", () => {
  it("normalizes scores to White's perspective", () => {
    expect(toWhitePerspective({ type: "cp", value: 50 }, "white")).toEqual({
      type: "cp",
      value: 50,
    });
    expect(toWhitePerspective({ type: "cp", value: 50 }, "black")).toEqual({
      type: "cp",
      value: -50,
    });
    expect(toWhitePerspective({ type: "mate", value: 3 }, "black")).toEqual({
      type: "mate",
      value: -3,
    });
    expect(sideToMoveFromFen("4k3/8/8/8/8/8/8/4K3 b - - 0 1")).toBe("black");
  });

  it("maps mate scores to centipawns and formats White scores", () => {
    expect(toWhiteCentipawns({ type: "cp", value: 120 }, "white")).toBe(120);
    expect(toWhiteCentipawns({ type: "mate", value: -2 }, "white")).toBe(
      -MATE_SCORE_CP,
    );
    expect(toWhiteCentipawns({ type: "mate", value: 2 }, "black")).toBe(
      -MATE_SCORE_CP,
    );
    expect(formatWhiteScore({ type: "cp", value: 35 })).toBe("+0.35");
    expect(formatWhiteScore({ type: "cp", value: -120 })).toBe("-1.20");
    expect(formatWhiteScore({ type: "cp", value: 0 })).toBe("0.00");
    expect(formatWhiteScore({ type: "mate", value: 4 })).toBe("M4");
    expect(formatWhiteScore({ type: "mate", value: -2 })).toBe("-M2");
  });
});
