"use client";

import {
  evaluationBarWhitePercentage,
  formatCompactEvaluation,
} from "@/modules/engine/evaluation";
import type { EngineScore } from "@/modules/engine/types";
import { cn } from "@/lib/utils";

export interface EvaluationBarProps {
  /** Evaluation from White's perspective, or null before the engine reports. */
  score: EngineScore | null;
  /**
   * Kept for compatibility with legacy callers. The evaluation bar always
   * uses White's perspective regardless of board orientation.
   */
  orientation?: "white" | "black";
  isAnalyzing?: boolean;
  /** Engine is loading / unavailable; no fabricated evaluation is shown. */
  engineLoading?: boolean;
  engineUnavailable?: boolean;
  unavailableLabel?: string;
  /** Result label for finished games, e.g. "1-0", "0-1", or "½-½". */
  terminalLabel?: string | null;
  terminalOutcome?: "white" | "black" | "draw" | null;
  className?: string;
}

export function EvaluationBar({
  score,
  isAnalyzing = false,
  engineLoading = false,
  engineUnavailable = false,
  unavailableLabel = "Unavailable",
  terminalLabel = null,
  terminalOutcome = null,
  className,
}: EvaluationBarProps) {
  const hasTerminal = terminalOutcome !== null;
  const hasScore = score !== null;
  const whitePct = hasTerminal
    ? terminalOutcome === "white"
      ? 100
      : terminalOutcome === "black"
        ? 0
        : 50
    : hasScore
      ? evaluationBarWhitePercentage(score)
      : 50;

  const label = hasTerminal
    ? terminalLabel
    : hasScore
      ? formatCompactEvaluation(score)
      : engineUnavailable
        ? unavailableLabel
        : engineLoading || isAnalyzing
          ? "…"
          : "—";

  const whiteAhead = hasTerminal
    ? terminalOutcome === "white"
    : hasScore
      ? whitePct >= 50
      : false;
  const blackAhead = hasTerminal
    ? terminalOutcome === "black"
    : hasScore
      ? whitePct < 50
      : false;
  const equal = !whiteAhead && !blackAhead;

  const displayLabel = label ?? "—";

  return (
    <div
      className={cn("w-full", className)}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(whitePct)}
      aria-label={
        hasTerminal
          ? `Game result: ${displayLabel}`
          : hasScore
            ? `Evaluation ${displayLabel}, positive favours White`
            : engineUnavailable
              ? "Engine evaluation unavailable"
              : "Waiting for engine evaluation"
      }
      title={
        hasTerminal
          ? `Game result: ${displayLabel}`
          : hasScore
            ? `Evaluation ${displayLabel} (White's perspective)`
            : engineUnavailable
              ? "Engine evaluation unavailable"
              : "Waiting for engine evaluation"
      }
    >
      <div className="relative h-6 w-full overflow-hidden rounded-lg border border-border bg-neutral-900 shadow-inner">
        <div
          className="absolute inset-y-0 left-0 bg-neutral-100 transition-[width] duration-300 ease-out"
          style={{ width: `${whitePct}%` }}
        />
        <div
          className="absolute inset-y-0 right-0 bg-neutral-950 transition-[width] duration-300 ease-out"
          style={{ width: `${100 - whitePct}%` }}
        />
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/30" />
        {isAnalyzing ? (
          <div className="pointer-events-none absolute inset-0 animate-pulse bg-primary/15" />
        ) : null}

        {whiteAhead ? (
          <span className="absolute inset-y-1 left-1.5 flex items-center rounded-md border border-neutral-300 bg-white px-1.5 text-[0.68rem] font-semibold leading-none tabular-nums text-neutral-900 shadow-sm">
            {displayLabel}
          </span>
        ) : null}
        {blackAhead ? (
          <span className="absolute inset-y-1 right-1.5 flex items-center rounded-md border border-neutral-700 bg-neutral-950 px-1.5 text-[0.68rem] font-semibold leading-none tabular-nums text-neutral-50 shadow-sm">
            {displayLabel}
          </span>
        ) : null}
        {equal ? (
          <span className="absolute inset-y-1 left-1/2 flex -translate-x-1/2 items-center rounded-md border border-border bg-card px-1.5 text-[0.68rem] font-semibold leading-none tabular-nums text-foreground shadow-sm">
            {displayLabel}
          </span>
        ) : null}
      </div>
    </div>
  );
}
