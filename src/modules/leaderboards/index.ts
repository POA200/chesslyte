import { Trophy } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const leaderboardsModule: ModuleDefinition = {
  id: "leaderboards",
  name: "Leaderboard",
  summary:
    "See where you stand across puzzles, study streaks, and game categories.",
  status: "planned",
  icon: Trophy,
  route: "/leaderboard",
  plannedFeatures: [
    "Global rankings by category",
    "Friends leaderboards",
    "Seasonal standings",
    "Personal best tracking",
  ],
};
