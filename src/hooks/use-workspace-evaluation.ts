"use client";

import { useMemo, useState } from "react";
import { usePositionAnalysis } from "@/hooks/use-position-analysis";
import { useStockfish } from "@/hooks/use-stockfish";
import { toWhitePerspective } from "@/modules/engine/evaluation";
import type { EngineScore } from "@/modules/engine/types";
import type { WorkspaceEvaluation } from "@/components/chess/universal-chess-workspace";

export interface UseWorkspaceEvaluationArgs {
  fen: string;
  /** Disable engine evaluation entirely (e.g. puzzles, to avoid leaking the answer). */
  enabled?: boolean;
  /** Skip automatic engine initialisation until explicitly needed. */
  autoInit?: boolean;
}

/**
 * Runs a lightweight shared-Stockfish evaluation for the board currently in a
 * workspace. Always returns scores from White's perspective and never
 * fabricates a value when the engine is loading or unavailable.
 */
export function useWorkspaceEvaluation({
  fen,
  enabled = true,
  autoInit = true,
}: UseWorkspaceEvaluationArgs): WorkspaceEvaluation {
  const [compact] = useState(() => {
    if (typeof window === "undefined") return false;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const narrow = window.innerWidth < 768;
    const lowCores = (navigator.hardwareConcurrency ?? 8) <= 4;
    return coarse || narrow || lowCores;
  });

  const stockfish = useStockfish({ autoInit: enabled && autoInit });
  const settings = useMemo(
    () =>
      compact
        ? { depth: 8, movetimeMs: 450, multiPV: 1, skillLevel: 20 }
        : { depth: 12, movetimeMs: 700, multiPV: 1, skillLevel: 20 },
    [compact],
  );

  const analysis = usePositionAnalysis({
    fen,
    autoAnalyze: enabled && stockfish.status === "ready",
    engineStatus: stockfish.status,
    analyze: stockfish.analyze,
    settings,
  });

  const snapshot =
    analysis.snapshot?.fen === fen ? analysis.snapshot : null;
  const score = useMemo<EngineScore | null>(() => {
    if (!snapshot) return null;
    const line =
      snapshot.lines.find((item) => item.multipv === 1) ?? snapshot.lines[0];
    if (!line) return null;
    return toWhitePerspective(line.score, snapshot.sideToMove);
  }, [snapshot]);

  return {
    score,
    isAnalyzing: enabled && analysis.isAnalyzing,
    engineLoading:
      enabled && (stockfish.status === "idle" || stockfish.status === "loading"),
    engineUnavailable: !enabled || stockfish.status === "error",
  };
}
