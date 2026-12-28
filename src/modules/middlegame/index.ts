import { Swords } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const middlegameModule: ModuleDefinition = {
  id: "middlegame",
  name: "Middlegame",
  summary:
    "Positional and tactical themes that help you find the right plan once the opening is over.",
  status: "planned",
  icon: Swords,
  route: "/learn/middlegame",
  plannedFeatures: [
    "Pawn structure, piece activity, and space",
    "Attacking and defensive plans",
    "Guided study of model games",
    "Thematic middlegame exercises",
  ],
};
