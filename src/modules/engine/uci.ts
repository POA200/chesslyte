import type { EngineOption, EngineScore } from "./types";

export interface ParsedInfo {
  depth?: number;
  seldepth?: number;
  multipv?: number;
  nodes?: number;
  nps?: number;
  hashfull?: number;
  timeMs?: number;
  score?: EngineScore & { bound?: "lowerbound" | "upperbound" };
  wdl?: { win: number; draw: number; loss: number };
  pv?: string[];
  currmove?: string;
  currmovenumber?: number;
  stringMessage?: string;
}

export interface ParsedBestMove {
  bestMove: string | null;
  ponder: string | null;
}

export type ParsedUciLine =
  | { kind: "info"; info: ParsedInfo }
  | { kind: "bestmove"; bestMove: ParsedBestMove }
  | { kind: "uciok" }
  | { kind: "readyok" }
  | { kind: "id"; name?: string; author?: string }
  | { kind: "option"; option: EngineOption }
  | { kind: "text"; text: string }
  | { kind: "other"; line: string };

function toInt(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

const UCI_MOVE_PATTERN = /^[a-h][1-8][a-h][1-8][qrbn]?$/i;

export function parseInfoLine(line: string): ParsedInfo | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("info")) return null;
  const tokens = trimmed.split(/\s+/);
  if (tokens[0] !== "info") return null;

  const info: ParsedInfo = {};
  let i = 1;

  while (i < tokens.length) {
    const token = tokens[i];

    switch (token) {
      case "string": {
        info.stringMessage = tokens.slice(i + 1).join(" ");
        i = tokens.length;
        break;
      }
      case "depth": {
        info.depth = toInt(tokens[i + 1]);
        i += 2;
        break;
      }
      case "seldepth": {
        info.seldepth = toInt(tokens[i + 1]);
        i += 2;
        break;
      }
      case "multipv": {
        info.multipv = toInt(tokens[i + 1]);
        i += 2;
        break;
      }
      case "nodes": {
        info.nodes = toInt(tokens[i + 1]);
        i += 2;
        break;
      }
      case "nps": {
        info.nps = toInt(tokens[i + 1]);
        i += 2;
        break;
      }
      case "hashfull": {
        info.hashfull = toInt(tokens[i + 1]);
        i += 2;
        break;
      }
      case "tbhits": {
        i += 2;
        break;
      }
      case "time": {
        info.timeMs = toInt(tokens[i + 1]);
        i += 2;
        break;
      }
      case "currmove": {
        info.currmove = tokens[i + 1];
        i += 2;
        break;
      }
      case "currmovenumber": {
        info.currmovenumber = toInt(tokens[i + 1]);
        i += 2;
        break;
      }
      case "score": {
        const scoreType = tokens[i + 1];
        const value = toInt(tokens[i + 2]);
        i += 3;
        let bound: "lowerbound" | "upperbound" | undefined;
        const boundToken = tokens[i];
        if (boundToken === "lowerbound" || boundToken === "upperbound") {
          bound = boundToken;
          i += 1;
        }
        if (
          (scoreType === "cp" || scoreType === "mate") &&
          value !== undefined
        ) {
          info.score = { type: scoreType, value, ...(bound ? { bound } : {}) };
        }
        break;
      }
      case "wdl": {
        const win = toInt(tokens[i + 1]);
        const draw = toInt(tokens[i + 2]);
        const loss = toInt(tokens[i + 3]);
        if (win !== undefined && draw !== undefined && loss !== undefined) {
          info.wdl = { win, draw, loss };
        }
        i += 4;
        break;
      }
      case "pv": {
        const rest = tokens.slice(i + 1);
        info.pv = rest.filter((move) => UCI_MOVE_PATTERN.test(move));
        i = tokens.length;
        break;
      }
      case "refutation":
      case "currline": {
        i = tokens.length;
        break;
      }
      default: {
        i += 1;
        break;
      }
    }
  }

  return info;
}

export function parseBestMoveLine(line: string): ParsedBestMove | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("bestmove")) return null;
  const tokens = trimmed.split(/\s+/);
  const rawBest = tokens[1];
  const bestMove =
    !rawBest || rawBest === "(none)" || rawBest === "0000"
      ? null
      : rawBest.toLowerCase();
  let ponder: string | null = null;
  const ponderIndex = tokens.indexOf("ponder");
  if (ponderIndex !== -1 && tokens[ponderIndex + 1]) {
    ponder = tokens[ponderIndex + 1].toLowerCase();
  }
  return { bestMove, ponder };
}

export function parseIdLine(
  line: string,
): { name?: string; author?: string } | null {
  const trimmed = line.trim();
  if (trimmed.startsWith("id name ")) {
    return { name: trimmed.slice("id name ".length).trim() };
  }
  if (trimmed.startsWith("id author ")) {
    return { author: trimmed.slice("id author ".length).trim() };
  }
  return null;
}

export function parseOptionLine(line: string): EngineOption | null {
  const trimmed = line.trim();
  const match = /^option name (.+?) type (\S+)(.*)$/.exec(trimmed);
  if (!match) return null;
  const [, name, type, restRaw] = match;
  const rest = restRaw.trim();

  let defaultValue: string | undefined;
  let min: number | undefined;
  let max: number | undefined;
  const vars: string[] = [];

  const tokens = rest ? rest.split(/\s+/) : [];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    if (token === "default") {
      i += 1;
      const valueParts: string[] = [];
      while (
        i < tokens.length &&
        tokens[i] !== "min" &&
        tokens[i] !== "max" &&
        tokens[i] !== "var"
      ) {
        valueParts.push(tokens[i]);
        i += 1;
      }
      defaultValue = valueParts.join(" ") || undefined;
    } else if (token === "min") {
      min = toInt(tokens[i + 1]);
      i += 2;
    } else if (token === "max") {
      max = toInt(tokens[i + 1]);
      i += 2;
    } else if (token === "var") {
      if (tokens[i + 1]) vars.push(tokens[i + 1]);
      i += 2;
    } else {
      i += 1;
    }
  }

  return {
    name: name.trim(),
    type,
    ...(defaultValue !== undefined ? { defaultValue } : {}),
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
    ...(vars.length > 0 ? { vars } : {}),
  };
}

export function parseUciLine(rawLine: string): ParsedUciLine | null {
  const line = rawLine.trim();
  if (!line) return null;

  if (line === "uciok") return { kind: "uciok" };
  if (line === "readyok") return { kind: "readyok" };
  if (line.startsWith("bestmove")) {
    const bestMove = parseBestMoveLine(line);
    return bestMove ? { kind: "bestmove", bestMove } : null;
  }
  if (line.startsWith("info")) {
    const info = parseInfoLine(line);
    return info ? { kind: "info", info } : null;
  }
  if (line.startsWith("id ")) {
    const id = parseIdLine(line);
    return id ? { kind: "id", ...id } : { kind: "other", line };
  }
  if (line.startsWith("option ")) {
    const option = parseOptionLine(line);
    return option ? { kind: "option", option } : { kind: "other", line };
  }
  if (line.startsWith("Stockfish")) {
    return { kind: "text", text: line };
  }
  return { kind: "other", line };
}

/**
 * Splits a Worker message chunk into individual UCI lines. Some engine builds
 * batch multiple output lines into one message.
 */
export function splitUciChunk(chunk: string): string[] {
  return chunk
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}
