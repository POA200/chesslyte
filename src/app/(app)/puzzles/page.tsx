import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { PuzzlesNav } from "@/components/puzzles/puzzles-nav";
import { PuzzleDashboard } from "@/components/puzzles/puzzle-dashboard";
import {
  getPuzzleDashboardData,
  getPuzzleDifficultyPreference,
} from "@/server/db/queries/puzzles";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Puzzles",
};

export default async function PuzzlesPage() {
  const user = await requireUser();
  const [data, difficultyPreference] = await Promise.all([
    getPuzzleDashboardData(user.id),
    getPuzzleDifficultyPreference(user.id),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Puzzle Academy"
        description="Train with real Lichess puzzles, track an Elo-style practice rating, review mistakes, and target your weakest tactical themes."
      />
      <PuzzlesNav />
      <PuzzleDashboard data={data} difficultyPreference={difficultyPreference} />
    </div>
  );
}
