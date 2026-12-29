"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  StockfishEngine as StockfishEngineType,
  EngineState,
} from "@/modules/engine/stockfish-client";
import type {
  EngineAnalyzeOptions,
  EngineAnalysisResult,
  EngineInfo,
  EngineStatus,
} from "@/modules/engine/types";

type StockfishModule = typeof import("@/modules/engine/stockfish-client");

const INITIAL_STATE: EngineState = {
  status: "idle",
  info: null,
  error: null,
};

function cancelledResult(fen: string): EngineAnalysisResult {
  const normalized = fen.trim();
  const sideToMove =
    normalized.split(/\s+/)[1] === "b" ? "black" : "white";
  return {
    fen: normalized,
    sideToMove,
    depth: 0,
    seldepth: null,
    nodes: null,
    nps: null,
    timeMs: null,
    hashfull: null,
    lines: [],
    bestMove: null,
    ponder: null,
    cancelled: true,
    completed: false,
    elapsedMs: 0,
  };
}

export interface UseStockfishResult {
  status: EngineStatus;
  info: EngineInfo | null;
  error: string | null;
  init: () => Promise<void>;
  retry: () => Promise<void>;
  stop: () => void;
  analyze: (
    fen: string,
    options?: EngineAnalyzeOptions,
  ) => Promise<EngineAnalysisResult>;
}

export interface UseStockfishOptions {
  /** Start loading and initializing the engine after mount. */
  autoInit?: boolean;
}

/**
 * React binding for the shared Stockfish client. The engine module (and its
 * Worker) is loaded lazily via dynamic import the first time it is needed.
 */
export function useStockfish(
  options: UseStockfishOptions = {},
): UseStockfishResult {
  const { autoInit = true } = options;
  const [state, setState] = useState<EngineState>(INITIAL_STATE);

  const engineRef = useRef<StockfishEngineType | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const releaseRef = useRef<(() => void) | null>(null);
  const mountedRef = useRef(true);
  const generationRef = useRef(0);

  const attach = useCallback((mod: StockfishModule): StockfishEngineType => {
    if (engineRef.current) return engineRef.current;
    const engine = mod.acquireSharedEngine();
    engineRef.current = engine;
    releaseRef.current = () => mod.releaseSharedEngine();
    unsubscribeRef.current = engine.subscribe((next) => {
      if (mountedRef.current) setState(next);
    });
    setState(engine.getState());
    return engine;
  }, []);

  const init = useCallback(async (): Promise<void> => {
    const generation = generationRef.current;
    setState((previous) =>
      previous.status === "idle" || previous.status === "error"
        ? { status: "loading", info: previous.info, error: null }
        : previous,
    );
    try {
      let engine = engineRef.current;
      if (!engine) {
        const mod = await import("@/modules/engine/stockfish-client");
        if (!mountedRef.current || generationRef.current !== generation) {
          return;
        }
        engine = attach(mod);
      }
      await engine.init();
    } catch (error) {
      if (mountedRef.current && generationRef.current === generation) {
        setState((previous) => ({
          ...previous,
          status: "error",
          error:
            error instanceof Error
              ? error.message
              : "Could not start the Stockfish engine.",
        }));
      }
    }
  }, [attach]);

  const analyze = useCallback(
    async (
      fen: string,
      analyzeOptions: EngineAnalyzeOptions = {},
    ): Promise<EngineAnalysisResult> => {
      const generation = generationRef.current;
      let engine = engineRef.current;
      if (!engine) {
        const mod = await import("@/modules/engine/stockfish-client");
        if (!mountedRef.current || generationRef.current !== generation) {
          return cancelledResult(fen);
        }
        engine = attach(mod);
      }
      return engine.analyze(fen, analyzeOptions);
    },
    [attach],
  );

  const stop = useCallback(() => {
    engineRef.current?.stop();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    generationRef.current += 1;
    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      engineRef.current?.stop();
      unsubscribeRef.current?.();
      unsubscribeRef.current = null;
      const release = releaseRef.current;
      releaseRef.current = null;
      engineRef.current = null;
      release?.();
    };
  }, []);

  useEffect(() => {
    if (!autoInit) return;
    void init();
  }, [autoInit, init]);

  return {
    status: state.status,
    info: state.info,
    error: state.error,
    init,
    retry: init,
    stop,
    analyze,
  };
}
