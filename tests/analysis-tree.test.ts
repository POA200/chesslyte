import { describe, expect, it } from "vitest";
import {
  buildPgnFromTree,
  createAnalysisTree,
  getChildBranches,
  getCurrentLineKey,
  getCurrentLineMoves,
  getLineMovesToNode,
  getPreferredChild,
  getVariationAlternatives,
  goNext,
  goPrevious,
  goToEnd,
  goToNode,
  goToPly,
  goToRoot,
  loadFenIntoTree,
  loadPgnIntoTree,
  pathToNode,
  playMoveInTree,
  resetAnalysisTree,
} from "@/modules/analysis/tree";
import { STARTING_FEN, type MoveInput } from "@/modules/chess/game";

const E4 = { from: "e2", to: "e4" } as const;
const E5 = { from: "e7", to: "e5" } as const;
const NF3 = { from: "g1", to: "f3" } as const;
const NC6 = { from: "b8", to: "c6" } as const;
const C5 = { from: "c7", to: "c5" } as const;

function play(
  tree: ReturnType<typeof createAnalysisTree>,
  move: MoveInput,
): { tree: ReturnType<typeof createAnalysisTree>; nodeId: string } {
  const result = playMoveInTree(tree, move);
  if (!result.ok) throw new Error(result.error);
  return { tree: result.tree, nodeId: result.nodeId };
}

describe("analysis tree", () => {
  it("creates a root tree and rejects invalid FEN", () => {
    const tree = createAnalysisTree();
    expect(tree.currentId).toBe("root");
    expect(tree.startFen).toBe(STARTING_FEN);
    expect(tree.nodes.root.fen).toBe(STARTING_FEN);
    expect(getCurrentLineMoves(tree)).toEqual([]);
    expect(getCurrentLineKey(tree)).toBe("");
    expect(() => createAnalysisTree("not a fen")).toThrow(/valid FEN/i);
    expect(() => loadFenIntoTree("bad")).toThrow();
  });

  it("plays linear moves and tracks the current line", () => {
    let tree = createAnalysisTree();
    for (const move of [E4, E5, NF3, NC6]) {
      tree = play(tree, move).tree;
    }
    expect(getCurrentLineMoves(tree).map((move) => move.san)).toEqual([
      "e4",
      "e5",
      "Nf3",
      "Nc6",
    ]);
    expect(getCurrentLineKey(tree)).toBe("e2e4 e7e5 g1f3 b8c6");
    expect(pathToNode(tree).map((node) => node.id)).toEqual([
      "root",
      "n1",
      "n2",
      "n3",
      "n4",
    ]);
    expect(goToRoot(tree).currentId).toBe("root");
    expect(goToEnd(goToRoot(tree)).currentId).toBe("n4");
  });

  it("creates variations when a different move is played from an earlier node", () => {
    let tree = createAnalysisTree();
    tree = play(tree, E4).tree;
    tree = play(tree, E5).tree;
    tree = goPrevious(tree);
    expect(getCurrentLineMoves(tree).map((move) => move.san)).toEqual(["e4"]);

    const branch = play(tree, C5);
    tree = branch.tree;
    expect(getCurrentLineMoves(tree).map((move) => move.san)).toEqual([
      "e4",
      "c5",
    ]);

    const e4Node = Object.values(tree.nodes).find(
      (node) => node.move?.san === "e4",
    );
    expect(e4Node?.children).toHaveLength(2);
    expect(e4Node?.children.map((id) => tree.nodes[id].move?.san)).toEqual([
      "e5",
      "c5",
    ]);
    // Main line is the first created child, not the currently selected one.
    expect(getChildBranches(tree, e4Node!.id).map((b) => b.isMainline)).toEqual([
      true,
      false,
    ]);

    // Stepping back and forward follows the last selected child.
    const atE4 = goPrevious(tree);
    expect(atE4.currentId).toBe(e4Node!.id);
    const next = goNext(atE4);
    expect(next.nodes[next.currentId].move?.san).toBe("c5");

    // Switching to an existing sibling selects it without duplicating nodes.
    const switched = goToNode(tree, e4Node!.children[0]);
    expect(switched.nodes[switched.currentId].move?.san).toBe("e5");

    // Replaying the variation from the branching point reuses its existing child.
    const atBranchPoint = goToNode(tree, e4Node!.id);
    const replayed = play(atBranchPoint, C5);
    expect(replayed.nodeId).toBe(e4Node!.children[1]);
    expect(Object.keys(replayed.tree.nodes)).toHaveLength(
      Object.keys(tree.nodes).length,
    );
  });

  it("reports variation alternatives for previous and next moves", () => {
    let tree = createAnalysisTree();
    tree = play(tree, E4).tree;
    tree = play(tree, E5).tree;
    tree = goPrevious(tree);
    tree = play(tree, C5).tree;

    const alternatives = getVariationAlternatives(tree);
    expect(alternatives.previous.map((branch) => branch.san)).toEqual(["e5"]);
    expect(alternatives.previous[0].isMainline).toBe(true);

    const atE4 = goPrevious(tree);
    const continuing = getVariationAlternatives(atE4);
    expect(continuing.next.map((branch) => branch.san)).toEqual(["e5", "c5"]);
    expect(continuing.previous).toEqual([]);
  });

  it("navigates with goToNode, goToPly, goNext and goToEnd", () => {
    let tree = createAnalysisTree();
    const ids: string[] = [];
    for (const move of [E4, E5, NF3, NC6]) {
      const result = play(tree, move);
      tree = result.tree;
      ids.push(result.nodeId);
    }

    expect(goToNode(tree, ids[1]).currentId).toBe(ids[1]);
    expect(goToPly(tree, 2).currentId).toBe(ids[1]);
    expect(goToPly(goToRoot(tree), 4).currentId).toBe(ids[3]);
    expect(goToPly(tree, 99).currentId).toBe(ids[3]);
    expect(goToPly(tree, 0).currentId).toBe("root");
    expect(getPreferredChild(goToNode(tree, ids[1]), ids[1])?.move?.san).toBe(
      "Nf3",
    );
    expect(goNext(goToNode(tree, ids[3])).currentId).toBe(ids[3]);
    expect(goToNode(tree, "missing").currentId).toBe(tree.currentId);
  });

  it("rejects illegal moves without mutating the tree", () => {
    const tree = createAnalysisTree();
    const result = playMoveInTree(tree, { from: "e2", to: "e5" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBeTruthy();
    expect(Object.keys(tree.nodes)).toHaveLength(1);
    expect(tree.currentId).toBe("root");
  });

  it("supports promotions in the tree", () => {
    const tree = createAnalysisTree("8/P6k/8/8/8/8/8/7K w - - 0 1");
    const result = playMoveInTree(tree, {
      from: "a7",
      to: "a8",
      promotion: "knight",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tree.nodes[result.nodeId].move?.san).toBe("a8=N");
      expect(result.tree.nodes[result.nodeId].fen.startsWith("N7/7k")).toBe(true);
    }
  });

  it("loads FEN into a fresh tree", () => {
    const fen = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
    const tree = loadFenIntoTree(fen);
    expect(tree.startFen).toBe(fen);
    expect(tree.currentId).toBe("root");
    const result = playMoveInTree(tree, { from: "e2", to: "e4" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tree.nodes[result.nodeId].move?.san).toBe("e4");
    }
    expect(resetAnalysisTree().currentId).toBe("root");
  });

  it("loads a PGN and lands on its final position", () => {
    const pgn = `[Event "Test Game"]
[White "Alice"]
[Black "Bob"]
[Result "*"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *`;
    const tree = loadPgnIntoTree(pgn);
    expect(getCurrentLineMoves(tree).map((move) => move.san)).toEqual([
      "e4",
      "e5",
      "Nf3",
      "Nc6",
      "Bb5",
      "a6",
    ]);
    expect(tree.headers.Event).toBe("Test Game");
    expect(tree.headers.White).toBe("Alice");
    expect(tree.startFen).toBe(STARTING_FEN);
    expect(goToPly(tree, 2).nodes[goToPly(tree, 2).currentId].move?.san).toBe(
      "e5",
    );
  });

  it("loads custom-FEN PGNs and exports reversible PGN", () => {
    const fen = "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1";
    const pgn = `[Event "Custom"]
[SetUp "1"]
[FEN "${fen}"]
[Result "*"]

1. e4 Kd7 *`;
    const tree = loadPgnIntoTree(pgn);
    expect(tree.startFen).toBe(fen);
    expect(getCurrentLineMoves(tree).map((move) => move.san)).toEqual([
      "e4",
      "Kd7",
    ]);
    const exported = buildPgnFromTree(tree);
    expect(exported).toContain('[SetUp "1"]');
    expect(exported).toContain(`[FEN "${fen}"]`);
    expect(exported).toContain("1. e4 Kd7");

    const reimported = loadPgnIntoTree(exported);
    expect(reimported.startFen).toBe(fen);
    expect(getCurrentLineMoves(reimported).map((move) => move.san)).toEqual([
      "e4",
      "Kd7",
    ]);
  });

  it("exports PGN for the current line only and sets result tags", () => {
    let tree = createAnalysisTree();
    tree = play(tree, E4).tree;
    tree = play(tree, E5).tree;
    tree = goPrevious(tree);
    tree = play(tree, C5).tree;
    const pgn = buildPgnFromTree(tree);
    expect(pgn).toContain("1. e4 c5 *");
    expect(pgn).not.toContain("e5");
    expect(pgn).toContain('[Event "Chesslyte Analysis"]');
    expect(getLineMovesToNode(tree, tree.currentId).length).toBe(2);
  });

  it("throws useful errors for invalid PGN", () => {
    expect(() => loadPgnIntoTree("")).toThrow(/Paste a PGN/i);
    expect(() => loadPgnIntoTree("1. e4 e5 2. Qxf7")).toThrow(
      /Could not/i,
    );
  });
});
