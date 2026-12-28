import { Castle } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const endgameModule: ModuleDefinition = {
  id: "endgame",
  name: "Endgames",
  summary:
    "Essential theoretical endings and practical technique, from basic mates to king-and-pawn races.",
  status: "planned",
  icon: Castle,
  route: "/learn/endgames",
  plannedFeatures: [
    "Essential theoretical endgames",
    "Technique drills against the engine",
    "King-and-pawn and rook ending principles",
    "Endgame positions from real games",
  ],
};
