export type EngineStatus =
  | "idle"
  | "loading"
  | "ready"
  | "thinking"
  | "error";

export type EngineSide = "white" | "black";

export interface EngineScore {
  type: "cp" | "mate";
  /**
   * Centipawns for `cp`, or signed moves-to-mate for `mate`, from the
   * perspective of the side to move in the analyzed position.
   */
  value: number;
}

export interface EngineOption {
  name: string;
  type: string;
  defaultValue?: string;
  min?: number;
  max?: number;
  vars?: string[];
}

export interface EngineInfo {
  name: string;
  author?: string;
  options: EngineOption[];
}

export interface EngineLine {
  multipv: number;
  depth: number;
  seldepth: number | null;
  score: EngineScore;
  /** Principal variation in UCI notation. */
  pv: string[];
  nodes: number | null;
  nps: number | null;
  timeMs: number | null;
  hashfull: number | null;
  wdl?: { win: number; draw: number; loss: number };
}

export interface EngineSnapshot {
  fen: string;
  sideToMove: EngineSide;
  depth: number;
  seldepth: number | null;
  nodes: number | null;
  nps: number | null;
  timeMs: number | null;
  hashfull: number | null;
  lines: EngineLine[];
}

export interface EngineAnalysisResult extends EngineSnapshot {
  bestMove: string | null;
  ponder: string | null;
  /** True when the search was stopped before reaching its limit. */
  cancelled: boolean;
  /** True when the engine completed the requested search on its own. */
  completed: boolean;
  elapsedMs: number;
}

export interface EngineAnalyzeOptions {
  /** Search depth limit (plies). */
  depth?: number;
  /** Time limit in milliseconds. */
  movetimeMs?: number;
  /** Number of principal variations (1-5 is a sensible UI range). */
  multiPV?: number;
  /** Stockfish Skill Level (0-20). */
  skillLevel?: number;
  /**
   * Enables Stockfish's strength limiter (`UCI_LimitStrength`). When `false`
   * it forces limiting off even if `elo` is supplied; when omitted, limiting
   * is enabled automatically if `elo` is provided.
   */
  limitStrength?: boolean;
  /**
   * Target rating for Stockfish's strength limiter (clamped to the engine's
   * advertised `UCI_Elo` range, typically 1320-3190).
   */
  elo?: number;
  /** Restrict the search to these root moves (UCI notation). */
  searchMoves?: string[];
  signal?: AbortSignal;
  /** Called with throttled, incremental search results. */
  onUpdate?: (snapshot: EngineSnapshot) => void;
}
