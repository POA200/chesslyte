import { createRequire } from "node:module";
import path from "node:path";
import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { loadContentFromDisk } from "@/server/content/load-content";
import { exerciseUserColor } from "@/modules/academy/chess";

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

function fromWhitePerspective(score: Score | null, sideToMove: "w" | "b") {
  if (!score) return null;
  return {
    type: score.type,
    value: sideToMove === "w" ? score.value : -score.value,
  };
}

function fromUserPerspective(
  score: Score | null,
  sideToMove: "w" | "b",
  userColor: "w" | "b",
) {
  const white = fromWhitePerspective(score, sideToMove);
  if (!white) return null;
  return {
    type: white.type,
    value: userColor === "w" ? white.value : -white.value,
  };
}

describe("endgame drill positions verified with Stockfish 19", () => {
  it(
    "meets each drill's expected objective conditions and matches its user side",
    async () => {
      const content = loadContentFromDisk();
      const endgames = content.academyLessons.filter(
        (lesson) => lesson.track === "endgame",
      );
      expect(endgames).toHaveLength(27);

      const { engine, send, waitFor, analyze } = createUciClient();
      try {
        const uciDone = waitFor((line) => line === "uciok");
        await send("uci");
        await uciDone;
        const readyDone = waitFor((line) => line === "readyok");
        await send("isready");
        await readyDone;

        for (const lesson of endgames) {
          const exercise = lesson.exercise;
          expect(exercise.kind, lesson.slug).toBe("play-vs-engine");
          if (exercise.kind !== "play-vs-engine") continue;

          const chess = new Chess(exercise.fen);
          expect(chess.isGameOver(), `${lesson.slug} must start active`).toBe(false);
          const userColor = exerciseUserColor(exercise.fen, exercise.userSide);
          if (exercise.userSide) {
            expect(
              userColor === "w" ? "WHITE" : "BLACK",
              `${lesson.slug} user side`,
            ).toBe(exercise.userSide);
          }

          const result = await analyze(exercise.fen, 10);
          expect(result.bestMove, `${lesson.slug} best move`).not.toBeNull();
          expect(result.score, `${lesson.slug} score`).not.toBeNull();
          const sideToMove = exercise.fen.split(" ")[1] as "w" | "b";
          const userScore = fromUserPerspective(
            result.score,
            sideToMove,
            userColor,
          )!;
          const favorable =
            userScore.type === "mate"
              ? userScore.value > 0
              : userScore.value >= 150;
          const notLosing =
            userScore.type === "mate"
              ? userScore.value >= 0
              : userScore.value >= -150;

          if (
            exercise.objectiveType === "PROMOTION" ||
            exercise.objectiveType === "CHECKMATE"
          ) {
            expect(
              favorable,
              `${lesson.slug} (${exercise.objectiveType}) should be winning for ${exercise.userSide ?? "side to move"} (got ${JSON.stringify(userScore)})`,
            ).toBe(true);
          } else if (exercise.objectiveType === "DRAW") {
            expect(
              notLosing,
              `${lesson.slug} (DRAW) should not be losing for the user (got ${JSON.stringify(userScore)})`,
            ).toBe(true);
          }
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
