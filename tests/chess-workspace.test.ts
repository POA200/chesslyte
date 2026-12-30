import { describe, expect, it } from "vitest";
import {
  arrowGeometry,
  emptyAnnotations,
  isEmptyAnnotations,
  mergeAnnotations,
  squareCenterPercent,
  squareToGrid,
} from "@/modules/chess/annotations";
import {
  boardSideFromColor,
  createBoardOrientationState,
  flipBoardOrientation,
  orientationMode,
  resolveBoardOrientation,
  returnToAutomaticOrientation,
  setAutomaticBoardSide,
} from "@/modules/chess/orientation";
import {
  evaluationBarWhitePercentage,
  formatCompactEvaluation,
  formatWhiteScore,
  toWhitePerspective,
} from "@/modules/engine/evaluation";

describe("board orientation helpers", () => {
  it("resolves automatic orientation and preserves manual flips", () => {
    let state = createBoardOrientationState("white");
    expect(resolveBoardOrientation(state)).toBe("white");
    expect(orientationMode(state)).toBe("auto");

    state = setAutomaticBoardSide(state, "black");
    expect(resolveBoardOrientation(state)).toBe("black");

    state = flipBoardOrientation(state);
    expect(resolveBoardOrientation(state)).toBe("white");
    expect(orientationMode(state)).toBe("manual");

    // Automatic side changes must not override a manual choice.
    state = setAutomaticBoardSide(state, "black");
    expect(resolveBoardOrientation(state)).toBe("white");

    state = returnToAutomaticOrientation(state);
    expect(resolveBoardOrientation(state)).toBe("black");
    expect(orientationMode(state)).toBe("auto");
  });

  it("normalises colour and FEN side formats", () => {
    expect(boardSideFromColor("w")).toBe("white");
    expect(boardSideFromColor("b")).toBe("black");
    expect(boardSideFromColor("WHITE")).toBe("white");
    expect(boardSideFromColor("BLACK")).toBe("black");
    expect(boardSideFromColor(null)).toBe("white");
    expect(boardSideFromColor(undefined, "black")).toBe("black");
  });
});

describe("board annotations", () => {
  it("maps squares consistently for both board orientations", () => {
    expect(squareToGrid("a8", "white")).toEqual({ col: 0, row: 0 });
    expect(squareToGrid("h1", "white")).toEqual({ col: 7, row: 7 });
    expect(squareToGrid("a8", "black")).toEqual({ col: 7, row: 7 });
    expect(squareToGrid("h1", "black")).toEqual({ col: 0, row: 0 });
    expect(squareCenterPercent("a8", "white")).toEqual({ x: 6.25, y: 6.25 });
    expect(squareCenterPercent("a8", "black")).toEqual({ x: 93.75, y: 93.75 });
  });

  it("flips arrow geometry with orientation", () => {
    const white = arrowGeometry("e2", "e4", "white");
    const black = arrowGeometry("e2", "e4", "black");
    // e2 -> e4 is toward the top in White view, toward the bottom in Black view.
    expect(white.y2).toBeLessThan(white.y1);
    expect(black.y2).toBeGreaterThan(black.y1);
    expect(white.headPoints).not.toBe(black.headPoints);
  });

  it("merges annotation sets and detects empty overlays", () => {
    expect(isEmptyAnnotations(null)).toBe(true);
    expect(isEmptyAnnotations(emptyAnnotations())).toBe(true);
    const merged = mergeAnnotations(
      { arrows: [{ from: "e2", to: "e4" }] },
      {
        highlights: [{ square: "e4", color: "#22c55e" }],
        badges: [{ square: "e4", label: "Best", tone: "best" }],
        checkSquare: "e8",
      },
      null,
    );
    expect(merged.arrows).toHaveLength(1);
    expect(merged.highlights).toHaveLength(1);
    expect(merged.badges).toHaveLength(1);
    expect(merged.checkSquare).toBe("e8");
    expect(isEmptyAnnotations(merged)).toBe(false);
  });
});

describe("evaluation formatting", () => {
  it("formats compact White-perspective scores and mate values", () => {
    expect(formatCompactEvaluation({ type: "cp", value: 125 })).toBe("+1.25");
    expect(formatCompactEvaluation({ type: "cp", value: -80 })).toBe("-0.80");
    expect(formatCompactEvaluation({ type: "cp", value: 0 })).toBe("0.00");
    expect(formatCompactEvaluation({ type: "mate", value: 3 })).toBe("+M3");
    expect(formatCompactEvaluation({ type: "mate", value: -2 })).toBe("-M2");
    expect(formatWhiteScore({ type: "mate", value: 0 })).toBe("M0");
    expect(toWhitePerspective({ type: "cp", value: 100 }, "black")).toEqual({
      type: "cp",
      value: -100,
    });
  });

  it("places the evaluation bar from White's side of the score", () => {
    expect(evaluationBarWhitePercentage(null)).toBe(50);
    expect(evaluationBarWhitePercentage({ type: "mate", value: 2 })).toBe(100);
    expect(evaluationBarWhitePercentage({ type: "mate", value: -2 })).toBe(0);
    expect(
      evaluationBarWhitePercentage({ type: "cp", value: 300 }),
    ).toBeGreaterThan(50);
    expect(
      evaluationBarWhitePercentage({ type: "cp", value: -300 }),
    ).toBeLessThan(50);
  });
});
