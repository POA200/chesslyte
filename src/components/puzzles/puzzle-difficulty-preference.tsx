"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setPuzzleDifficultyPreferenceAction } from "@/server/actions/puzzles";
import { PUZZLE_DIFFICULTY_LABELS } from "@/modules/puzzles/types";
import type { Difficulty } from "@/generated/prisma/enums";

const OPTIONS: Difficulty[] = ["BEGINNER", "INTERMEDIATE", "ADVANCED"];

export function PuzzleDifficultyPreference({
  current,
}: {
  current: Difficulty;
}) {
  const [selected, setSelected] = useState<Difficulty>(current);
  const [pending, startTransition] = useTransition();

  const choose = (difficulty: Difficulty) => {
    setSelected(difficulty);
    startTransition(async () => {
      const result = await setPuzzleDifficultyPreferenceAction({ difficulty });
      if (!result.ok) {
        toast.error(result.error);
        setSelected(current);
        return;
      }
      toast.success(
        `Difficulty focus set to ${PUZZLE_DIFFICULTY_LABELS[difficulty]}`,
      );
    });
  };

  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Puzzle difficulty preference">
      {OPTIONS.map((difficulty) => (
        <Button
          key={difficulty}
          type="button"
          size="sm"
          variant={selected === difficulty ? "default" : "outline"}
          aria-pressed={selected === difficulty}
          disabled={pending}
          onClick={() => choose(difficulty)}
        >
          {PUZZLE_DIFFICULTY_LABELS[difficulty]}
        </Button>
      ))}
    </div>
  );
}
