import "server-only";
import fs from "node:fs";
import path from "node:path";
import { Chess } from "chess.js";
import { pvToSan } from "@/modules/chess/game";
import type { EngineScore } from "@/modules/engine/types";

export class EngineUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EngineUnavailableError";
  }
}

interface NodeStockfish {
  listener: ((chunk: string) => void) | null;
  processCommand: (command: string) => void;
  terminate?: () => void;
}

export interface ServerEngineAnalysis {
  fen: string;
  requestedDepth: number;
  reachedDepth: number;
  score: EngineScore | null;
  bestMove: string | null;
  bestMoveSan: string | null;
  pv: string[];
  pvSan: string[];
  lines: Array<{
    multipv: number;
    depth: number;
    score: EngineScore | null;
    pv: string[];
    pvSan: string[];
  }>;
}

interface EngineWaiter {
  predicate: (line: string) => boolean;
  resolve: (line: string) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

type InfoConsumer = (line: string) => void;

let engine: NodeStockfish | null = null;
let engineReady = false;
let readyPromise: Promise<void> | null = null;
let infoConsumer: InfoConsumer | null = null;
const waiters = new Set<EngineWaiter>();
let queue: Promise<unknown> = Promise.resolve();

function enginePath(): string {
  return path.resolve(process.cwd(), "public/engine/stockfish-19-lite-single.js");
}

function dispatchLine(line: string): void {
  for (const waiter of [...waiters]) {
    if (waiter.predicate(line)) {
      clearTimeout(waiter.timer);
      waiters.delete(waiter);
      waiter.resolve(line);
    }
  }
  if (infoConsumer) infoConsumer(line);
}

function loadEngine(): NodeStockfish {
  const filePath = enginePath();
  if (!fs.existsSync(filePath)) {
    throw new EngineUnavailableError("The server Stockfish asset is missing.");
  }
  try {
    const getBuiltinModule = (
      process as unknown as {
        getBuiltinModule?: (id: string) => unknown;
      }
    ).getBuiltinModule;
    if (typeof getBuiltinModule !== "function") {
      throw new EngineUnavailableError(
        "This Node.js runtime cannot load the Stockfish CommonJS module.",
      );
    }
    const moduleBuiltin = getBuiltinModule("module") as {
      createRequire: (filename: string | URL) => (id: string) => unknown;
    };
    const runtimeRequire = moduleBuiltin.createRequire(import.meta.url);
    const factory = runtimeRequire(filePath) as () => NodeStockfish;
    // The Emscripten Node wrapper replaces globalThis.fetch with its own object
    // when instantiated. Preserve Node's native fetch so unrelated server code
    // (for example the AI provider) keeps working after Stockfish is loaded.
    const nativeFetch = globalThis.fetch;
    let instance: NodeStockfish;
    try {
      instance = factory();
    } finally {
      if (globalThis.fetch !== nativeFetch) {
        globalThis.fetch = nativeFetch;
      }
    }
    instance.listener = (chunk: string) => {
      const text = String(chunk).replace(/\r/g, "");
      for (const part of text.split("\n")) {
        const line = part.trim();
        if (line) dispatchLine(line);
      }
    };
    return instance;
  } catch (error) {
    if (error instanceof EngineUnavailableError) throw error;
    throw new EngineUnavailableError(
      error instanceof Error
        ? `Could not start server Stockfish: ${error.message}`
        : "Could not start server Stockfish.",
    );
  }
}

function resetEngine(): void {
  for (const waiter of [...waiters]) {
    clearTimeout(waiter.timer);
    waiter.reject(new Error("Stockfish was reset."));
    waiters.delete(waiter);
  }
  try {
    engine?.terminate?.();
  } catch {
    // Ignore termination errors on a failed engine.
  }
  engine = null;
  engineReady = false;
  readyPromise = null;
  infoConsumer = null;
}

function waitForLine(
  predicate: (line: string) => boolean,
  timeoutMs: number,
): { promise: Promise<string>; cancel: () => void } {
  let waiter: EngineWaiter | null = null;
  const promise = new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      if (waiter) waiters.delete(waiter);
      reject(new EngineUnavailableError("Stockfish timed out."));
    }, timeoutMs);
    waiter = { predicate, resolve, reject, timer };
    waiters.add(waiter);
  });
  return {
    promise,
    cancel: () => {
      if (!waiter) return;
      clearTimeout(waiter.timer);
      waiters.delete(waiter);
    },
  };
}

async function ensureEngineReady(): Promise<NodeStockfish> {
  if (engine && engineReady) return engine;
  if (!engine) engine = loadEngine();
  if (!readyPromise) {
    readyPromise = (async () => {
      const uciWaiter = waitForLine((line) => line === "uciok", 15_000);
      engine?.processCommand("uci");
      try {
        await uciWaiter.promise;
      } catch (error) {
        uciWaiter.cancel();
        throw error;
      }
      const readyWaiter = waitForLine((line) => line === "readyok", 15_000);
      engine?.processCommand("isready");
      try {
        await readyWaiter.promise;
      } catch (error) {
        readyWaiter.cancel();
        throw error;
      }
      engineReady = true;
    })();
  }
  try {
    await readyPromise;
  } catch (error) {
    resetEngine();
    throw error;
  }
  if (!engine) throw new EngineUnavailableError("Stockfish failed to start.");
  return engine;
}

function validUci(move: string): boolean {
  return /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move);
}

function parseInfoLine(line: string): {
  multipv: number;
  depth: number;
  score: EngineScore | null;
  pv: string[];
} | null {
  if (!line.startsWith("info ")) return null;
  const tokens = line.trim().split(/\s+/);
  let depth = 0;
  let multipv = 1;
  let score: EngineScore | null = null;
  let pv: string[] = [];
  let index = 1;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token === "depth") {
      const value = Number.parseInt(tokens[index + 1] ?? "", 10);
      if (Number.isFinite(value)) depth = value;
      index += 2;
      continue;
    }
    if (token === "multipv") {
      const value = Number.parseInt(tokens[index + 1] ?? "", 10);
      if (Number.isFinite(value)) multipv = value;
      index += 2;
      continue;
    }
    if (token === "score") {
      const type = tokens[index + 1];
      const value = Number.parseInt(tokens[index + 2] ?? "", 10);
      if ((type === "cp" || type === "mate") && Number.isFinite(value)) {
        score = { type, value };
      }
      index += 3;
      continue;
    }
    if (token === "pv") {
      const rest = tokens.slice(index + 1);
      const valid: string[] = [];
      for (const move of rest) {
        if (!validUci(move)) break;
        valid.push(move);
      }
      pv = valid.slice(0, 16);
      break;
    }
    index += 1;
  }
  if (depth <= 0 || !score) return null;
  return { multipv, depth, score, pv };
}

function scoreToSan(fen: string, score: EngineScore): string {
  if (score.type === "mate") {
    const moves = Math.abs(score.value);
    if (score.value === 0) return "mate";
    return score.value > 0
      ? `mate in ${moves} for ${new Chess(fen).turn() === "w" ? "White" : "Black"}`
      : `mate in ${moves} against ${new Chess(fen).turn() === "w" ? "White" : "Black"}`;
  }
  const sign = score.value > 0 ? "+" : "";
  return `${sign}${(score.value / 100).toFixed(2)}`;
}

async function runAnalysis(
  fen: string,
  depth: number,
  multiPV: number,
  timeoutMs: number,
): Promise<ServerEngineAnalysis> {
  try {
    new Chess(fen);
  } catch {
    throw new EngineUnavailableError("Invalid FEN supplied to Stockfish.");
  }
  const eng = await ensureEngineReady();
  const requestedDepth = Math.max(1, Math.min(30, Math.round(depth)));
  const safeMultiPV = Math.max(1, Math.min(3, Math.round(multiPV)));
  const linesByMultipv = new Map<
    number,
    { multipv: number; depth: number; score: EngineScore | null; pv: string[] }
  >();
  let reachedDepth = 0;

  infoConsumer = (line) => {
    const parsed = parseInfoLine(line);
    if (!parsed) return;
    reachedDepth = Math.max(reachedDepth, parsed.depth);
    if (parsed.pv.length > 0) {
      linesByMultipv.set(parsed.multipv, parsed);
    }
  };

  const bestMoveWaiter = waitForLine((line) => line.startsWith("bestmove "), timeoutMs);
  if (safeMultiPV > 1) {
    eng.processCommand(`setoption name MultiPV value ${safeMultiPV}`);
  } else {
    eng.processCommand("setoption name MultiPV value 1");
  }
  eng.processCommand(`position fen ${fen}`);
  eng.processCommand(`go depth ${requestedDepth}`);

  let bestLine: string;
  try {
    bestLine = await bestMoveWaiter.promise;
  } catch (error) {
    bestMoveWaiter.cancel();
    infoConsumer = null;
    resetEngine();
    throw error;
  }
  infoConsumer = null;

  const bestMoveToken = bestLine.split(/\s+/)[1] ?? "";
  const bestMove = validUci(bestMoveToken) ? bestMoveToken : null;
  const lines = [...linesByMultipv.values()]
    .sort((a, b) => a.multipv - b.multipv)
    .map((line) => ({
      ...line,
      pvSan: pvToSan(fen, line.pv),
    }));
  const primary = lines[0] ?? null;
  const pv = primary?.pv ?? [];
  const pvSan = primary?.pvSan ?? [];
  const score = primary?.score ?? null;
  if (primary && !bestMove) {
    // Keep the primary line even if the engine returned no move (unexpected).
  }
  return {
    fen,
    requestedDepth,
    reachedDepth: reachedDepth || requestedDepth,
    score,
    bestMove,
    bestMoveSan: bestMove ? pvToSan(fen, [bestMove])[0] ?? null : null,
    pv,
    pvSan,
    lines,
  };
}

export function analyzePositionOnServer(
  fen: string,
  options: { depth?: number; multiPV?: number; timeoutMs?: number } = {},
): Promise<ServerEngineAnalysis> {
  const depth = options.depth ?? 9;
  const multiPV = options.multiPV ?? 1;
  const timeoutMs = options.timeoutMs ?? 20_000;
  const task = queue.then(() => runAnalysis(fen, depth, multiPV, timeoutMs));
  queue = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}

export function engineScoreText(fen: string, score: EngineScore | null): string {
  if (!score) return "no score";
  return scoreToSan(fen, score);
}

export function resetServerEngine(): void {
  resetEngine();
}
