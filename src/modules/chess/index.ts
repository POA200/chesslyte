import { ChessKnight } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const chessCoreModule: ModuleDefinition = {
  id: "chess-core",
  name: "Chess core",
  summary:
    "The shared chess domain layer that every learning module builds on: board state, legal moves, notation, and game results.",
  status: "available",
  icon: ChessKnight,
  plannedFeatures: [
    "Board representation and FEN parsing",
    "Legal move generation and check detection",
    "SAN and UCI notation conversion",
    "Game state, results, and move history",
  ],
};

export * from "./types";
export * from "./game";
export * from "./premove";
