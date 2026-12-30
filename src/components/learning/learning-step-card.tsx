"use client";

import {
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MasteryMode } from "./mastery-mode";
import { PracticeMode } from "./practice-mode";
import { TrainingMode } from "./training-mode";
import type {
  LearningFeedback,
  LearningMode,
  LearningSessionState,
  LearningStep,
  MasteryStats,
} from "@/modules/learning/types";
import { cn } from "@/lib/utils";

export interface LearningStepCardProps {
  state: LearningSessionState | null;
  step: LearningStep | null;
  mode: LearningMode;
  feedback: LearningFeedback | null;
  completed: boolean;
  mastery: MasteryStats;
  currentStepIsUserTurn: boolean;
  isPlaying?: boolean;
  canGoPrevious?: boolean;
  canGoNext?: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
  onHint?: () => void;
  hintDisabled?: boolean;
  onRestart?: () => void;
  totalSteps: number;
}

function feedbackClass(kind: LearningFeedback["kind"]): string {
  if (kind === "error") {
    return "text-destructive";
  }
  if (kind === "success") {
    return "text-success";
  }
  return "text-muted-foreground";
}

export function LearningStepCard({
  state,
  step,
  mode,
  feedback,
  completed,
  mastery,
  currentStepIsUserTurn,
  isPlaying = false,
  canGoPrevious = false,
  canGoNext = false,
  onPrevious,
  onNext,
  onHint,
  hintDisabled = false,
  onRestart,
  totalSteps,
}: LearningStepCardProps) {
  const remainingHints = Math.max(0, mastery.maxHints - mastery.hintsUsed);
  const showHintButton =
    Boolean(onHint) &&
    (mode === "practice" || (mode === "mastery" && !completed)) &&
    Boolean(step?.move) &&
    currentStepIsUserTurn;

  return (
    <div className="flex h-full min-h-0 flex-col gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Badge
            variant="secondary"
            className="shrink-0 rounded-full px-2 py-0 text-[0.65rem] tabular-nums"
          >
            {step ? `${step.stepNumber}/${totalSteps}` : "Overview"}
          </Badge>
          <p className="truncate text-sm font-semibold leading-tight text-foreground">
            {step?.title ?? (completed ? "Lesson complete" : "Get ready")}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {mode === "training" && onPrevious && onNext ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={onPrevious}
                disabled={!canGoPrevious}
                aria-label="Previous step"
                title="Previous step"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={onNext}
                disabled={!canGoNext}
                aria-label="Next step"
                title="Next step"
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </>
          ) : null}
          {showHintButton ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={onHint}
              disabled={hintDisabled}
              title={
                mode === "mastery"
                  ? `Reveal the move (-5 points, ${remainingHints} left)`
                  : "Show a hint for this move"
              }
            >
              <Lightbulb className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {mode === "mastery" ? "Hint (-5)" : "Hint"}
              </span>
            </Button>
          ) : null}
          {onRestart && (completed || mode !== "training") ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={onRestart}
              aria-label="Restart this mode"
              title="Restart this mode"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>

      <p className="line-clamp-2 text-xs leading-relaxed text-foreground/90 sm:text-sm">
        {completed
          ? mode === "mastery"
            ? `Mastery complete with ${mastery.score} points.`
            : "You have completed this sequence. Switch modes or restart to review."
          : (step?.mainText ?? step?.shortExplanation ?? "")}
      </p>

      <div className="mt-auto flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-t border-border/60 pt-1">
        {state ? (
          mode === "training" ? (
            <TrainingMode
              step={step}
              isPlaying={isPlaying}
              totalSteps={totalSteps}
            />
          ) : mode === "practice" ? (
            <PracticeMode
              state={state}
              currentStepIsUserTurn={currentStepIsUserTurn}
            />
          ) : (
            <MasteryMode mastery={mastery} completed={completed} />
          )
        ) : null}
        {feedback ? (
          <p
            role={feedback.kind === "error" ? "alert" : "status"}
            className={cn(
              "line-clamp-1 text-[0.68rem] font-medium",
              feedbackClass(feedback.kind),
            )}
          >
            {feedback.text}
          </p>
        ) : null}
      </div>
    </div>
  );
}
