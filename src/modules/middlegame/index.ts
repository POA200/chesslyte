import { Swords } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const middlegameModule: ModuleDefinition = {
  id: "middlegame",
  name: "Middlegame",
  summary:
    "Structured lessons on positional fundamentals, strategic concepts, and tactical calculation, with annotated examples, best-move exercises, and Stockfish practice.",
  status: "available",
  icon: Swords,
  route: "/learn/middlegame",
  plannedFeatures: [
    "34 lessons across positional fundamentals, strategy, and tactics",
    "Annotated example lines with interactive move-by-move boards",
    "Best-move exercises with candidate-move comparisons and hints",
    "Play study positions against Stockfish with live analysis",
  ],
};
