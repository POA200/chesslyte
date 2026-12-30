"use client";

import { BookOpen } from "lucide-react";
import type { LearningStep } from "@/modules/learning/types";

export function TrainingMode({
  step,
  isPlaying,
  totalSteps,
}: {
  step: LearningStep | null;
  isPlaying: boolean;
  totalSteps: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.68rem] text-muted-foreground">
      <span className="inline-flex items-center gap-1 font-medium text-foreground">
        <BookOpen className="size-3" aria-hidden="true" />
        Training
      </span>
      {step?.move ? (
        <span className="font-mono">
          {step.move.moveNumber}
          {step.move.color === "white" ? "." : "..."} {step.move.san}
        </span>
      ) : (
        <span>Overview</span>
      )}
      <span>{isPlaying ? "Playing line…" : "Step through the line"}</span>
      <span>
        Step {step?.stepNumber ?? 0} of {totalSteps}
      </span>
    </div>
  );
}
