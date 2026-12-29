import { Puzzle } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const puzzlesModule: ModuleDefinition = {
  id: "puzzles",
  name: "Puzzles",
  summary:
    "A real Lichess puzzle academy with rated and casual solving, timed Puzzle Rush, Survival, themes, mistake review, and an Elo-style practice rating.",
  status: "available",
  icon: Puzzle,
  route: "/puzzles",
  plannedFeatures: [
    "Real Lichess puzzle dataset with validated FEN and solution moves",
    "Rated, casual, theme, daily, custom, mistake, and solved review modes",
    "Timed Puzzle Rush and Survival sessions with score tracking",
    "Elo-style practice rating, history, statistics, and recommendations",
  ],
};
