import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { PuzzlesNav } from "@/components/puzzles/puzzles-nav";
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
    <div className="space-y-6">
      <PageHeader
        title="Survival mode"
        description="No clock and one life. Keep finding the solution to every real puzzle until the first mistake ends the run."
      />
      <PuzzlesNav />
      <PuzzleRush
        variant="survival"
        initialPuzzle={selection.puzzle}
        initialMessage={selection.message}
        preferredDifficulty={difficulty}
      />
    </div>
  );
}
