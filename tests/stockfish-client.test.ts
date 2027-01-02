import { describe, expect, it } from "vitest";
import {
  EngineError,
  StockfishEngine,
  type EngineState,
} from "@/modules/engine/stockfish-client";
import type { EngineSnapshot } from "@/modules/engine/types";

const START_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

class FakeWorker {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  sent: string[] = [];
  terminated = false;

  postMessage(message: string): void {
    this.sent.push(message);
  }

  terminate(): void {
    this.terminated = true;
  }

  emitLine(line: string): void {
    this.onmessage?.({ data: line } as MessageEvent);
  }

  emitError(message: string): void {
    this.onerror?.({ message } as ErrorEvent);
  }

  lastSent(prefix: string): string | undefined {
    return [...this.sent].reverse().find((command) => command.startsWith(prefix));
  }
}

function createEngine(options: { initTimeoutMs?: number; stopTimeoutMs?: number } = {}) {
  const workers: FakeWorker[] = [];
  const engine = new StockfishEngine({
    workerFactory: () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker as unknown as Worker;
    },
    ...options,
  });
  return { engine, workers };
}

async function completeHandshake(worker: FakeWorker, name = "Stockfish 19 Lite WASM") {
  worker.emitLine(`id name ${name}`);
  worker.emitLine("id author the Stockfish developers");
  worker.emitLine("option name MultiPV type spin default 1 min 1 max 256");
  worker.emitLine("option name Skill Level type spin default 20 min 0 max 20");
  worker.emitLine("option name UCI_LimitStrength type check default false");
  worker.emitLine("option name UCI_Elo type spin default 1320 min 1320 max 3190");
  worker.emitLine("uciok");
  worker.emitLine("readyok");
}

async function createReadyEngine(options: { initTimeoutMs?: number; stopTimeoutMs?: number } = {}) {
  const created = createEngine(options);
  const initialization = created.engine.init();
  await completeHandshake(created.workers[0]);
  await initialization;
  return { ...created, worker: created.workers[0] };
}

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("StockfishEngine lifecycle", () => {
  it("initializes once, parses UCI info, and shares concurrent init promises", async () => {
    const { engine, workers } = createEngine();
    const states: EngineState[] = [];
    const unsubscribe = engine.subscribe((state) => states.push(state));

    const first = engine.init();
    const second = engine.init();
    expect(first).toBe(second);
    expect(engine.init()).toBe(first);
    expect(workers).toHaveLength(1);
    expect(workers[0].sent).toEqual(["uci"]);

    let resolved = false;
    void first.then(() => {
      resolved = true;
    });
    workers[0].emitLine("id name Stockfish 19 Lite WASM");
    workers[0].emitLine("id author the Stockfish developers");
    workers[0].emitLine("option name MultiPV type spin default 1 min 1 max 256");
    expect(resolved).toBe(false);
    workers[0].emitLine("uciok");
    expect(workers[0].sent).toEqual(["uci", "isready"]);
    workers[0].emitLine("readyok");

    const info = await first;
    expect(info.name).toBe("Stockfish 19 Lite WASM");
    expect(info.author).toBe("the Stockfish developers");
    expect(info.options.map((option) => option.name)).toContain("MultiPV");
    expect(engine.getStatus()).toBe("ready");
    expect(states.map((state) => state.status)).toEqual(["loading", "ready"]);
    expect(engine.getState().info?.name).toBe("Stockfish 19 Lite WASM");

    unsubscribe();
    engine.dispose();
    expect(workers[0].terminated).toBe(true);
    expect(workers[0].sent).toContain("quit");
    expect(engine.getStatus()).toBe("idle");
  });

  it("returns the existing engine info when init is called after ready", async () => {
    const { engine, worker } = await createReadyEngine();
    const info = await engine.init();
    expect(info.name).toBe("Stockfish 19 Lite WASM");
    expect(worker.sent).toEqual(["uci", "isready"]);
    engine.dispose();
  });

  it("allows re-initialization after dispose", async () => {
    const { engine, workers } = await createReadyEngine();
    engine.dispose();
    expect(engine.getStatus()).toBe("idle");

    const retry = engine.init();
    expect(workers).toHaveLength(2);
    await completeHandshake(workers[1]);
    await expect(retry).resolves.toMatchObject({
      name: "Stockfish 19 Lite WASM",
    });
    expect(engine.getStatus()).toBe("ready");
    engine.dispose();
  });

  it("reports worker construction failures and can retry", async () => {
    let shouldFail = true;
    const holders: { worker: FakeWorker | null } = { worker: null };
    const engine = new StockfishEngine({
      workerFactory: () => {
        if (shouldFail) {
          shouldFail = false;
          throw new Error("worker blocked");
        }
        const worker = new FakeWorker();
        holders.worker = worker;
        return worker as unknown as Worker;
      },
    });

    await expect(engine.init()).rejects.toThrow(/worker blocked/i);
    expect(engine.getStatus()).toBe("error");
    expect(engine.getState().error).toMatch(/worker blocked/i);

    const retry = engine.init();
    expect(holders.worker).not.toBeNull();
    await completeHandshake(holders.worker as FakeWorker);
    await expect(retry).resolves.toMatchObject({ name: "Stockfish 19 Lite WASM" });
    expect(engine.getStatus()).toBe("ready");
    engine.dispose();
  });

  it("times out initialization", async () => {
    const { engine, workers } = createEngine({ initTimeoutMs: 20 });
    await expect(engine.init()).rejects.toThrow(/Timed out/i);
    expect(engine.getStatus()).toBe("error");
    expect(workers[0].terminated).toBe(true);
  });

  it("rejects pending initialization when disposed", async () => {
    const { engine, workers } = createEngine();
    const initialization = engine.init();
    engine.dispose();
    await expect(initialization).rejects.toBeInstanceOf(EngineError);
    expect(workers[0].terminated).toBe(true);
  });
});

describe("StockfishEngine analysis", () => {
  it("configures options, parses multipv updates, and resolves the best move", async () => {
    const { engine, worker } = await createReadyEngine();
    const updates: EngineSnapshot[] = [];
    const promise = engine.analyze(START_FEN, {
      depth: 12,
      multiPV: 3,
      skillLevel: 10,
      onUpdate: (snapshot) => updates.push(snapshot),
    });
    await flush();

    expect(worker.sent).toContain("setoption name MultiPV value 3");
    expect(worker.sent).toContain("setoption name Skill Level value 10");
    expect(worker.sent).toContain(`position fen ${START_FEN}`);
    expect(worker.sent).toContain("go depth 12");
    expect(engine.getStatus()).toBe("thinking");

    worker.emitLine(
      "info depth 5 seldepth 8 multipv 1 score cp 25 nodes 1000 nps 50000 hashfull 1 time 20 pv e2e4 e7e5",
    );
    worker.emitLine(
      "info depth 5 seldepth 7 multipv 2 score cp 10 nodes 1000 nps 50000 hashfull 1 time 20 pv d2d4 d7d5",
    );
    worker.emitLine(
      "info depth 6 seldepth 9 multipv 2 score cp 12 nodes 2000 nps 60000 time 25 pv d2d4 d7d5",
    );
    worker.emitLine("bestmove e2e4 ponder e7e5");

    const result = await promise;
    expect(result.completed).toBe(true);
    expect(result.cancelled).toBe(false);
    expect(result.bestMove).toBe("e2e4");
    expect(result.ponder).toBe("e7e5");
    expect(result.sideToMove).toBe("white");
    expect(result.depth).toBe(6);
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0]).toMatchObject({
      multipv: 1,
      score: { type: "cp", value: 25 },
      pv: ["e2e4", "e7e5"],
    });
    expect(result.lines[1]).toMatchObject({
      multipv: 2,
      depth: 6,
      score: { type: "cp", value: 12 },
    });
    expect(updates.length).toBeGreaterThanOrEqual(1);
    expect(updates.at(-1)?.lines).toHaveLength(2);
    expect(engine.getStatus()).toBe("ready");
    engine.dispose();
  });

  it("uses default depth, supports movetime, and reuses unchanged options", async () => {
    const { engine, worker } = await createReadyEngine();

    const first = engine.analyze(START_FEN, { movetimeMs: 500 });
    await flush();
    expect(worker.lastSent("go")).toBe("go movetime 500");
    worker.emitLine("info depth 4 score cp 5 pv e2e4");
    worker.emitLine("bestmove e2e4");
    await first;

    const second = engine.analyze(START_FEN, { depth: 8, movetimeMs: 250 });
    await flush();
    expect(worker.lastSent("go")).toBe("go depth 8 movetime 250");
    worker.emitLine("bestmove d2d4");
    await second;

    const third = engine.analyze(START_FEN);
    await flush();
    expect(worker.lastSent("go")).toBe("go depth 12");
    worker.emitLine("bestmove g1f3");
    const result = await third;
    expect(result.bestMove).toBe("g1f3");

    // MultiPV and Skill Level default values were applied only once.
    expect(
      worker.sent.filter((command) =>
        command.startsWith("setoption name MultiPV"),
      ),
    ).toHaveLength(1);
    expect(
      worker.sent.filter((command) =>
        command.startsWith("setoption name Skill Level"),
      ),
    ).toHaveLength(1);
    engine.dispose();
  });

  it("applies and resets Stockfish strength limiting for bot searches", async () => {
    const { engine, worker } = await createReadyEngine();

    const limited = engine.analyze(START_FEN, { depth: 4, elo: 1600 });
    await flush();
    expect(worker.sent).toContain("setoption name UCI_LimitStrength value true");
    expect(worker.sent).toContain("setoption name UCI_Elo value 1600");
    worker.emitLine("bestmove e2e4");
    await limited;

    const high = engine.analyze(START_FEN, {
      depth: 4,
      limitStrength: true,
      elo: 9999,
    });
    await flush();
    expect(worker.sent).toContain("setoption name UCI_Elo value 3190");
    worker.emitLine("bestmove d2d4");
    await high;

    const low = engine.analyze(START_FEN, {
      depth: 2,
      limitStrength: true,
      elo: 500,
    });
    await flush();
    expect(worker.sent).toContain("setoption name UCI_Elo value 1320");
    worker.emitLine("bestmove g1f3");
    await low;

    const normal = engine.analyze(START_FEN, { depth: 6 });
    await flush();
    expect(worker.lastSent("setoption name UCI_LimitStrength")).toBe(
      "setoption name UCI_LimitStrength value false",
    );
    worker.emitLine("bestmove c2c4");
    await normal;
    engine.dispose();
  });

  it("normalizes FEN whitespace before sending it to the engine", async () => {
    const { engine, worker } = await createReadyEngine();
    const promise = engine.analyze(`  ${START_FEN.split(" ").join("\n  ")}  `, {
      depth: 5,
    });
    await flush();
    expect(worker.sent).toContain(`position fen ${START_FEN}`);
    worker.emitLine("bestmove e2e4");
    await promise;
    engine.dispose();
  });

  it("falls back to the first PV move when bestmove is (none)", async () => {
    const { engine, worker } = await createReadyEngine();
    const promise = engine.analyze(START_FEN, { depth: 6 });
    await flush();
    worker.emitLine("info depth 6 score cp 15 pv e2e4 e7e5");
    worker.emitLine("bestmove (none)");
    const result = await promise;
    expect(result.bestMove).toBe("e2e4");
    expect(result.lines[0].pv[0]).toBe("e2e4");
    engine.dispose();
  });

  it("stops and supersedes the active search when a new request arrives", async () => {
    const { engine, worker } = await createReadyEngine();
    const first = engine.analyze(START_FEN, { depth: 20 });
    await flush();

    const second = engine.analyze(START_FEN, { depth: 8 });
    await flush();
    expect(worker.sent.filter((command) => command === "stop")).toHaveLength(1);
    expect(worker.sent).not.toContain("go depth 8");

    worker.emitLine("info depth 12 score cp 20 pv d2d4");
    worker.emitLine("bestmove d2d4");
    const firstResult = await first;
    expect(firstResult.cancelled).toBe(true);
    expect(firstResult.completed).toBe(false);
    expect(firstResult.bestMove).toBe("d2d4");
    expect(worker.sent).toContain("go depth 8");
    expect(engine.getStatus()).toBe("thinking");

    worker.emitLine("info depth 8 score cp 15 pv e2e4");
    worker.emitLine("bestmove e2e4");
    const secondResult = await second;
    expect(secondResult.completed).toBe(true);
    expect(secondResult.cancelled).toBe(false);
    expect(secondResult.bestMove).toBe("e2e4");
    expect(engine.getStatus()).toBe("ready");
    engine.dispose();
  });

  it("only keeps the latest queued search and cancels older pending requests", async () => {
    const { engine, worker } = await createReadyEngine();
    const first = engine.analyze(START_FEN, { depth: 20 });
    await flush();
    const second = engine.analyze(START_FEN, { depth: 10 });
    await flush();
    const third = engine.analyze(START_FEN, { depth: 6 });
    await flush();

    const secondResult = await second;
    expect(secondResult.cancelled).toBe(true);
    expect(worker.sent).not.toContain("go depth 10");

    worker.emitLine("bestmove d2d4");
    const firstResult = await first;
    expect(firstResult.cancelled).toBe(true);
    expect(worker.sent).toContain("go depth 6");

    worker.emitLine("bestmove g1f3");
    const thirdResult = await third;
    expect(thirdResult.completed).toBe(true);
    expect(thirdResult.bestMove).toBe("g1f3");
    engine.dispose();
  });

  it("cancels active searches via AbortSignal and pre-aborted signals", async () => {
    const { engine, worker } = await createReadyEngine();
    const controller = new AbortController();
    const promise = engine.analyze(START_FEN, {
      depth: 10,
      signal: controller.signal,
    });
    await flush();
    controller.abort();
    expect(worker.sent).toContain("stop");
    worker.emitLine("bestmove e2e4");
    const result = await promise;
    expect(result.cancelled).toBe(true);

    const preAborted = new AbortController();
    preAborted.abort();
    const beforeCount = worker.sent.length;
    const cancelled = await engine.analyze(START_FEN, {
      depth: 5,
      signal: preAborted.signal,
    });
    expect(cancelled.cancelled).toBe(true);
    expect(worker.sent.length).toBe(beforeCount);
    engine.dispose();
  });

  it("public stop cancels active and pending searches", async () => {
    const { engine, worker } = await createReadyEngine();
    const first = engine.analyze(START_FEN, { depth: 20 });
    await flush();
    const second = engine.analyze(START_FEN, { depth: 8 });
    await flush();

    engine.stop();
    const secondResult = await second;
    expect(secondResult.cancelled).toBe(true);
    worker.emitLine("bestmove e2e4");
    const firstResult = await first;
    expect(firstResult.cancelled).toBe(true);
    expect(engine.getStatus()).toBe("ready");
    engine.dispose();
  });

  it("handles structured worker bootstrap errors emitted by the wrapper", async () => {
    const { engine, workers, worker } = await createReadyEngine();
    const promise = engine.analyze(START_FEN, { depth: 10 });
    await flush();
    worker.onmessage?.({
      data: {
        __chesslyteEngineError: true,
        message: "Stockfish WASM failed to load (HTTP 404).",
      },
    } as MessageEvent);
    await expect(promise).rejects.toThrow(/HTTP 404/i);
    expect(engine.getStatus()).toBe("error");
    expect(engine.getState().error).toContain("HTTP 404");
    expect(worker.terminated).toBe(true);
    workers.length = 0;
    engine.dispose();
  });

  it("rejects analysis and enters error state on worker errors, then recovers", async () => {
    const { engine, workers, worker } = await createReadyEngine();
    const promise = engine.analyze(START_FEN, { depth: 10 });
    await flush();
    worker.emitError("wasm exploded");
    await expect(promise).rejects.toBeInstanceOf(EngineError);
    expect(engine.getStatus()).toBe("error");
    expect(worker.terminated).toBe(true);

    const retry = engine.init();
    expect(workers).toHaveLength(2);
    await completeHandshake(workers[1]);
    await expect(retry).resolves.toMatchObject({
      name: "Stockfish 19 Lite WASM",
    });
    expect(engine.getStatus()).toBe("ready");
    engine.dispose();
  });

  it("times out a search that does not respond to stop", async () => {
    const { engine, worker } = await createReadyEngine({ stopTimeoutMs: 20 });
    const promise = engine.analyze(START_FEN, { depth: 20 });
    await flush();
    engine.stop();
    await expect(promise).rejects.toThrow(/stop in time/i);
    expect(engine.getStatus()).toBe("error");
    expect(worker.terminated).toBe(true);
  });

  it("resolves active searches as cancelled on dispose", async () => {
    const { engine, worker } = await createReadyEngine();
    const promise = engine.analyze(START_FEN, { depth: 10 });
    await flush();
    engine.dispose();
    const result = await promise;
    expect(result.cancelled).toBe(true);
    expect(worker.terminated).toBe(true);
    expect(engine.getStatus()).toBe("idle");
  });
});
