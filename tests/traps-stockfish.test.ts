import { createRequire } from "node:module";
import path from "node:path";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { loadContentFromDisk } from "@/server/content/load-content";

interface NodeStockfish {
  listener: ((chunk: string) => void) | null;
  processCommand: (command: string) => void;
  terminate?: () => void;
}

const require = createRequire(import.meta.url);

interface Score {
  type: "cp" | "mate";
  value: number;
}

function createUciClient() {
  const engine = require(
    path.resolve(process.cwd(), "public/engine/stockfish-19-lite-single.js"),
  )() as NodeStockfish;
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
      const timer = setTimeout(
        () => reject(new Error("Timed out waiting for engine output")),
        timeoutMs,
      );
      waiters.push({ predicate, resolve, reject, timer });
    });
  const send = async (command: string) => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    engine.processCommand(command);
  };
  const analyze = async (fen: string, depth: number) => {
    history.length = 0;
    let score: Score | null = null;
    const promise = waitFor((line) => {
      if (line.startsWith("info ") && line.includes(" pv ")) {
        const match = /score (cp|mate) (-?\d+)/.exec(line);
        if (match) {
          score = {
            type: match[1] as "cp" | "mate",
            value: Number(match[2]),
          };
        }
      }
      return line.startsWith("bestmove");
    });
    await send(`position fen ${fen}`);
    await send(`go depth ${depth}`);
    const bestLine = await promise;
    return { score, bestMove: bestLine.split(/\s+/)[1] ?? null };
  };
  return { engine, send, waitFor, analyze };
}

function fromTrapPerspective(
  score: Score | null,
  sideToMove: "w" | "b",
  trapSide: "WHITE" | "BLACK",
): Score | null {
  if (!score) return null;
  const sign = (sideToMove === "w") === (trapSide === "WHITE") ? 1 : -1;
  return { type: score.type, value: score.value * sign };
}

function fromWhitePerspective(score: Score | null, sideToMove: "w" | "b"): Score | null {
  if (!score) return null;
  return {
    type: score.type,
    value: sideToMove === "w" ? score.value : -score.value,
  };
}

describe("opening traps verified with Stockfish 19", () => {
  it(
    "confirms mate lines and winning engine evaluations at the end of every trap, and safe defense lines are playable",
    async () => {
      const content = loadContentFromDisk();
      expect(content.traps.length).toBeGreaterThanOrEqual(12);
      const { engine, send, waitFor, analyze } = createUciClient();
      try {
        const uciDone = waitFor((line) => line === "uciok");
        await send("uci");
        await uciDone;
        const readyDone = waitFor((line) => line === "readyok");
        await send("isready");
        await readyDone;

        for (const trap of content.traps) {
          const chess = new Chess();
          for (const san of trap.moves) chess.move(san);
          const finalFen = chess.fen();
          if (chess.isCheckmate()) {
            expect(trap.moves[trap.moves.length - 1]?.endsWith("#"), trap.slug).toBe(true);
          } else {
            expect(chess.isGameOver(), trap.slug).toBe(false);
            const result = await analyze(finalFen, 10);
            const perspective = fromTrapPerspective(
              result.score,
              finalFen.split(" ")[1] as "w" | "b",
              trap.side,
            );
            expect(perspective, `${trap.slug} engine score`).not.toBeNull();
            const winning =
              perspective!.type === "mate"
                ? perspective!.value > 0
                : perspective!.value >= 120;
            expect(
              winning,
              `${trap.slug} should favour the trap side at the end (got ${JSON.stringify(perspective)})`,
            ).toBe(true);
          }

          // Defense line must be legal and playable for the defending side.
          const defense = new Chess();
          for (const san of trap.defenseMoves) defense.move(san);
          const defenseFen = defense.fen();
          expect(
            defense.isCheckmate(),
            `${trap.slug} defense should not be mated`,
          ).toBe(false);
          const defenseResult = await analyze(defenseFen, 8);
          const whiteScore = fromWhitePerspective(
            defenseResult.score,
            defenseFen.split(" ")[1] as "w" | "b",
          );
          expect(whiteScore, `${trap.slug} defense score`).not.toBeNull();
          const trapSideWhite = trap.side === "WHITE";
          const victimScore: Score = {
            type: whiteScore!.type,
            value: trapSideWhite ? -whiteScore!.value : whiteScore!.value,
          };
          const victimLosing =
            victimScore.type === "mate"
              ? victimScore.value < 0
              : victimScore.value < -350;
          expect(
            victimLosing,
            `${trap.slug} defensive continuation should remain playable for the defender (got ${JSON.stringify(victimScore)} from defender's perspective)`,
          ).toBe(false);
        }
      } finally {
        try {
          engine.processCommand("quit");
        } catch {
          // ignore
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
        try {
          engine.terminate?.();
        } catch {
          // ignore
        }
      }
    },
    60000,
  );
});
