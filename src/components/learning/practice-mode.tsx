"use client";

import { CheckCircle2, Target, XCircle } from "lucide-react";
import type { LearningSessionState } from "@/modules/learning/types";

export function PracticeMode({
  state,
  currentStepIsUserTurn,
}: {
  state: LearningSessionState;
  currentStepIsUserTurn: boolean;
}) {
  const side = state.definition.userSide === "white" ? "White" : "Black";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.68rem] text-muted-foreground">
      <span className="inline-flex items-center gap-1 font-medium text-foreground">
        <Target className="size-3" aria-hidden="true" />
        Practice
      </span>
      {state.completed ? (
        <span className="inline-flex items-center gap-1 text-success">
          <CheckCircle2 className="size-3" aria-hidden="true" />
          Line complete
        </span>
      ) : currentStepIsUserTurn ? (
        <span>Find the move for {side}.</span>
      ) : (
        <span>Opponent is replying…</span>
      )}
      {state.practiceWrongMoves > 0 ? (
        <span className="inline-flex items-center gap-1 text-destructive">
          <XCircle className="size-3" aria-hidden="true" />
          {state.practiceWrongMoves} incorrect{" "}
          {state.practiceWrongMoves === 1 ? "try" : "tries"}
        </span>
      ) : null}
    </div>
  );
}
