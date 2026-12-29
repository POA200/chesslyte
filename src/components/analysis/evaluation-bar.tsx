"use client";

import { formatWhiteScore } from "@/modules/engine/evaluation";
import type { EngineScore } from "@/modules/engine/types";
import { winProbabilityFromCp } from "@/modules/analysis/review";
import { cn } from "@/lib/utils";

export interface EvaluationBarProps {
  /** Evaluation from White's perspective, or null before the engine reports. */
  score: EngineScore | null;
  orientation?: "white" | "black";
  isAnalyzing?: boolean;
  /** Result label for finished games, e.g. "1-0", "0-1", or "½-½". */
  terminalLabel?: string | null;
  terminalOutcome?: "white" | "black" | "draw" | null;
  className?: string;
}

function whiteProbability(score: EngineScore | null): number {
  if (!score) return 50;
  if (score.type === "mate") {
    if (score.value > 0) return 100;
    if (score.value < 0) return 0;
    return 50;
  }
  return winProbabilityFromCp(score.value);
}

export function EvaluationBar({
  score,
  orientation = "white",
  isAnalyzing = false,
  terminalLabel = null,
  terminalOutcome = null,
  className,
}: EvaluationBarProps) {
  const whitePct = terminalOutcome
    ? terminalOutcome === "white"
      ? 100
      : terminalOutcome === "black"
        ? 0
        : 50
    : whiteProbability(score);
  const label = terminalLabel ?? (score ? formatWhiteScore(score) : "—");
  const whiteAtBottom = orientation === "white";

  return (
    <div
      className={cn("flex shrink-0 flex-col items-center gap-2", className)}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(whitePct)}
      aria-label={
        terminalLabel
          ? `Game result: ${terminalLabel}`
          : `Evaluation: ${score ? `${label} from White's perspective` : "waiting for engine"}`
      }
      title={
        terminalLabel
          ? `Game result: ${terminalLabel}`
          : score
            ? `Evaluation ${label} (White's perspective)`
            : "Waiting for engine evaluation"
      }
    >
      <span
        className={cn(
          "min-w-10 rounded-md border border-border bg-card px-1.5 py-0.5 text-center font-mono text-[0.65rem] font-semibold tabular-nums text-foreground shadow-sm",
          isAnalyzing && "animate-pulse",
        )}
      >
        {label}
      </span>
      <div className="relative w-3.5 min-h-32 flex-1 overflow-hidden rounded-full border border-border bg-neutral-900 shadow-inner sm:w-4">
        <div
          className="absolute inset-x-0 bg-white transition-[height] duration-300 ease-out"
          style={{
            height: `${whitePct}%`,
            ...(whiteAtBottom ? { bottom: 0 } : { top: 0 }),
          }}
        />
        <div className="absolute inset-x-0 top-1/2 h-px bg-primary/70" />
        {isAnalyzing ? (
          <div className="absolute inset-0 animate-pulse bg-primary/10" />
        ) : null}
      </div>
    </div>
  );
}
