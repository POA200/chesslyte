"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  EngineAnalysisResult,
  EngineAnalyzeOptions,
  EngineSnapshot,
  EngineStatus,
} from "@/modules/engine/types";

export interface PositionAnalysisSettings {
  depth: number;
  movetimeMs: number;
  multiPV: number;
  skillLevel: number;
}

export interface UsePositionAnalysisArgs {
  fen: string;
  autoAnalyze: boolean;
  engineStatus: EngineStatus;
  analyze: (
    fen: string,
    options?: EngineAnalyzeOptions,
  ) => Promise<EngineAnalysisResult>;
  settings: PositionAnalysisSettings;
  debounceMs?: number;
}

export interface UsePositionAnalysisResult {
  snapshot: EngineSnapshot | null;
  result: EngineAnalysisResult | null;
  isAnalyzing: boolean;
  error: string | null;
  analyzeNow: () => void;
  stopAnalysis: () => void;
}

interface AnalysisState {
  runKey: string;
  snapshot: EngineSnapshot | null;
  result: EngineAnalysisResult | null;
  error: string | null;
  isAnalyzing: boolean;
}

const INITIAL_STATE: AnalysisState = {
  runKey: "",
  snapshot: null,
  result: null,
  error: null,
  isAnalyzing: false,
};

/**
 * Runs cancellable, debounced live analysis for the current FEN. New positions
 * or settings abort the previous search; results from stale searches are
 * ignored. State is keyed by the position/settings signature plus any manual
 * run request so stale output never appears under a different position.
 */
export function usePositionAnalysis({
  fen,
  autoAnalyze,
  engineStatus,
  analyze,
  settings,
  debounceMs = 140,
}: UsePositionAnalysisArgs): UsePositionAnalysisResult {
  const { depth, movetimeMs, multiPV, skillLevel } = settings;
  const [state, setState] = useState<AnalysisState>(INITIAL_STATE);
  const [manualRequest, setManualRequest] = useState<{
    id: number;
    signature: string;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const consumedManualRef = useRef(0);

  const engineUnavailable = engineStatus === "error";
  const signature = `${fen}|${depth}|${movetimeMs}|${multiPV}|${skillLevel}`;
  const currentRunKey = `${signature}|${manualRequest?.id ?? 0}`;

  const analyzeNow = useCallback(() => {
    setManualRequest((previous) => ({
      id: (previous?.id ?? 0) + 1,
      signature,
    }));
  }, [signature]);

  const stopAnalysis = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setState((previous) => ({
      ...previous,
      runKey: currentRunKey,
      isAnalyzing: false,
    }));
  }, [currentRunKey]);

  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;

    const manualRequested =
      manualRequest !== null &&
      manualRequest.signature === signature &&
      consumedManualRef.current !== manualRequest.id;
    const shouldAnalyze = autoAnalyze || manualRequested;
    if (!shouldAnalyze || engineUnavailable) {
      return;
    }
    if (manualRequested) {
      consumedManualRef.current = manualRequest.id;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const runKey = `${signature}|${manualRequest?.id ?? 0}`;

    const timer = setTimeout(() => {
      if (controller.signal.aborted) return;
      setState({
        runKey,
        snapshot: null,
        result: null,
        error: null,
        isAnalyzing: true,
      });
      analyze(fen, {
        depth,
        movetimeMs,
        multiPV,
        skillLevel,
        signal: controller.signal,
        onUpdate: (nextSnapshot) => {
          if (controller.signal.aborted || nextSnapshot.fen !== fen) return;
          setState((previous) => {
            if (previous.runKey !== runKey) return previous;
            return { ...previous, snapshot: nextSnapshot, isAnalyzing: true };
          });
        },
      })
        .then((nextResult) => {
          if (controller.signal.aborted || nextResult.fen !== fen) return;
          setState({
            runKey,
            snapshot: nextResult,
            result: nextResult,
            error: null,
            isAnalyzing: false,
          });
        })
        .catch((nextError: unknown) => {
          if (controller.signal.aborted) return;
          setState({
            runKey,
            snapshot: null,
            result: null,
            error:
              nextError instanceof Error
                ? nextError.message
                : "Analysis failed.",
            isAnalyzing: false,
          });
        });
    }, debounceMs);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    analyze,
    autoAnalyze,
    debounceMs,
    depth,
    engineUnavailable,
    fen,
    manualRequest,
    movetimeMs,
    multiPV,
    signature,
    skillLevel,
  ]);

  const matchesRun = state.runKey === currentRunKey;
  const manualForCurrent =
    manualRequest !== null && manualRequest.signature === signature;
  const wantsRun =
    !engineUnavailable && (autoAnalyze || manualForCurrent);
  const snapshot =
    !engineUnavailable && matchesRun ? state.snapshot : null;
  const result = !engineUnavailable && matchesRun ? state.result : null;
  const error = !engineUnavailable && matchesRun ? state.error : null;
  const isAnalyzing =
    wantsRun && (matchesRun ? state.isAnalyzing : true);

  return {
    snapshot,
    result,
    isAnalyzing,
    error,
    analyzeNow,
    stopAnalysis,
  };
}
