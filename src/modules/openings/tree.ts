import { Chess } from "chess.js";
import { ChessGame, type GameMoveRecord, type MoveInput } from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import {
  createAnalysisTree,
  goToNode,
  type AnalysisNode,
  type AnalysisTree,
} from "@/modules/analysis/tree";
import { splitSanLine } from "./content-parse";

export interface OpeningLineRecord {
  id: string;
  name: string;
  ecoCode: string | null;
  moves: string;
  description?: string | null;
  isMainLine: boolean;
  isCurated: boolean;
  annotations?: readonly { ply: number; san: string; text: string }[];
}

function sanLineToInputs(
  startFen: string,
  moves: readonly string[],
): { inputs: MoveInput[]; fens: string[]; ucis: string[] } {
  const chess = new Chess(startFen);
  const inputs: MoveInput[] = [];
  const fens: string[] = [startFen];
  const ucis: string[] = [];
  for (const san of moves) {
    const move = chess.move(san);
    inputs.push({
      from: move.from as Square,
      to: move.to as Square,
      ...(move.promotion ? { promotion: promotionName(move.promotion) } : {}),
    });
    ucis.push(`${move.from}${move.to}${move.promotion ?? ""}`);
    fens.push(chess.fen());
  }
  return { inputs, fens, ucis };
}

function promotionName(promotion: string): "queen" | "rook" | "bishop" | "knight" {
  switch (promotion.toLowerCase()) {
    case "q": return "queen";
    case "r": return "rook";
    case "b": return "bishop";
    default: return "knight";
  }
}

function nextNodeId(tree: AnalysisTree): string {
  let max = 0;
  for (const id of Object.keys(tree.nodes)) {
    const match = /^n(\d+)$/.exec(id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `n${Math.max(max + 1, tree.nextId)}`;
}

/**
 * Adds a SAN line to an analysis tree from the root, reusing existing nodes
 * for shared prefixes. Returns the end node id and the sequence of node ids
 * along the path so callers can mark the preferred branch.
 */
export function addLineToTree(
  tree: AnalysisTree,
  moves: readonly string[],
  startFen: string = tree.startFen,
): { tree: AnalysisTree; nodeId: string; pathNodeIds: string[] } {
  const { inputs } = sanLineToInputs(startFen, moves);
  let workingTree = tree;
  if (workingTree.startFen !== startFen) {
    workingTree = createAnalysisTree(startFen, tree.headers);
  }
  let currentNodeId = workingTree.rootId;
  const pathNodeIds: string[] = [currentNodeId];

  for (const input of inputs) {
    const current = workingTree.nodes[currentNodeId];
    if (!current) break;
    const probe = new ChessGame(current.fen);
    const attempt = probe.tryMove(input);
    if (!attempt.ok || !attempt.move) {
      throw new Error(attempt.error ?? "Illegal move in line.");
    }
    const uci = attempt.move.uci;
    const existingChildId = current.children.find(
      (childId) => workingTree.nodes[childId]?.move?.uci === uci,
    );
    if (existingChildId) {
      currentNodeId = existingChildId;
      pathNodeIds.push(currentNodeId);
      continue;
    }
    const newId = nextNodeId(workingTree);
    const record: GameMoveRecord = {
      ...attempt.move,
      ply: pathNodeIds.length,
    };
    const newNode: AnalysisNode = {
      id: newId,
      parentId: current.id,
      fen: record.fenAfter,
      move: record,
      children: [],
      lastSelectedChildId: null,
    };
    const nodes: Record<string, AnalysisNode> = {
      ...workingTree.nodes,
      [current.id]: {
        ...current,
        children: [...current.children, newId],
        lastSelectedChildId: newId,
      },
      [newId]: newNode,
    };
    workingTree = {
      ...workingTree,
      nodes,
      nextId: Math.max(workingTree.nextId + 1, Number(newId.slice(1)) + 1),
    };
    currentNodeId = newId;
    pathNodeIds.push(currentNodeId);
  }
  return { tree: workingTree, nodeId: currentNodeId, pathNodeIds };
}

/**
 * Selects a line and makes it the preferred continuation at each shared
 * ancestor so stepping forward follows the chosen variation.
 */
export function selectLineInTree(
  tree: AnalysisTree,
  moves: readonly string[],
  startFen: string = tree.startFen,
): { tree: AnalysisTree; nodeId: string; pathNodeIds: string[] } {
  const added = addLineToTree(tree, moves, startFen);
  let nextTree = added.tree;
  for (let index = 1; index < added.pathNodeIds.length; index += 1) {
    const childId = added.pathNodeIds[index];
    const child = nextTree.nodes[childId];
    if (!child?.parentId) continue;
    const parent = nextTree.nodes[child.parentId];
    if (!parent || parent.lastSelectedChildId === childId) continue;
    nextTree = {
      ...nextTree,
      nodes: {
        ...nextTree.nodes,
        [parent.id]: { ...parent, lastSelectedChildId: childId },
      },
    };
  }
  return {
    tree: goToNode(nextTree, added.nodeId),
    nodeId: added.nodeId,
    pathNodeIds: added.pathNodeIds,
  };
}

export function lineMovesArray(moves: string): string[] {
  return splitSanLine(moves);
}

export function moveInputsForLine(
  moves: string,
  startFen: string,
): MoveInput[] {
  return sanLineToInputs(startFen, splitSanLine(moves)).inputs;
}

export function lineUcis(
  moves: string,
  startFen: string,
): string[] {
  return sanLineToInputs(startFen, splitSanLine(moves)).ucis;
}

export function currentPathUcis(tree: AnalysisTree): string[] {
  const path: AnalysisNode[] = [];
  let cursor: AnalysisNode | undefined = tree.nodes[tree.currentId];
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    path.push(cursor);
    cursor = cursor.parentId ? tree.nodes[cursor.parentId] : undefined;
  }
  return path
    .reverse()
    .slice(1)
    .map((node) => node.move?.uci ?? "")
    .filter(Boolean);
}
