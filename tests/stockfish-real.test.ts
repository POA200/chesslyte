import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";

interface NodeStockfish {
  listener: ((chunk: string) => void) | null;
  processCommand: (command: string) => void;
  terminate?: () => void;
}

const require = createRequire(import.meta.url);

function createEngine(): NodeStockfish {
  const enginePath = path.resolve(
    process.cwd(),
    "public/engine/stockfish-19-lite-single.js",
  );
  const factory = require(enginePath) as () => NodeStockfish;
  return factory();
}

function nextTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("bundled Stockfish 19 WASM engine", () => {
  it("speaks UCI and returns real position-dependent calculations", async () => {
    const engine = createEngine();
    const history: string[] = [];
    const waiters: Array<{
      predicate: (line: string) => boolean;
      resolve: (line: string) => void;
      reject: (error: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }> = [];

    engine.listener = (chunk) => {
      for (const rawLine of String(chunk).replace(/\r/g, "").split("\n")) {
        const line = rawLine.trim();
        if (!line) continue;
        history.push(line);
        for (let index = waiters.length - 1; index >= 0; index -= 1) {
          const waiter = waiters[index];
          if (waiter.predicate(line)) {
            clearTimeout(waiter.timer);
            waiters.splice(index, 1);
            waiter.resolve(line);
          }
        }
      }
    };

    const waitFor = (predicate: (line: string) => boolean, timeoutMs = 15000) =>
      new Promise<string>((resolve, reject) => {
        const existing = history.find(predicate);
        if (existing) {
          resolve(existing);
          return;
        }
        const timer = setTimeout(() => {
          reject(new Error("Timed out waiting for engine output"));
        }, timeoutMs);
        waiters.push({ predicate, resolve, reject, timer });
      });

    const send = async (command: string) => {
      await nextTick();
      engine.processCommand(command);
    };

    const analyze = async (fen: string, depth: number) => {
      const infoLines: string[] = [];
      const resultPromise = new Promise<string>((resolve, reject) => {
        const waiter = {
          predicate: (line: string) => {
            if (line.startsWith("info ")) infoLines.push(line);
            return line.startsWith("bestmove");
          },
          resolve,
          reject,
          timer: setTimeout(() => {
            reject(new Error("Timed out waiting for bestmove"));
          }, 15000),
        };
        waiters.push(waiter);
      });
      await send(`position fen ${fen}`);
      await send(`go depth ${depth}`);
      const bestLine = await resultPromise;
      return { bestLine, infoLines };
    };

    try {
      const uciPromise = waitFor((line) => line === "uciok");
      await send("uci");
      await uciPromise;
      expect(
        history.some((line) => line === "id name Stockfish 19 Lite WASM"),
      ).toBe(true);
      expect(
        history.some(
          (line) =>
            line.startsWith("option name MultiPV") &&
            line.includes("max 256"),
        ),
      ).toBe(true);
      expect(
        history.some((line) => line.startsWith("option name Skill Level")),
      ).toBe(true);

      const readyPromise = waitFor((line) => line === "readyok");
      await send("isready");
      await readyPromise;

      const startpos = await analyze(
        "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        8,
      );
      const startBest = startpos.bestLine.split(/\s+/)[1];
      expect(startBest).toMatch(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
      expect(startpos.infoLines.some((line) => /score (cp|mate)/.test(line))).toBe(
        true,
      );

      const winning = await analyze(
        "6k1/5pp1/7p/8/8/8/5PPP/R5K1 w - - 0 1",
        8,
      );
      const winningScoreLine = [...winning.infoLines]
        .reverse()
        .find((line) => line.includes(" pv ") && /score cp /.test(line));
      expect(winningScoreLine).toBeTruthy();
      const winningCp = Number(
        /score cp (-?\d+)/.exec(winningScoreLine ?? "")?.[1],
      );
      expect(winningCp).toBeGreaterThan(300);

      const losing = await analyze(
        "r5k1/5pp1/7p/8/8/8/5PPP/6K1 w - - 0 1",
        8,
      );
      const losingScoreLine = [...losing.infoLines]
        .reverse()
        .find((line) => line.includes(" pv ") && /score cp /.test(line));
      const losingCp = Number(
        /score cp (-?\d+)/.exec(losingScoreLine ?? "")?.[1],
      );
      expect(losingCp).toBeLessThan(-300);

      const mate = await analyze(
        "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
        5,
      );
      expect(mate.bestLine.split(/\s+/)[1]).toBe("d1d8");
      expect(mate.infoLines.some((line) => /score mate 1\b/.test(line))).toBe(
        true,
      );
      expect(mate.infoLines.some((line) => line.includes(" pv "))).toBe(true);
    } finally {
      try {
        engine.processCommand("quit");
      } catch {
        // Ignore shutdown errors.
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
      try {
        engine.terminate?.();
      } catch {
        // Ignore termination errors.
      }
    }
  }, 30000);
});
