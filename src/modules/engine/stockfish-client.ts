import { sideToMoveFromFen } from "./evaluation";
import type {
  EngineAnalyzeOptions,
  EngineAnalysisResult,
  EngineInfo,
  EngineLine,
  EngineSide,
  EngineSnapshot,
  EngineStatus,
} from "./types";
import {
  parseInfoLine,
  parseUciLine,
  splitUciChunk,
  type ParsedBestMove,
  type ParsedInfo,
} from "./uci";

export const STOCKFISH_WORKER_URL =
  "/engine/chesslyte-stockfish-worker.js#/engine/stockfish-19-lite-single.wasm";
export const DEFAULT_ENGINE_DEPTH = 12;
const DEFAULT_INIT_TIMEOUT_MS = 20_000;
const DEFAULT_STOP_TIMEOUT_MS = 4_000;
const UPDATE_THROTTLE_MS = 70;

export class EngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EngineError";
  }
}

export interface EngineState {
  status: EngineStatus;
  info: EngineInfo | null;
  error: string | null;
}

export interface StockfishEngineConfig {
  workerUrl?: string;
  /** Test seam for supplying a fake Worker implementation. */
  workerFactory?: () => Worker;
  initTimeoutMs?: number;
  stopTimeoutMs?: number;
}

interface SearchRequest {
  fen: string;
  options: EngineAnalyzeOptions;
  resolve: (result: EngineAnalysisResult) => void;
  reject: (error: Error) => void;
  signal?: AbortSignal;
  abortListener?: () => void;
  settled: boolean;
}

interface ActiveSearch {
  id: number;
  request: SearchRequest;
  sideToMove: EngineSide;
  depth: number;
  lines: Map<number, EngineLine>;
  seldepth: number | null;
  nodes: number | null;
  nps: number | null;
  timeMs: number | null;
  hashfull: number | null;
  startedAt: number;
  lastUpdateAt: number;
  stopping: boolean;
  cancelled: boolean;
  stopTimer: ReturnType<typeof setTimeout> | null;
}

interface InitState {
  resolve: (info: EngineInfo) => void;
  reject: (error: Error) => void;
}

type StateListener = (state: EngineState) => void;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function normalizeFen(fen: string): string {
  // Collapse whitespace so a FEN can never inject extra UCI commands.
  return fen.trim().replace(/\s+/g, " ");
}

function emptyResult(
  fen: string,
  cancelled: boolean,
  completed: boolean,
  elapsedMs = 0,
): EngineAnalysisResult {
  return {
    fen,
    sideToMove: sideToMoveFromFen(fen),
    depth: 0,
    seldepth: null,
    nodes: null,
    nps: null,
    timeMs: null,
    hashfull: null,
    lines: [],
    bestMove: null,
    ponder: null,
    cancelled,
    completed,
    elapsedMs,
  };
}

/**
 * UCI client for the bundled Stockfish WebAssembly worker.
 *
 * The worker is created lazily on `init()`, all engine output is parsed on the
 * main thread, searches are superseded/cancelled cleanly, and initialization is
 * de-duplicated so concurrent callers share one engine instance.
 */
export class StockfishEngine {
  private readonly workerUrl: string;
  private readonly workerFactory?: () => Worker;
  private readonly initTimeoutMs: number;
  private readonly stopTimeoutMs: number;

  private worker: Worker | null = null;
  private initPromise: Promise<EngineInfo> | null = null;
  private initState: InitState | null = null;
  private initStage: "none" | "uci" | "isready" = "none";
  private initTimer: ReturnType<typeof setTimeout> | null = null;
  private initInfo: EngineInfo = { name: "Stockfish", options: [] };

  private activeSearch: ActiveSearch | null = null;
  private pendingSearch: SearchRequest | null = null;
  private searchCounter = 0;
  private appliedOptions = new Map<string, string>();

  private status: EngineStatus = "idle";
  private info: EngineInfo | null = null;
  private errorMessage: string | null = null;
  private readonly listeners = new Set<StateListener>();

  constructor(config: StockfishEngineConfig = {}) {
    this.workerUrl = config.workerUrl ?? STOCKFISH_WORKER_URL;
    this.workerFactory = config.workerFactory;
    this.initTimeoutMs = config.initTimeoutMs ?? DEFAULT_INIT_TIMEOUT_MS;
    this.stopTimeoutMs = config.stopTimeoutMs ?? DEFAULT_STOP_TIMEOUT_MS;
  }

  getState(): EngineState {
    return {
      status: this.status,
      info: this.info,
      error: this.errorMessage,
    };
  }

  getInfo(): EngineInfo | null {
    return this.info;
  }

  getStatus(): EngineStatus {
    return this.status;
  }

  isSearching(): boolean {
    return this.activeSearch !== null || this.pendingSearch !== null;
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Initializes the worker and completes the UCI handshake. Repeated or
   * concurrent calls share the same in-flight promise.
   */
  init(): Promise<EngineInfo> {
    if (
      this.worker &&
      (this.status === "ready" || this.status === "thinking")
    ) {
      return Promise.resolve(this.info ?? this.initInfo);
    }
    if (this.initPromise) return this.initPromise;

    this.errorMessage = null;
    this.setState("loading");

    let resolveInit!: (info: EngineInfo) => void;
    let rejectInit!: (error: Error) => void;
    const promise = new Promise<EngineInfo>((resolve, reject) => {
      resolveInit = resolve;
      rejectInit = reject;
    });
    this.initPromise = promise;
    this.initState = { resolve: resolveInit, reject: rejectInit };
    this.initStage = "uci";
    this.initInfo = { name: "Stockfish", options: [] };
    this.appliedOptions.clear();

    let worker: Worker;
    try {
      worker =
        this.workerFactory?.() ??
        new Worker(this.workerUrl, { name: "chesslyte-stockfish" });
    } catch (error) {
      this.failEngine(
        new EngineError(
          `Could not start the Stockfish worker: ${
            error instanceof Error ? error.message : "unknown error"
          }`,
        ),
      );
      return promise;
    }

    this.worker = worker;
    worker.onmessage = this.handleMessage;
    worker.onerror = this.handleWorkerError;
    worker.onmessageerror = this.handleMessageError;

    this.initTimer = setTimeout(() => {
      this.failEngine(
        new EngineError(
          "Timed out while loading Stockfish. Check your connection and try again.",
        ),
      );
    }, this.initTimeoutMs);

    this.send("uci");
    return promise;
  }

  /**
   * Starts analysis of a position. If another search is running it is stopped
   * and superseded by this request; only the latest queued request runs.
   * User cancellation (AbortSignal or `stop()`) resolves with
   * `cancelled: true` instead of rejecting.
   */
  analyze(
    fen: string,
    options: EngineAnalyzeOptions = {},
  ): Promise<EngineAnalysisResult> {
    const normalizedFen = normalizeFen(fen);
    return new Promise<EngineAnalysisResult>((resolve, reject) => {
      const request: SearchRequest = {
        fen: normalizedFen,
        options,
        resolve,
        reject,
        signal: options.signal,
        settled: false,
      };
      void this.enqueue(request);
    });
  }

  private async enqueue(request: SearchRequest): Promise<void> {
    try {
      await this.init();
    } catch (error) {
      this.rejectRequest(
        request,
        error instanceof Error
          ? error
          : new EngineError("Engine failed to initialize."),
      );
      return;
    }

    if (request.settled) return;
    if (request.signal?.aborted) {
      this.settleRequest(request, emptyResult(request.fen, true, false));
      return;
    }
    if (this.status === "error" || !this.worker) {
      this.rejectRequest(
        request,
        new EngineError(this.errorMessage ?? "Engine is not available."),
      );
      return;
    }

    this.attachAbortListener(request);
    if (request.settled) return;

    if (this.activeSearch) {
      if (this.pendingSearch && this.pendingSearch !== request) {
        const previous = this.pendingSearch;
        this.pendingSearch = null;
        this.settleRequest(previous, emptyResult(previous.fen, true, false));
      }
      this.pendingSearch = request;
      this.requestStopActive();
    } else {
      this.startSearch(request);
    }
  }

  /**
   * Cancels the active search and any queued search. Resolves pending results
   * with `cancelled: true`.
   */
  stop(): void {
    if (this.pendingSearch) {
      const pending = this.pendingSearch;
      this.pendingSearch = null;
      this.settleRequest(pending, emptyResult(pending.fen, true, false));
    }
    this.requestStopActive();
  }

  /** Stops any work, terminates the worker, and resets to idle. */
  dispose(): void {
    const active = this.activeSearch;
    this.activeSearch = null;
    if (active) {
      if (active.stopTimer) clearTimeout(active.stopTimer);
      this.settleRequest(active.request, emptyResult(active.request.fen, true, false));
    }
    if (this.pendingSearch) {
      const pending = this.pendingSearch;
      this.pendingSearch = null;
      this.settleRequest(pending, emptyResult(pending.fen, true, false));
    }
    if (this.initTimer) {
      clearTimeout(this.initTimer);
      this.initTimer = null;
    }
    if (this.initState) {
      const { reject } = this.initState;
      this.initState = null;
      reject(new EngineError("Engine was shut down."));
    }
    this.initPromise = null;
    this.initStage = "none";
    this.appliedOptions.clear();
    this.info = null;
    this.errorMessage = null;
    this.destroyWorker(true);
    this.setState("idle");
  }

  private attachAbortListener(request: SearchRequest): void {
    const signal = request.signal;
    if (!signal) return;
    const listener = () => this.cancelRequest(request);
    request.abortListener = listener;
    signal.addEventListener("abort", listener, { once: true });
  }

  private cancelRequest(request: SearchRequest): void {
    if (request.settled) return;
    if (this.pendingSearch === request) {
      this.pendingSearch = null;
      this.settleRequest(request, emptyResult(request.fen, true, false));
      return;
    }
    if (this.activeSearch?.request === request) {
      this.requestStopActive();
    }
  }

  private requestStopActive(): void {
    const active = this.activeSearch;
    if (!active || active.stopping) return;
    active.stopping = true;
    active.cancelled = true;
    if (!this.send("stop")) return;
    active.stopTimer = setTimeout(() => {
      if (this.activeSearch !== active) return;
      this.failEngine(
        new EngineError("Engine did not respond to stop in time."),
      );
    }, this.stopTimeoutMs);
  }

  private startSearch(request: SearchRequest): void {
    const worker = this.worker;
    if (
      !worker ||
      (this.status !== "ready" && this.status !== "thinking")
    ) {
      this.rejectRequest(
        request,
        new EngineError("Engine is not ready to search."),
      );
      return;
    }
    if (request.signal?.aborted) {
      this.settleRequest(request, emptyResult(request.fen, true, false));
      return;
    }

    const depthOption =
      request.options.depth && request.options.depth > 0
        ? Math.floor(request.options.depth)
        : null;
    const movetimeOption =
      request.options.movetimeMs && request.options.movetimeMs > 0
        ? Math.floor(request.options.movetimeMs)
        : null;
    const multiPV = clamp(
      Math.floor(request.options.multiPV ?? 1),
      1,
      this.getOptionMax("MultiPV", 256),
    );
    const skillLevel = clamp(
      Math.floor(request.options.skillLevel ?? 20),
      0,
      20,
    );
    const limitStrength =
      request.options.limitStrength === true ||
      (request.options.limitStrength !== false &&
        request.options.elo !== undefined);

    const active: ActiveSearch = {
      id: ++this.searchCounter,
      request,
      sideToMove: sideToMoveFromFen(request.fen),
      depth: 0,
      lines: new Map(),
      seldepth: null,
      nodes: null,
      nps: null,
      timeMs: null,
      hashfull: null,
      startedAt: now(),
      lastUpdateAt: 0,
      stopping: false,
      cancelled: false,
      stopTimer: null,
    };
    this.activeSearch = active;
    this.setState("thinking");

    this.applyOption("MultiPV", String(multiPV));
    if (this.activeSearch !== active) return;
    this.applyOption("Skill Level", String(skillLevel));
    if (this.activeSearch !== active) return;
    this.applyOption("UCI_LimitStrength", limitStrength ? "true" : "false");
    if (this.activeSearch !== active) return;
    if (limitStrength) {
      const elo = clamp(
        Math.floor(request.options.elo ?? 1320),
        this.getOptionMin("UCI_Elo", 1320),
        this.getOptionMax("UCI_Elo", 3190),
      );
      this.applyOption("UCI_Elo", String(elo));
      if (this.activeSearch !== active) return;
    }

    if (!this.send(`position fen ${request.fen}`)) return;
    const goParts = ["go"];
    if (depthOption !== null) goParts.push("depth", String(depthOption));
    if (movetimeOption !== null) {
      goParts.push("movetime", String(movetimeOption));
    }
    if (depthOption === null && movetimeOption === null) {
      goParts.push("depth", String(DEFAULT_ENGINE_DEPTH));
    }
    if (request.options.searchMoves?.length) {
      goParts.push("searchmoves", ...request.options.searchMoves);
    }
    this.send(goParts.join(" "));
  }

  private applyOption(name: string, value: string): void {
    if (this.appliedOptions.get(name) === value) return;
    if (
      this.info &&
      this.info.options.length > 0 &&
      !this.info.options.some((option) => option.name === name)
    ) {
      return;
    }
    if (this.send(`setoption name ${name} value ${value}`)) {
      this.appliedOptions.set(name, value);
    }
  }

  private getOptionMax(name: string, fallback: number): number {
    const option = this.info?.options.find((item) => item.name === name);
    return option?.max ?? fallback;
  }

  private getOptionMin(name: string, fallback: number): number {
    const option = this.info?.options.find((item) => item.name === name);
    return option?.min ?? fallback;
  }

  private send(command: string): boolean {
    const worker = this.worker;
    if (!worker) return false;
    try {
      worker.postMessage(command);
      return true;
    } catch (error) {
      this.failEngine(
        new EngineError(
          `Failed to send a command to Stockfish: ${
            error instanceof Error ? error.message : "unknown error"
          }`,
        ),
      );
      return false;
    }
  }

  private handleMessage = (event: MessageEvent): void => {
    const payload = event.data;
    if (
      payload &&
      typeof payload === "object" &&
      (payload as { __chesslyteEngineError?: unknown })
        .__chesslyteEngineError === true
    ) {
      const message = (payload as { message?: unknown }).message;
      this.failEngine(
        new EngineError(
          typeof message === "string" && message
            ? `Stockfish failed to start: ${message}`
            : "Stockfish failed to start.",
        ),
      );
      return;
    }
    const data =
      typeof payload === "string" ? payload : String(payload ?? "");
    for (const line of splitUciChunk(data)) {
      this.handleLine(line);
    }
  };

  private handleLine(line: string): void {
    if (this.initState) {
      if (line === "uciok") {
        if (this.initStage === "uci") {
          this.initStage = "isready";
          this.send("isready");
        }
        return;
      }
      if (line === "readyok") {
        if (this.initStage === "isready") {
          this.finishInit();
        }
        return;
      }
      if (line.startsWith("id ")) {
        const parsed = parseUciLine(line);
        if (parsed?.kind === "id") {
          if (parsed.name) this.initInfo.name = parsed.name;
          if (parsed.author) this.initInfo.author = parsed.author;
        }
        return;
      }
      if (line.startsWith("option ")) {
        const parsed = parseUciLine(line);
        if (parsed?.kind === "option") {
          this.initInfo.options.push(parsed.option);
        }
        return;
      }
      return;
    }

    if (line === "uciok" || line === "readyok") return;

    if (line.startsWith("info")) {
      const info = parseInfoLine(line);
      if (info) this.handleInfo(info);
      return;
    }

    if (line.startsWith("bestmove")) {
      const parsed = parseUciLine(line);
      if (parsed?.kind === "bestmove") {
        this.handleBestMove(parsed.bestMove);
      }
    }
  }

  private finishInit(): void {
    if (this.initTimer) {
      clearTimeout(this.initTimer);
      this.initTimer = null;
    }
    const resolve = this.initState?.resolve;
    const info = this.initInfo;
    this.initState = null;
    this.initPromise = null;
    this.initStage = "none";
    this.info = info;
    this.setState("ready");
    resolve?.(info);
  }

  private handleInfo(info: ParsedInfo): void {
    const active = this.activeSearch;
    if (!active) return;

    if (info.depth !== undefined) {
      active.depth = Math.max(active.depth, info.depth);
    }
    if (info.seldepth !== undefined) active.seldepth = info.seldepth;
    if (info.nodes !== undefined) active.nodes = info.nodes;
    if (info.nps !== undefined) active.nps = info.nps;
    if (info.timeMs !== undefined) active.timeMs = info.timeMs;
    if (info.hashfull !== undefined) active.hashfull = info.hashfull;

    if (info.score && info.pv && info.pv.length > 0) {
      const multipv = info.multipv ?? 1;
      const depth = info.depth ?? active.depth;
      const existing = active.lines.get(multipv);
      if (!existing || depth >= existing.depth) {
        active.lines.set(multipv, {
          multipv,
          depth,
          seldepth: info.seldepth ?? null,
          score: { type: info.score.type, value: info.score.value },
          pv: [...info.pv],
          nodes: info.nodes ?? null,
          nps: info.nps ?? null,
          timeMs: info.timeMs ?? null,
          hashfull: info.hashfull ?? null,
          ...(info.wdl ? { wdl: info.wdl } : {}),
        });
      }
    }

    this.emitUpdate(active);
  }

  private emitUpdate(active: ActiveSearch, force = false): void {
    const onUpdate = active.request.options.onUpdate;
    if (!onUpdate) return;
    const timestamp = now();
    if (!force && timestamp - active.lastUpdateAt < UPDATE_THROTTLE_MS) {
      return;
    }
    active.lastUpdateAt = timestamp;
    try {
      onUpdate(this.buildSnapshot(active));
    } catch {
      // A UI callback must never break the engine communication loop.
    }
  }

  private buildSnapshot(active: ActiveSearch): EngineSnapshot {
    return {
      fen: active.request.fen,
      sideToMove: active.sideToMove,
      depth: active.depth,
      seldepth: active.seldepth,
      nodes: active.nodes,
      nps: active.nps,
      timeMs: active.timeMs,
      hashfull: active.hashfull,
      lines: [...active.lines.values()].sort(
        (a, b) => a.multipv - b.multipv,
      ),
    };
  }

  private handleBestMove(parsed: ParsedBestMove): void {
    const active = this.activeSearch;
    if (!active) return;
    this.activeSearch = null;
    if (active.stopTimer) {
      clearTimeout(active.stopTimer);
      active.stopTimer = null;
    }

    this.emitUpdate(active, true);
    const snapshot = this.buildSnapshot(active);
    const result: EngineAnalysisResult = {
      ...snapshot,
      bestMove: parsed.bestMove ?? snapshot.lines[0]?.pv[0] ?? null,
      ponder: parsed.ponder,
      cancelled: active.cancelled,
      completed: !active.cancelled,
      elapsedMs: Math.max(0, now() - active.startedAt),
    };
    this.settleRequest(active.request, result);

    const pending = this.pendingSearch;
    this.pendingSearch = null;
    if (pending && !pending.settled) {
      if (pending.signal?.aborted) {
        this.settleRequest(pending, emptyResult(pending.fen, true, false));
        this.setState("ready");
      } else {
        this.startSearch(pending);
      }
    } else {
      this.setState("ready");
    }
  }

  private handleWorkerError = (event: ErrorEvent): void => {
    const message =
      event.message || "The Stockfish worker reported an unknown error.";
    this.failEngine(new EngineError(`Stockfish failed to run: ${message}`));
  };

  private handleMessageError = (): void => {
    this.failEngine(
      new EngineError("Could not read a message from the Stockfish worker."),
    );
  };

  private failEngine(error: Error): void {
    this.errorMessage = error.message;
    if (this.initTimer) {
      clearTimeout(this.initTimer);
      this.initTimer = null;
    }
    const initState = this.initState;
    this.initState = null;
    this.initPromise = null;
    this.initStage = "none";
    this.initInfo = { name: "Stockfish", options: [] };
    this.appliedOptions.clear();

    const active = this.activeSearch;
    this.activeSearch = null;
    if (active) {
      if (active.stopTimer) clearTimeout(active.stopTimer);
      this.rejectRequest(active.request, error);
    }
    const pending = this.pendingSearch;
    this.pendingSearch = null;
    if (pending) this.rejectRequest(pending, error);

    this.destroyWorker(false);
    this.info = null;
    this.setState("error");
    initState?.reject(error);
  }

  private destroyWorker(sendQuit: boolean): void {
    const worker = this.worker;
    this.worker = null;
    if (!worker) return;
    worker.onmessage = null;
    worker.onerror = null;
    worker.onmessageerror = null;
    if (sendQuit) {
      try {
        worker.postMessage("quit");
      } catch {
        // The worker may already be terminated.
      }
    }
    try {
      worker.terminate();
    } catch {
      // Ignore termination failures.
    }
  }

  private settleRequest(
    request: SearchRequest,
    result: EngineAnalysisResult,
  ): void {
    if (request.settled) return;
    request.settled = true;
    this.detachAbortListener(request);
    request.resolve(result);
  }

  private rejectRequest(request: SearchRequest, error: Error): void {
    if (request.settled) return;
    request.settled = true;
    this.detachAbortListener(request);
    request.reject(error);
  }

  private detachAbortListener(request: SearchRequest): void {
    if (request.signal && request.abortListener) {
      request.signal.removeEventListener("abort", request.abortListener);
    }
    request.abortListener = undefined;
  }

  private setState(status: EngineStatus): void {
    this.status = status;
    const state = this.getState();
    for (const listener of this.listeners) {
      try {
        listener(state);
      } catch {
        // Ignore subscriber errors.
      }
    }
  }
}

let sharedEngine: StockfishEngine | null = null;
let sharedRefCount = 0;
let sharedDisposeTimer: ReturnType<typeof setTimeout> | null = null;

export function getSharedEngine(): StockfishEngine {
  if (!sharedEngine) {
    sharedEngine = new StockfishEngine();
  }
  return sharedEngine;
}

export function acquireSharedEngine(): StockfishEngine {
  sharedRefCount += 1;
  if (sharedDisposeTimer) {
    clearTimeout(sharedDisposeTimer);
    sharedDisposeTimer = null;
  }
  return getSharedEngine();
}

export function releaseSharedEngine(): void {
  sharedRefCount = Math.max(0, sharedRefCount - 1);
  if (sharedRefCount > 0) return;
  if (sharedDisposeTimer) clearTimeout(sharedDisposeTimer);
  sharedDisposeTimer = setTimeout(() => {
    sharedDisposeTimer = null;
    if (sharedRefCount === 0 && sharedEngine) {
      sharedEngine.dispose();
    }
  }, 250);
}

export function disposeSharedEngine(): void {
  if (sharedDisposeTimer) {
    clearTimeout(sharedDisposeTimer);
    sharedDisposeTimer = null;
  }
  sharedRefCount = 0;
  sharedEngine?.dispose();
}
