import {
  ChessGame,
  STARTING_FEN,
  getStatusForFen,
  isValidFen,
  type GameMoveRecord,
  type MoveInput,
} from "@/modules/chess/game";

export interface AnalysisNode {
  id: string;
  parentId: string | null;
  fen: string;
  /** The move that led from the parent to this node. Null for the root. */
  move: GameMoveRecord | null;
  children: string[];
  lastSelectedChildId: string | null;
}

export interface AnalysisTree {
  nodes: Record<string, AnalysisNode>;
  rootId: string;
  currentId: string;
  startFen: string;
  headers: Record<string, string>;
  nextId: number;
}

export interface BranchOption {
  nodeId: string;
  san: string;
  uci: string;
  color: "white" | "black";
  isMainline: boolean;
}

export type PlayMoveResult =
  | { ok: true; tree: AnalysisTree; nodeId: string }
  | { ok: false; error: string };

export function createAnalysisTree(
  fen: string = STARTING_FEN,
  headers: Record<string, string> = {},
): AnalysisTree {
  const normalizedFen = fen.trim();
  if (!isValidFen(normalizedFen)) {
    throw new Error("That position is not a valid FEN.");
  }
  return {
    nodes: {
      root: {
        id: "root",
        parentId: null,
        fen: normalizedFen,
        move: null,
        children: [],
        lastSelectedChildId: null,
      },
    },
    rootId: "root",
    currentId: "root",
    startFen: normalizedFen,
    headers: { ...headers },
    nextId: 1,
  };
}

export function resetAnalysisTree(fen: string = STARTING_FEN): AnalysisTree {
  return createAnalysisTree(fen);
}

export function getCurrentNode(tree: AnalysisTree): AnalysisNode {
  return tree.nodes[tree.currentId] ?? tree.nodes[tree.rootId];
}

/** Returns the nodes from the root to `nodeId`, inclusive. */
export function pathToNode(
  tree: AnalysisTree,
  nodeId: string = tree.currentId,
): AnalysisNode[] {
  const path: AnalysisNode[] = [];
  const seen = new Set<string>();
  let cursor: AnalysisNode | undefined = tree.nodes[nodeId];
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    path.push(cursor);
    cursor = cursor.parentId ? tree.nodes[cursor.parentId] : undefined;
  }
  return path.reverse();
}

export function getLineMovesToNode(
  tree: AnalysisTree,
  nodeId: string = tree.currentId,
): GameMoveRecord[] {
  return pathToNode(tree, nodeId)
    .slice(1)
    .map((node) => node.move)
    .filter((move): move is GameMoveRecord => move !== null);
}

export function getCurrentLineMoves(tree: AnalysisTree): GameMoveRecord[] {
  return getLineMovesToNode(tree, tree.currentId);
}

export function getCurrentLineKey(tree: AnalysisTree): string {
  return pathToNode(tree, tree.currentId)
    .slice(1)
    .map((node) => node.move?.uci ?? "")
    .join(" ");
}

export function getCurrentLineSan(tree: AnalysisTree): string[] {
  return getCurrentLineMoves(tree).map((move) => move.san);
}

export function playMoveInTree(
  tree: AnalysisTree,
  input: MoveInput,
): PlayMoveResult {
  const current = tree.nodes[tree.currentId];
  if (!current) {
    return { ok: false, error: "Current position was not found." };
  }

  let game: ChessGame;
  try {
    game = new ChessGame(current.fen);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Invalid position.",
    };
  }

  const attempt = game.tryMove(input);
  if (!attempt.ok || !attempt.move) {
    return { ok: false, error: attempt.error ?? "Illegal move." };
  }
  const move = attempt.move;

  const existingId = current.children.find(
    (childId) => tree.nodes[childId]?.move?.uci === move.uci,
  );
  if (existingId) {
    return {
      ok: true,
      nodeId: existingId,
      tree: selectChild(tree, current.id, existingId),
    };
  }

  const id = `n${tree.nextId}`;
  const newNode: AnalysisNode = {
    id,
    parentId: current.id,
    fen: move.fenAfter,
    move,
    children: [],
    lastSelectedChildId: null,
  };

  const nodes: Record<string, AnalysisNode> = {
    ...tree.nodes,
    [current.id]: {
      ...current,
      children: [...current.children, id],
      lastSelectedChildId: id,
    },
    [id]: newNode,
  };

  return {
    ok: true,
    nodeId: id,
    tree: {
      ...tree,
      nodes,
      currentId: id,
      nextId: tree.nextId + 1,
    },
  };
}

function selectChild(
  tree: AnalysisTree,
  parentId: string,
  childId: string,
): AnalysisTree {
  const parent = tree.nodes[parentId];
  if (!parent) return tree;
  if (parent.lastSelectedChildId === childId && tree.currentId === childId) {
    return tree;
  }
  return {
    ...tree,
    nodes: {
      ...tree.nodes,
      [parentId]: { ...parent, lastSelectedChildId: childId },
    },
    currentId: childId,
  };
}

export function goToNode(tree: AnalysisTree, nodeId: string): AnalysisTree {
  const node = tree.nodes[nodeId];
  if (!node) return tree;
  if (tree.currentId === nodeId) return tree;

  if (!node.parentId) {
    return { ...tree, currentId: nodeId };
  }
  const parent = tree.nodes[node.parentId];
  if (!parent || parent.lastSelectedChildId === nodeId) {
    return { ...tree, currentId: nodeId };
  }
  return {
    ...tree,
    nodes: {
      ...tree.nodes,
      [node.parentId]: { ...parent, lastSelectedChildId: nodeId },
    },
    currentId: nodeId,
  };
}

export function goToRoot(tree: AnalysisTree): AnalysisTree {
  return goToNode(tree, tree.rootId);
}

export function goToPly(tree: AnalysisTree, ply: number): AnalysisTree {
  const target = Math.max(0, Math.floor(ply));
  let current = goToNode(tree, tree.rootId);
  for (let index = 0; index < target; index += 1) {
    const next = getPreferredChild(current, current.currentId);
    if (!next) break;
    current = goToNode(current, next.id);
  }
  return current;
}

export function goPrevious(tree: AnalysisTree): AnalysisTree {
  const current = tree.nodes[tree.currentId];
  if (!current?.parentId) return tree;
  return { ...tree, currentId: current.parentId };
}

export function getPreferredChild(
  tree: AnalysisTree,
  nodeId: string,
): AnalysisNode | null {
  const node = tree.nodes[nodeId];
  if (!node || node.children.length === 0) return null;
  const preferred =
    node.lastSelectedChildId && node.children.includes(node.lastSelectedChildId)
      ? node.lastSelectedChildId
      : node.children[0];
  return tree.nodes[preferred] ?? null;
}

export function goNext(tree: AnalysisTree): AnalysisTree {
  const next = getPreferredChild(tree, tree.currentId);
  if (!next) return tree;
  return selectChild(tree, tree.currentId, next.id);
}

export function goToEnd(tree: AnalysisTree): AnalysisTree {
  let current = tree;
  let guard = 0;
  while (guard < 1000) {
    const next = goNext(current);
    if (next === current) break;
    current = next;
    guard += 1;
  }
  return current;
}

export function getChildBranches(
  tree: AnalysisTree,
  nodeId: string = tree.currentId,
): BranchOption[] {
  const node = tree.nodes[nodeId];
  if (!node) return [];
  return node.children
    .map((childId) => tree.nodes[childId])
    .filter((child): child is AnalysisNode => Boolean(child?.move))
    .map((child, index) => ({
      nodeId: child.id,
      san: child.move!.san,
      uci: child.move!.uci,
      color: child.move!.color,
      isMainline: index === 0,
    }));
}

/**
 * Alternative moves at the current position: siblings of the current node
 * (other continuations from the same parent) plus the children of the current
 * node. Used to browse variations in the analysis tree.
 */
export function getVariationAlternatives(
  tree: AnalysisTree,
  nodeId: string = tree.currentId,
): { previous: BranchOption[]; next: BranchOption[] } {
  const node = tree.nodes[nodeId];
  if (!node) return { previous: [], next: [] };
  const parent = node.parentId ? tree.nodes[node.parentId] : undefined;
  const previous =
    parent && parent.children.length > 1
      ? parent.children
          .filter((childId) => childId !== nodeId)
          .map((childId) => tree.nodes[childId])
          .filter((child): child is AnalysisNode => Boolean(child?.move))
          .map((child) => ({
            nodeId: child.id,
            san: child.move!.san,
            uci: child.move!.uci,
            color: child.move!.color,
            isMainline: parent.children[0] === child.id,
          }))
      : [];
  const next = getChildBranches(tree, nodeId).map((branch) => ({
    ...branch,
    isMainline: branch.nodeId === node.children[0],
  }));
  return { previous, next };
}

export function loadFenIntoTree(
  fen: string,
  headers: Record<string, string> = {},
): AnalysisTree {
  return createAnalysisTree(fen, headers);
}

export function loadPgnIntoTree(pgn: string): AnalysisTree {
  const trimmed = pgn.trim();
  if (!trimmed) {
    throw new Error("Paste a PGN to import.");
  }
  const game = new ChessGame();
  try {
    game.loadPgn(trimmed);
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? `Could not read that PGN: ${error.message}`
        : "Could not read that PGN.",
    );
  }

  const headers = game.getHeaders();
  const moves = game.history();
  const headerFen = headers.FEN?.trim();
  const rootFen =
    moves[0]?.fenBefore ??
    (headerFen && isValidFen(headerFen) ? headerFen : STARTING_FEN);

  let tree = createAnalysisTree(rootFen, headers);
  for (const move of moves) {
    const result = playMoveInTree(tree, {
      from: move.from,
      to: move.to,
      promotion: move.promotion ?? undefined,
    });
    if (!result.ok) {
      throw new Error(
        `Could not replay move ${move.san}: ${result.error ?? "illegal move"}`,
      );
    }
    tree = result.tree;
  }
  return tree;
}

function resultTagForFen(fen: string): string {
  const status = getStatusForFen(fen);
  if (!status.isGameOver) return "*";
  if (status.winner === "white") return "1-0";
  if (status.winner === "black") return "0-1";
  return "1/2-1/2";
}

/**
 * Builds a PGN of the line from the root to `nodeId` (defaults to the
 * currently selected node), including the tree's starting position when it is
 * not the standard initial array.
 */
export function buildPgnFromTree(
  tree: AnalysisTree,
  nodeId: string = tree.currentId,
): string {
  const path = pathToNode(tree, nodeId);
  const finalFen = tree.nodes[nodeId]?.fen ?? tree.startFen;

  const game = new ChessGame(tree.startFen);
  for (const [key, value] of Object.entries(tree.headers)) {
    if (key === "Result" || key === "FEN" || key === "SetUp") continue;
    try {
      game.setHeader(key, value);
    } catch {
      // Ignore malformed header names.
    }
  }
  if (!tree.headers.Event) game.setHeader("Event", "Chesslyte Analysis");
  if (!tree.headers.Site) game.setHeader("Site", "Chesslyte");
  game.setHeader("Result", resultTagForFen(finalFen));
  if (tree.startFen !== STARTING_FEN) {
    game.setHeader("SetUp", "1");
    game.setHeader("FEN", tree.startFen);
  }

  for (const move of path.slice(1)) {
    if (!move.move) continue;
    game.makeMove({
      from: move.move.from,
      to: move.move.to,
      promotion: move.move.promotion ?? undefined,
    });
  }

  return game.exportPgn();
}
