import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import http from "node:http";
import {
  AI_CONTEXT_MAX_CHARS,
  formatContextForPrompt,
  formatEngineScore,
  isValidFen,
  limitContextSize,
  sanitizeAiContext,
  trimContextForTask,
} from "@/modules/ai-assistant/context";
import { findInvalidFens, sanitizeAssistantContent } from "@/modules/ai-assistant/claims";
import type { AiContext } from "@/modules/ai-assistant/types";
import {
  buildReviewUserPrompt,
  buildSystemPrompt,
  buildTrainingRecommendationPrompt,
} from "@/modules/ai-assistant/prompts";
import { getAiConfig } from "@/server/ai/config";
import { createOpenCodeProvider, AiProviderError } from "@/server/ai/opencode-provider";
import {
  analyzePositionOnServer,
  resetServerEngine,
} from "@/server/ai/stockfish-server";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const MATE_IN_ONE_FEN = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1";
const INVALID_FEN = "8/8/8/8/8/8/8/8 w - - 0 1";

afterAll(() => {
  resetServerEngine();
});

describe("AI configuration defaults", () => {
  const originalKey = process.env.OPENCODE_API_KEY;
  const originalEnabled = process.env.AI_ASSISTANT_ENABLED;

  afterEach(() => {
    if (originalKey === undefined) delete process.env.OPENCODE_API_KEY;
    else process.env.OPENCODE_API_KEY = originalKey;
    if (originalEnabled === undefined) delete process.env.AI_ASSISTANT_ENABLED;
    else process.env.AI_ASSISTANT_ENABLED = originalEnabled;
  });

  it("keeps AI off by default even when an API key is present", () => {
    process.env.OPENCODE_API_KEY = "oc_sk_test_key";
    delete process.env.AI_ASSISTANT_ENABLED;
    const config = getAiConfig();
    expect(config.globallyEnabled).toBe(false);
    expect(config.configured).toBe(false);
    expect(config.config).toBeNull();

    process.env.AI_ASSISTANT_ENABLED = "false";
    expect(getAiConfig().configured).toBe(false);
  });

  it("only enables AI when AI_ASSISTANT_ENABLED is explicitly true", () => {
    process.env.OPENCODE_API_KEY = "oc_sk_test_key";
    process.env.AI_ASSISTANT_ENABLED = "true";
    const config = getAiConfig();
    expect(config.globallyEnabled).toBe(true);
    expect(config.configured).toBe(true);
    expect(config.config?.apiKey).toBe("oc_sk_test_key");

    process.env.OPENCODE_API_KEY = "";
    expect(getAiConfig().configured).toBe(false);
  });
});

describe("AI context validation", () => {
  it("validates FEN and PGN and derives a verified FEN from PGN", () => {
    expect(isValidFen(START_FEN)).toBe(true);
    expect(isValidFen(INVALID_FEN)).toBe(false);

    const result = sanitizeAiContext({
      fen: INVALID_FEN,
      pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6",
      moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"],
      selectedMove: "Bb5",
      openingName: "  Ruy   Lopez  ",
      lesson: {
        title: "Italian Game",
        summary: "A classic opening lesson.",
        keyPoints: ["Control the centre", "Develop quickly"],
      },
      puzzle: { objective: "Find mate in 1", theme: "Mate in 1" },
      engine: {
        source: "stockfish",
        fen: START_FEN,
        depth: 12,
        score: { type: "cp", value: 34 },
        bestMove: "e2e4",
      },
    });
    expect(result.notes).toContain("Invalid FEN was omitted.");
    // The engine analysis was for a different FEN than the supplied PGN position.
    expect(result.notes.some((note) => note.includes("different position"))).toBe(true);
    expect(result.context.fen).not.toBe(INVALID_FEN);
    expect(result.context.pgn).toContain("Bb5");
    expect(result.context.openingName).toBe("Ruy Lopez");
    expect(result.context.engine).toBeUndefined();
    expect(result.context.lesson?.title).toBe("Italian Game");
    expect(result.context.puzzle?.objective).toBe("Find mate in 1");
    // Client-supplied identity fields are never trusted.
    expect((result.context as Record<string, unknown>).userLevel).toBeUndefined();
    expect((result.context as Record<string, unknown>).previousMistakes).toBeUndefined();
  });

  it("drops invalid PGN, invalid engine data, and unsafe move tokens", () => {
    expect(sanitizeAiContext({ pgn: "1. e4 e5 2. Ke9" }).notes).toContain(
      "Invalid PGN was omitted.",
    );
    const engineMismatch = sanitizeAiContext({
      fen: START_FEN,
      engine: {
        source: "not-stockfish",
        fen: START_FEN,
        depth: 99,
        score: { type: "cp", value: 1 },
      },
    });
    expect(engineMismatch.context.engine).toBeUndefined();

    const engine = sanitizeAiContext({
      fen: START_FEN,
      engine: {
        source: "stockfish",
        fen: START_FEN,
        depth: 12,
        score: { type: "cp", value: 35 },
        bestMove: "e2e4",
        pv: ["e2e4", "e7e5", "BAD"],
        lines: [{ multipv: 1, depth: 12, score: { type: "cp", value: 35 }, pv: ["e2e4", "e7e5"] }],
      },
    });
    expect(engine.context.engine?.pv).toEqual(["e2e4", "e7e5"]);
    expect(engine.context.engine?.bestMove).toBe("e2e4");
  });

  it("sends only task-relevant context fields", () => {
    const full = {
      fen: START_FEN,
      pgn: "1. e4 e5",
      moves: ["e4", "e5"],
      selectedMove: "e5",
      openingName: "Open Game",
      lesson: { title: "Opening principles", summary: "Develop pieces." },
      puzzle: { objective: "Win material", theme: "Fork" },
      engine: {
        source: "stockfish" as const,
        fen: START_FEN,
        depth: 10,
        score: { type: "cp" as const, value: 20 },
      },
      previousMistakes: ["Missed pin"],
      userLevel: "BEGINNER",
    };
    const opening = trimContextForTask(full, "explain-opening");
    expect(opening.openingName).toBe("Open Game");
    expect(opening.fen).toBeUndefined();
    expect(opening.engine).toBeUndefined();
    expect(opening.puzzle).toBeUndefined();
    expect(opening.userLevel).toBe("BEGINNER");

    const move = trimContextForTask(full, "explain-move");
    expect(move.fen).toBe(START_FEN);
    expect(move.selectedMove).toBe("e5");
    expect(move.engine).toBeDefined();
    expect(move.openingName).toBeUndefined();
    expect(move.userLevel).toBe("BEGINNER");
    expect(move.previousMistakes).toBeUndefined();

    const training = trimContextForTask(full, "training-recommendation");
    expect(training.fen).toBeUndefined();
    expect(training.engine).toBeUndefined();
    expect(training.userLevel).toBe("BEGINNER");
    expect(training.previousMistakes).toEqual(["Missed pin"]);

    const limited = limitContextSize(
      { ...full, pgn: "x".repeat(30_000) },
      AI_CONTEXT_MAX_CHARS,
    );
    expect(JSON.stringify(limited).length).toBeLessThanOrEqual(AI_CONTEXT_MAX_CHARS);
  });

  it("formats verified context clearly and flags missing engine data", () => {
    const text = formatContextForPrompt({
      fen: START_FEN,
      selectedMove: "e4",
      engine: {
        source: "stockfish",
        fen: START_FEN,
        depth: 14,
        score: { type: "cp", value: 32 },
        pvSan: ["e4", "e5"],
      },
    });
    expect(text).toContain(`Current FEN (verified): ${START_FEN}`);
    expect(text).toContain("genuine Stockfish output");
    expect(text).toContain("+0.32");
    expect(formatEngineScore({ type: "mate", value: 3 })).toContain("mate in 3");

    const withoutEngine = formatContextForPrompt({ fen: START_FEN });
    expect(withoutEngine).toContain("Do not claim Stockfish analyzed this position");
  });
});

describe("AI claims sanitizer and prompts", () => {
  it("removes invalid FENs while preserving valid ones", () => {
    const content = `Position ${START_FEN} is legal but ${INVALID_FEN} is not.`;
    expect(findInvalidFens(content)).toEqual([INVALID_FEN]);
    const sanitized = sanitizeAssistantContent(content, {});
    expect(sanitized.content).toContain(START_FEN);
    expect(sanitized.content).not.toContain(INVALID_FEN);
    expect(sanitized.content).toContain("[unverified FEN removed]");
  });

  it("removes Stockfish claims when no engine data was supplied", () => {
    const content = "Stockfish says this is winning. Develop your pieces first.";
    const withoutEngine = sanitizeAssistantContent(content, {});
    expect(withoutEngine.content).not.toMatch(/\bstockfish\b/i);
    expect(withoutEngine.content).toContain("Develop your pieces first.");
    expect(withoutEngine.notes.join(" ")).toContain("Removed Stockfish claims");

    const withEngine = sanitizeAssistantContent(content, {
      engine: {
        source: "stockfish",
        fen: START_FEN,
        depth: 10,
        score: { type: "cp", value: 50 },
      },
    });
    expect(withEngine.content).toBe(content);
  });

  it("keeps verified review Stockfish data and markdown structure intact", () => {
    const reviewContext: AiContext = {
      review: {
        whiteName: "A",
        blackName: "B",
        result: "0-1",
        timeControl: "5+0 Blitz",
        plies: 4,
        analyzedMoments: 1,
        depth: 8,
        note: "Stockfish analyzed every ply of this game.",
        moments: [
          {
            ply: 3,
            moveNumber: 2,
            color: "white",
            san: "g4",
            uci: "g2g4",
            bestMoveUci: "e2e4",
            bestMoveSan: "e4",
            depth: 8,
            evalBeforeWhite: -65,
            evalAfterWhite: -2000,
            evalBeforeLabel: "-0.65",
            evalAfterLabel: "mate for black in 1",
            lossCp: 2000,
            classification: "blunder",
            pvSan: ["e4"],
          },
        ],
      },
    };
    const content =
      "## Opening summary\n\nStockfish found one decisive moment.\n\n## Mistakes\n\nThe engine flagged move 2.";
    const verified = sanitizeAssistantContent(content, reviewContext);
    expect(verified.content).toBe(content);
    expect(verified.notes).toEqual([]);

    const prompt = formatContextForPrompt(reviewContext);
    expect(prompt).toContain("VERIFIED GAME REVIEW DATA");
    expect(prompt).not.toContain("Do not claim Stockfish analyzed this position");

    const unverified = sanitizeAssistantContent(
      "## Opening summary\n\nStockfish says White is winning.\n\n## Plan\n\nDevelop pieces.",
      {},
    );
    expect(unverified.content).not.toMatch(/\bstockfish\b/i);
    expect(unverified.content).toContain("## Plan\n\nDevelop pieces.");
  });

  it("builds beginner and advanced prompts with strict grounding rules", () => {
    const beginner = buildSystemPrompt({
      style: "BEGINNER",
      task: "explain-position",
      context: { fen: START_FEN },
    });
    const advanced = buildSystemPrompt({
      style: "ADVANCED",
      task: "explain-position",
      context: {
        fen: START_FEN,
        engine: {
          source: "stockfish",
          fen: START_FEN,
          depth: 12,
          score: { type: "cp", value: 25 },
          bestMove: "e2e4",
        },
      },
    });
    expect(beginner).toContain("Write for a beginner");
    expect(beginner).toContain("Do not claim Stockfish analyzed this position");
    expect(advanced).toContain("Write for an advanced player");
    expect(advanced).toContain("genuine Stockfish output");
    expect(advanced).toContain("e2e4");
    expect(buildReviewUserPrompt({ whiteName: "A", blackName: "B", result: "1-0" })).toContain(
      "A vs B",
    );
    expect(buildSystemPrompt({ style: "BEGINNER", task: "review-game", context: {} })).toContain(
      "## Opening summary",
    );
    expect(buildTrainingRecommendationPrompt()).toContain("What should I work on today");
  });
});

describe("OpenCode provider integration", () => {
  async function withServer(
    handler: (req: http.IncomingMessage, body: string, res: http.ServerResponse) => void,
    run: (baseUrl: string) => Promise<void>,
  ) {
    const server = http.createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => {
        body += String(chunk);
      });
      req.on("end", () => handler(req, body, res));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No port");
    try {
      await run(`http://127.0.0.1:${address.port}`);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  const baseConfig = (baseUrl: string) => ({
    provider: "opencode" as const,
    apiKey: "oc_sk_test_secret",
    baseUrl,
    model: "gpt-5.4-mini",
    timeoutMs: 5_000,
  });

  it("sends documented OpenCode chat-completions requests and parses the response", async () => {
    let received:
      | {
          url?: string;
          method?: string;
          authorization?: string;
          session?: string;
          contentType?: string;
          body?: Record<string, unknown>;
        }
      | undefined;
    await withServer(
      (req, body, res) => {
        received = {
          url: req.url,
          method: req.method,
          authorization: req.headers.authorization,
          session: req.headers["x-opencode-session"] as string | undefined,
          contentType: req.headers["content-type"],
          body: JSON.parse(body) as Record<string, unknown>,
        };
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            model: "gpt-5.4-mini",
            choices: [
              {
                message: { role: "assistant", content: "Develop with Nf3." },
                finish_reason: "stop",
              },
            ],
            usage: { prompt_tokens: 120, completion_tokens: 24 },
          }),
        );
      },
      async (baseUrl) => {
        const provider = createOpenCodeProvider(baseConfig(baseUrl));
        const result = await provider.chat({
          messages: [{ role: "user", content: "Explain this position." }],
          model: "gpt-5.4-mini",
          sessionId: "ses_test123",
          maxTokens: 500,
          temperature: 0.25,
          timeoutMs: 5_000,
        });
        expect(result).toEqual({
          content: "Develop with Nf3.",
          model: "gpt-5.4-mini",
          inputTokens: 120,
          outputTokens: 24,
          finishReason: "stop",
        });
      },
    );
    expect(received?.url).toBe("/openai/v1/chat/completions");
    expect(received?.method).toBe("POST");
    expect(received?.authorization).toBe("Bearer oc_sk_test_secret");
    expect(received?.session).toBe("ses_test123");
    expect(received?.contentType).toContain("application/json");
    expect(received?.body).toMatchObject({
      model: "gpt-5.4-mini",
      stream: false,
      max_tokens: 500,
      messages: [{ role: "user", content: "Explain this position." }],
    });
  });

  it("supports a base URL that already includes /openai/v1", async () => {
    let path: string | undefined;
    await withServer(
      (req, _body, res) => {
        path = req.url;
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            choices: [{ message: { content: "ok" } }],
          }),
        );
      },
      async (baseUrl) => {
        const provider = createOpenCodeProvider({
          ...baseConfig(`${baseUrl}/openai/v1`),
        });
        const result = await provider.chat({
          messages: [{ role: "user", content: "hi" }],
          model: "gpt-5.4-mini",
          sessionId: "ses_1",
          maxTokens: 100,
          timeoutMs: 3_000,
        });
        expect(result.content).toBe("ok");
      },
    );
    expect(path).toBe("/openai/v1/chat/completions");
  });

  it("maps upstream errors to safe typed errors without leaking the API key", async () => {
    await withServer(
      (_req, _body, res) => {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "invalid api key oc_sk_test_secret" }));
      },
      async (baseUrl) => {
        const provider = createOpenCodeProvider(baseConfig(baseUrl));
        await expect(
          provider.chat({
            messages: [{ role: "user", content: "hi" }],
            model: "gpt-5.4-mini",
            sessionId: "ses_1",
            maxTokens: 100,
            timeoutMs: 3_000,
          }),
        ).rejects.toMatchObject({ code: "upstream", status: 401 });
        try {
          await provider.chat({
            messages: [{ role: "user", content: "hi" }],
            model: "gpt-5.4-mini",
            sessionId: "ses_1",
            maxTokens: 100,
            timeoutMs: 3_000,
          });
        } catch (error) {
          expect(error).toBeInstanceOf(AiProviderError);
          expect(String((error as Error).message)).not.toContain("oc_sk_test_secret");
        }
      },
    );

    await withServer(
      (_req, _body, res) => {
        res.writeHead(429, { "Content-Type": "application/json" });
        res.end("{}");
      },
      async (baseUrl) => {
        const provider = createOpenCodeProvider(baseConfig(baseUrl));
        await expect(
          provider.chat({
            messages: [{ role: "user", content: "hi" }],
            model: "gpt-5.4-mini",
            sessionId: "ses_1",
            maxTokens: 100,
            timeoutMs: 3_000,
          }),
        ).rejects.toMatchObject({ code: "rate_limited" });
      },
    );
  });

  it("times out stalled requests and rejects empty responses", async () => {
    await withServer(
      (_req, _body, res) => {
        setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ choices: [] }));
          }
        }, 2_000);
      },
      async (baseUrl) => {
        const provider = createOpenCodeProvider(baseConfig(baseUrl));
        await expect(
          provider.chat({
            messages: [{ role: "user", content: "hi" }],
            model: "gpt-5.4-mini",
            sessionId: "ses_1",
            maxTokens: 100,
            timeoutMs: 80,
          }),
        ).rejects.toMatchObject({ code: "timeout" });
      },
    );

    await withServer(
      (_req, _body, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ choices: [{ message: { content: "   " } }] }));
      },
      async (baseUrl) => {
        const provider = createOpenCodeProvider(baseConfig(baseUrl));
        await expect(
          provider.chat({
            messages: [{ role: "user", content: "hi" }],
            model: "gpt-5.4-mini",
            sessionId: "ses_1",
            maxTokens: 100,
            timeoutMs: 3_000,
          }),
        ).rejects.toMatchObject({ code: "invalid_response" });
      },
    );
  });
});

describe("server-side Stockfish analysis", () => {
  it("returns genuine position-dependent Stockfish calculations", async () => {
    const fetchBefore = globalThis.fetch;
    expect(typeof fetchBefore).toBe("function");
    const start = await analyzePositionOnServer(START_FEN, { depth: 8 });
    expect(globalThis.fetch).toBe(fetchBefore);
    expect(start.bestMove).toMatch(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
    expect(start.lines.length).toBeGreaterThan(0);
    expect(start.reachedDepth).toBeGreaterThanOrEqual(1);
    expect(start.pvSan.length).toBeGreaterThan(0);

    const mate = await analyzePositionOnServer(MATE_IN_ONE_FEN, { depth: 6 });
    expect(mate.score?.type).toBe("mate");
    expect(mate.bestMoveSan).toMatch(/^Ra8#?$/);
    expect(mate.pvSan[0]).toContain("Ra8");
  }, 30_000);
});
