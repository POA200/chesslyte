import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { PuzzlesNav } from "@/components/puzzles/puzzles-nav";
import { ThemeExplorer } from "@/components/puzzles/theme-explorer";
import { getThemeExplorerItems } from "@/server/db/queries/puzzles";
import { requireUser } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Puzzle Themes",
};

export default async function PuzzleThemesPage() {
  const user = await requireUser();
  const items = await getThemeExplorerItems(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Theme explorer"
        description="Explore 20 tactical categories mapped from real Lichess theme tags. Puzzles can belong to multiple themes; your accuracy and average time are tracked per theme."
      />
      <PuzzlesNav />
      <ThemeExplorer items={items} />
    </div>
  );
}
