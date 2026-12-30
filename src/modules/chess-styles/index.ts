import { Palette } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export * from "./types";
export * from "./content-parse";
export * from "./assessment";

export const chessStylesModule: ModuleDefinition = {
  id: "chess-styles",
  name: "Chess Styles",
  summary:
    "Explore playing styles, annotated examples, real historical games, and an optional playing-tendencies assessment.",
  status: "available",
  icon: Palette,
  route: "/learn/chess-styles",
  plannedFeatures: [
    "Six complete playing styles with philosophy and plans",
    "Annotated positions and verified historical games",
    "Alternative move comparison with Stockfish evaluation",
    "Optional playing-tendencies assessment and profile",
  ],
};
