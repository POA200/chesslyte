import { Palette } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const chessStylesModule: ModuleDefinition = {
  id: "chess-styles",
  name: "Chess Styles",
  summary:
    "Explore classical playing styles and find the plans and structures that suit your own game.",
  status: "planned",
  icon: Palette,
  route: "/learn/chess-styles",
  plannedFeatures: [
    "Attacking, positional, and universal styles",
    "Model players and signature games",
    "Style self-assessment",
    "Tailored study recommendations",
  ],
};
