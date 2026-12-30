import type { Metadata } from "next";
import { PuzzleRush } from "@/components/puzzles/puzzle-rush";
import {
  getPuzzleDifficultyPreference,
  selectPuzzleForSession,
} from "@/server/db/queries/puzzles";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Puzzle Survival",
};

export default async function PuzzleSurvivalPage() {
  const user = await requireUser();
  const difficulty = await getPuzzleDifficultyPreference(user.id);
  const selection = await selectPuzzleForSession({
    userId: user.id,
    mode: "casual",
    filters: { difficulty },
  });

  return (
    <PuzzleRush
      variant="survival"
      initialPuzzle={selection.puzzle}
      initialMessage={selection.message}
      preferredDifficulty={difficulty}
    />
  );
}
