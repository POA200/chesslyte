import { Chess } from "chess.js";
import type { EngineScore } from "@/modules/engine/types";
import type {
  AiContext,
  AiEngineContext,
  AiEngineLine,
  AiExplanationStyle,
  AiLessonContext,
  AiPuzzleContext,
  AiTask,
} from "./types";

export const AI_CONTEXT_MAX_CHARS = 12_000;
export const AI_MESSAGE_MAX_CHARS = 2_000;
export const AI_MAX_MOVE_HISTORY = 80;
export const AI_MAX_PREVIOUS_MISTAKES = 6;
export const AI_MAX_LESSON_POINTS = 6;

function cleanString(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const normalized = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!normalized) return null;
  return normalized.slice(0, maxLength);
}

export function isValidFen(fen: string): boolean {
  try {
    const chess = new Chess(fen);
    return chess.fen() === fen.trim();
  } catch {
    return false;
  }
}

export function normalizeChessContext(raw: unknown): {
  context: Omit<AiContext, "engine" | "review" | "recommendations">;
  notes: string[];
} {
  const notes: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { context: {}, notes };
  }
  const source = raw as Record<string, unknown>;
  const context: Omit<AiContext, "engine" | "review" | "recommendations"> = {};

  if (typeof source.fen === "string") {
    const fen = cleanString(source.fen, 120);
    if (fen && isValidFen(fen)) context.fen = fen;
    else if (fen) notes.push("Invalid FEN was omitted.");
  }

  if (typeof source.pgn === "string") {
    const rawPgn = source.pgn.trim();
    if (rawPgn) {
      try {
        const chess = new Chess();
        chess.loadPgn(rawPgn.slice(0, 20_000), { strict: false });
        context.pgn = rawPgn.slice(0, 8_000);
        if (!context.fen) {
          const fen = chess.fen();
          if (isValidFen(fen)) context.fen = fen;
        }
      } catch {
        notes.push("Invalid PGN was omitted.");
      }
    }
  }

  if (Array.isArray(source.moves)) {
    const moves = source.moves
      .map((move) => cleanString(move, 12))
      .filter((move): move is string => Boolean(move))
      .slice(0, AI_MAX_MOVE_HISTORY);
    if (moves.length > 0) context.moves = moves;
  }

  if (typeof source.selectedMove === "string") {
    const move = cleanString(source.selectedMove, 12);
    if (move) context.selectedMove = move;
  }

  if (typeof source.openingName === "string") {
    const openingName = cleanString(source.openingName, 120);
    if (openingName) context.openingName = openingName;
  }

  if (typeof source.userLevel === "string") {
    notes.push("Client-supplied user level was ignored.");
  }

  if (source.lesson && typeof source.lesson === "object" && !Array.isArray(source.lesson)) {
    const rawLesson = source.lesson as Record<string, unknown>;
    const title = cleanString(rawLesson.title, 160);
    if (title) {
      const lesson: AiLessonContext = { title };
      const summary = cleanString(rawLesson.summary, 600);
      if (summary) lesson.summary = summary;
      const category = cleanString(rawLesson.category, 80);
      if (category) lesson.category = category;
      if (Array.isArray(rawLesson.keyPoints)) {
        const keyPoints = rawLesson.keyPoints
          .map((point) => cleanString(point, 220))
          .filter((point): point is string => Boolean(point))
          .slice(0, AI_MAX_LESSON_POINTS);
        if (keyPoints.length > 0) lesson.keyPoints = keyPoints;
      }
      context.lesson = lesson;
    }
  }

  if (source.puzzle && typeof source.puzzle === "object" && !Array.isArray(source.puzzle)) {
    const rawPuzzle = source.puzzle as Record<string, unknown>;
    const puzzle: AiPuzzleContext = {};
    const objective = cleanString(rawPuzzle.objective, 240);
    if (objective) puzzle.objective = objective;
    const theme = cleanString(rawPuzzle.theme, 80);
    if (theme) puzzle.theme = theme;
    if (Object.keys(puzzle).length > 0) context.puzzle = puzzle;
  }

  if (Array.isArray(source.previousMistakes)) {
    if (source.previousMistakes.length > 0) {
      notes.push("Client-supplied previous mistakes were ignored.");
    }
  }

  return { context, notes };
}

function cleanEngineScore(raw: unknown): EngineScore | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const score = raw as Record<string, unknown>;
  if (score.type === "cp" && typeof score.value === "number" && Number.isFinite(score.value)) {
    return { type: "cp", value: Math.round(Math.max(-100_000, Math.min(100_000, score.value))) };
  }
  if (score.type === "mate" && typeof score.value === "number" && Number.isFinite(score.value)) {
    return { type: "mate", value: Math.round(Math.max(-100, Math.min(100, score.value))) };
  }
  return null;
}

function cleanMoveToken(raw: unknown, maxLength = 12): string | null {
  const value = cleanString(raw, maxLength);
  if (!value) return null;
  if (!/^[a-h1-8A-Za-z0-9+#=/-]+$/.test(value)) return null;
  return value;
}

function cleanUciMove(raw: unknown): string | null {
  const value = cleanString(raw, 8)?.toLowerCase();
  if (!value) return null;
  return /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(value) ? value : null;
}

function cleanEngineContext(raw: unknown, notes: string[]): AiEngineContext | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const source = raw as Record<string, unknown>;
  if (source.source !== "stockfish") return undefined;
  const fen = cleanString(source.fen, 120);
  if (!fen || !isValidFen(fen)) {
    notes.push("Invalid engine FEN was omitted.");
    return undefined;
  }
  const depth =
    typeof source.depth === "number" && Number.isFinite(source.depth)
      ? Math.max(0, Math.min(60, Math.round(source.depth)))
      : 0;
  const score = cleanEngineScore(source.score);
  const engine: AiEngineContext = {
    source: "stockfish",
    fen,
    depth,
    score,
  };
  const bestMove = cleanUciMove(source.bestMove);
  if (bestMove) engine.bestMove = bestMove;
  if (Array.isArray(source.pv)) {
    const pv = source.pv
      .map((move) => cleanUciMove(move))
      .filter((move): move is string => Boolean(move))
      .slice(0, 12);
    if (pv.length > 0) engine.pv = pv;
  }
  if (Array.isArray(source.pvSan)) {
    const pvSan = source.pvSan
      .map((move) => cleanMoveToken(move, 12))
      .filter((move): move is string => Boolean(move))
      .slice(0, 12);
    if (pvSan.length > 0) engine.pvSan = pvSan;
  }
  if (Array.isArray(source.lines)) {
    const lines: AiEngineLine[] = [];
    for (const rawLine of source.lines.slice(0, 4)) {
      if (!rawLine || typeof rawLine !== "object" || Array.isArray(rawLine)) continue;
      const line = rawLine as Record<string, unknown>;
      const pv = Array.isArray(line.pv)
        ? line.pv
            .map((move) => cleanUciMove(move))
            .filter((move): move is string => Boolean(move))
            .slice(0, 12)
        : [];
      const pvSan = Array.isArray(line.pvSan)
        ? line.pvSan
            .map((move) => cleanMoveToken(move, 12))
            .filter((move): move is string => Boolean(move))
            .slice(0, 12)
        : undefined;
      lines.push({
        multipv:
          typeof line.multipv === "number" && Number.isFinite(line.multipv)
            ? Math.max(1, Math.min(4, Math.round(line.multipv)))
            : 1,
        depth:
          typeof line.depth === "number" && Number.isFinite(line.depth)
            ? Math.max(0, Math.min(60, Math.round(line.depth)))
            : depth,
        score: cleanEngineScore(line.score),
        pv,
        ...(pvSan && pvSan.length > 0 ? { pvSan } : {}),
      });
    }
    if (lines.length > 0) engine.lines = lines;
  }
  return engine;
}

export function sanitizeAiContext(raw: unknown): {
  context: AiContext;
  notes: string[];
} {
  const normalized = normalizeChessContext(raw);
  const context: AiContext = { ...normalized.context };
  const notes = normalized.notes;
  const source =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;
  if (source) {
    const engine = cleanEngineContext(source.engine, notes);
    if (engine) {
      if (context.fen && context.fen !== engine.fen) {
        notes.push("Engine analysis for a different position was omitted.");
      } else {
        context.engine = engine;
        if (!context.fen) context.fen = engine.fen;
      }
    }
  }
  return { context, notes };
}

export function trimContextForTask(
  context: AiContext,
  task: AiTask,
): AiContext {
  const base: AiContext = {};
  const copyMoves = (limit: number) => {
    if (!context.moves?.length) return;
    base.moves = context.moves.slice(-limit);
  };
  const copyEngine = () => {
    if (context.engine) base.engine = context.engine;
  };
  const copyPgn = (limit = 5_000) => {
    if (context.pgn) base.pgn = context.pgn.slice(0, limit);
  };
  const copyUserLevel = () => {
    if (context.userLevel) base.userLevel = context.userLevel;
  };
  const copyMistakes = () => {
    if (context.previousMistakes) base.previousMistakes = context.previousMistakes;
  };

  switch (task) {
    case "explain-position":
      if (context.fen) base.fen = context.fen;
      copyMoves(20);
      if (context.openingName) base.openingName = context.openingName;
      copyEngine();
      copyUserLevel();
      break;
    case "explain-move":
      if (context.fen) base.fen = context.fen;
      if (context.selectedMove) base.selectedMove = context.selectedMove;
      copyMoves(14);
      copyEngine();
      if (context.lesson?.title) base.lesson = context.lesson;
      copyUserLevel();
      break;
    case "explain-variation":
      if (context.fen) base.fen = context.fen;
      copyPgn();
      copyMoves(60);
      copyEngine();
      copyUserLevel();
      break;
    case "explain-opening":
      if (context.openingName) base.openingName = context.openingName;
      copyMoves(24);
      if (context.lesson) base.lesson = context.lesson;
      copyPgn(2_500);
      copyUserLevel();
      break;
    case "explain-tactic":
      if (context.fen) base.fen = context.fen;
      if (context.selectedMove) base.selectedMove = context.selectedMove;
      copyMoves(16);
      if (context.puzzle) base.puzzle = context.puzzle;
      if (context.lesson) base.lesson = context.lesson;
      copyEngine();
      copyUserLevel();
      copyMistakes();
      break;
    case "explain-endgame":
      if (context.fen) base.fen = context.fen;
      copyMoves(24);
      copyEngine();
      if (context.lesson) base.lesson = context.lesson;
      copyUserLevel();
      break;
    case "training-recommendation":
      if (context.userLevel) base.userLevel = context.userLevel;
      if (context.previousMistakes) base.previousMistakes = context.previousMistakes;
      if (context.recommendations) base.recommendations = context.recommendations;
      break;
    case "review-game":
      if (context.review) base.review = context.review;
      if (context.pgn) base.pgn = context.pgn.slice(0, 8_000);
      if (context.openingName) base.openingName = context.openingName;
      break;
    case "chat":
    default:
      if (context.fen) base.fen = context.fen;
      if (context.selectedMove) base.selectedMove = context.selectedMove;
      if (context.openingName) base.openingName = context.openingName;
      copyMoves(12);
      if (context.lesson) base.lesson = context.lesson;
      if (context.puzzle) base.puzzle = context.puzzle;
      copyUserLevel();
      copyMistakes();
      copyEngine();
      break;
  }
  return base;
}

export function contextCharLength(context: AiContext): number {
  return JSON.stringify(context).length;
}

export function formatEngineScore(score: EngineScore | null): string {
  if (!score) return "no score";
  if (score.type === "mate") return `mate in ${Math.abs(score.value)} for ${score.value >= 0 ? "side to move" : "opponent"}`;
  return `${score.value >= 0 ? "+" : ""}${(score.value / 100).toFixed(2)}`;
}

export function formatContextForPrompt(context: AiContext): string {
  const sections: string[] = [];
  if (context.userLevel) sections.push(`User training level: ${context.userLevel}`);
  if (context.openingName) sections.push(`Opening: ${context.openingName}`);
  if (context.fen) sections.push(`Current FEN (verified): ${context.fen}`);
  if (context.selectedMove) sections.push(`Selected move: ${context.selectedMove}`);
  if (context.moves?.length) {
    sections.push(`Move history (verified SAN): ${context.moves.join(" ")}`);
  }
  if (context.pgn) {
    sections.push(`PGN (verified):\n${context.pgn}`);
  }
  if (context.lesson) {
    const lines = [`Lesson: ${context.lesson.title}`];
    if (context.lesson.category) lines.push(`Lesson category: ${context.lesson.category}`);
    if (context.lesson.summary) lines.push(`Lesson summary: ${context.lesson.summary}`);
    if (context.lesson.keyPoints?.length) {
      lines.push(`Lesson key points: ${context.lesson.keyPoints.join(" | ")}`);
    }
    sections.push(lines.join("\n"));
  }
  if (context.puzzle) {
    const lines = ["Puzzle context:"];
    if (context.puzzle.objective) lines.push(`Objective: ${context.puzzle.objective}`);
    if (context.puzzle.theme) lines.push(`Theme: ${context.puzzle.theme}`);
    sections.push(lines.join("\n"));
  }
  if (context.engine?.source === "stockfish") {
    const engine = context.engine;
    const lines = [
      "ENGINE ANALYSIS (genuine Stockfish output; the only engine data you may cite):",
      `Engine FEN: ${engine.fen}`,
      `Depth: ${engine.depth}`,
      `Primary score: ${formatEngineScore(engine.score)}`,
    ];
    if (engine.bestMove) lines.push(`Best move (UCI): ${engine.bestMove}`);
    if (engine.pvSan?.length) lines.push(`Principal variation (SAN): ${engine.pvSan.join(" ")}`);
    else if (engine.pv?.length) lines.push(`Principal variation (UCI): ${engine.pv.join(" ")}`);
    if (engine.lines?.length) {
      for (const line of engine.lines) {
        lines.push(
          `- line ${line.multipv} (depth ${line.depth}, ${formatEngineScore(line.score)}): ${
            (line.pvSan?.length ? line.pvSan : line.pv).join(" ") || "(no PV)"
          }`,
        );
      }
    }
    sections.push(lines.join("\n"));
  } else if (!context.review) {
    sections.push(
      "ENGINE ANALYSIS: none was provided. Do not claim Stockfish analyzed this position and do not state numeric engine evaluations.",
    );
  }
  if (context.previousMistakes?.length) {
    sections.push(`Recent training mistakes: ${context.previousMistakes.join("; ")}`);
  }
  if (context.recommendations) {
    const rec = context.recommendations;
    const lines = [
      "VERIFIED PERSONALIZED TRAINING DATA computed from the user's recorded activity:",
      `Level: ${rec.level} (${rec.levelReason})`,
      `Puzzle rating: ${rec.stats.puzzleRating}; puzzles solved ${rec.stats.puzzlesSolved}/${rec.stats.puzzlesAttempted}; lessons completed ${rec.stats.lessonsCompleted}; multiplayer games ${rec.stats.gamesPlayed}.`,
    ];
    if (rec.weakTacticalThemes.length > 0) {
      lines.push(
        `Weak tactical themes: ${rec.weakTacticalThemes
          .map((theme) => `${theme.label} (${theme.accuracy}% over ${theme.attempts} attempts)`)
          .join("; ")}`,
      );
    }
    if (rec.stats.styleProfile.length > 0) {
      lines.push(
        `Style assessment tendencies: ${rec.stats.styleProfile
          .map((item) => `${item.styleName} ${item.share}%`)
          .join(", ")}`,
      );
    }
    lines.push("Recommended activities:");
    for (const item of rec.recommendations) {
      lines.push(`- [${item.category}] ${item.title}: ${item.reason} (${item.href})`);
    }
    sections.push(lines.join("\n"));
  }
  if (context.review) {
    const review = context.review;
    const lines = [
      "VERIFIED GAME REVIEW DATA (Stockfish analysis performed by Chesslyte's server):",
      `Game: ${review.whiteName} vs ${review.blackName}; result ${review.result}; ${review.timeControl}; ${review.plies} plies.`,
      `Engine depth: ${review.depth}. Analyzed moments: ${review.analyzedMoments}. ${review.note}`,
    ];
    for (const moment of review.moments) {
      lines.push(
        `- Ply ${moment.ply} (move ${moment.moveNumber}, ${moment.color}): played ${moment.san} (${moment.uci}); best ${moment.bestMoveSan ?? moment.bestMoveUci ?? "unknown"}; eval before (White POV) ${moment.evalBeforeLabel}; eval after ${moment.evalAfterLabel}; centipawn loss ${moment.lossCp ?? "n/a"}; classification ${moment.classification}; PV ${moment.pvSan.join(" ") || "(none)"}`,
      );
    }
    sections.push(lines.join("\n"));
  }
  return sections.join("\n\n");
}

export function contextSummary(context: AiContext): {
  hasFen: boolean;
  hasPgn: boolean;
  hasEngine: boolean;
  openingName: string | null;
  lessonTitle: string | null;
  puzzleObjective: string | null;
  moveCount: number;
  selectedMove: string | null;
} {
  return {
    hasFen: Boolean(context.fen),
    hasPgn: Boolean(context.pgn),
    hasEngine: context.engine?.source === "stockfish",
    openingName: context.openingName ?? null,
    lessonTitle: context.lesson?.title ?? null,
    puzzleObjective: context.puzzle?.objective ?? null,
    moveCount: context.moves?.length ?? 0,
    selectedMove: context.selectedMove ?? null,
  };
}

export function normalizeExplanationStyle(value: unknown): AiExplanationStyle {
  return value === "ADVANCED" ? "ADVANCED" : "BEGINNER";
}

export function limitContextSize(
  context: AiContext,
  maxChars: number = AI_CONTEXT_MAX_CHARS,
): AiContext {
  const result: AiContext = { ...context };
  const size = () => JSON.stringify(result).length;
  if (size() <= maxChars) return result;

  if (result.pgn) {
    const overflow = size() - maxChars;
    const keep = Math.max(0, result.pgn.length - overflow - 64);
    if (keep > 200) result.pgn = result.pgn.slice(0, keep);
    else delete result.pgn;
  }
  if (size() <= maxChars) return result;

  if (result.review?.moments.length) {
    const allowed = Math.max(1, result.review.moments.length - 2);
    result.review = {
      ...result.review,
      moments: result.review.moments.slice(0, allowed),
    };
  }
  if (size() <= maxChars) return result;

  if (result.moves) {
    result.moves = result.moves.slice(-24);
  }
  if (size() <= maxChars) return result;

  if (result.lesson?.keyPoints) {
    result.lesson = { ...result.lesson };
    delete result.lesson.keyPoints;
  }
  if (size() <= maxChars) return result;

  if (result.recommendations) {
    result.recommendations = {
      ...result.recommendations,
      recommendations: result.recommendations.recommendations.slice(0, 4),
    };
  }
  if (size() <= maxChars) return result;

  delete result.pgn;
  delete result.lesson;
  delete result.puzzle;
  delete result.review;
  delete result.recommendations;
  return result;
}
