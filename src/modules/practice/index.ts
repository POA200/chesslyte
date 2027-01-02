import { Bot } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const practiceModule: ModuleDefinition = {
  id: "practice",
  name: "Practice",
  summary:
    "Play Stockfish-powered bots rated from 400 to 2800 Elo, then jump into focused drills for tactics, openings, endgames, checkmate patterns, and traps.",
  status: "available",
  icon: Bot,
  route: "/learn/practice",
  plannedFeatures: [
    "Play bots across eight Elo ratings from 400 to 2800",
    "Choose your side and take back moves while you learn",
    "Move history, captured material, PGN export, and resign or rematch",
    "Links to puzzles, opening practice, endgame drills, and game analysis",
  ],
};

export * from "./bots";
export * from "./game";
