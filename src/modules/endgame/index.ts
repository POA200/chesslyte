import { Castle } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const endgameModule: ModuleDefinition = {
  id: "endgame",
  name: "Endgames",
  summary:
    "Master king-and-pawn endings, rook endgames, minor-piece and queen endings, and fundamental checkmates with validated drills against Stockfish.",
  status: "available",
  icon: Castle,
  route: "/learn/endgames",
  plannedFeatures: [
    "27 lessons across king-and-pawn, rook, minor-piece, queen, and mating technique",
    "Annotated example lines with interactive boards",
    "Play-vs-Stockfish drills with concrete objectives and validations",
    "Retry, hints, adjustable engine strength, and mastery tracking",
  ],
};
