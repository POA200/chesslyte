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
  title: "Puzzle Rush",
};

export default async function PuzzleRushPage() {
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
        title="Puzzle Rush"
        description="A real 3-minute timed session with 3 lives and continuous scoring. Solve as many validated puzzles as you can before time or lives run out."
      />
      <PuzzlesNav />
      <PuzzleRush
        variant="rush"
        initialPuzzle={selection.puzzle}
        initialMessage={selection.message}
        preferredDifficulty={difficulty}
      />
    </div>
  );
}
