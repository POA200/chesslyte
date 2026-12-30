"use client";

import { Brain, Lightbulb, Trophy, XCircle } from "lucide-react";
import type { MasteryStats } from "@/modules/learning/types";

export function MasteryMode({
  mastery,
  completed,
}: {
  mastery: MasteryStats;
  completed: boolean;
}) {
  const remaining = Math.max(0, mastery.maxHints - mastery.hintsUsed);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.68rem] text-muted-foreground">
      <span className="inline-flex items-center gap-1 font-medium text-foreground">
        <Brain className="size-3" aria-hidden="true" />
        Mastery
      </span>
      {completed ? (
        <span className="inline-flex items-center gap-1 text-success">
          <Trophy className="size-3" aria-hidden="true" />
          Complete · Score {mastery.score}
        </span>
      ) : (
        <span>Find the lesson moves from memory.</span>
      )}
      <span className="tabular-nums">Score {mastery.score}</span>
      <span className="inline-flex items-center gap-1 tabular-nums">
        <Lightbulb className="size-3" aria-hidden="true" />
        {remaining} {remaining === 1 ? "hint" : "hints"} left
      </span>
      {mastery.mistakes > 0 ? (
        <span className="inline-flex items-center gap-1 tabular-nums text-destructive">
          <XCircle className="size-3" aria-hidden="true" />
          {mastery.mistakes} {mastery.mistakes === 1 ? "mistake" : "mistakes"}
        </span>
      ) : null}
    </div>
  );
}
