import { Crown } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const checkmatePatternsModule: ModuleDefinition = {
  id: "checkmate-patterns",
  name: "Checkmate Patterns",
  summary:
    "Train the mating patterns that decide games so you recognise them instantly.",
  status: "planned",
  icon: Crown,
  route: "/learn/checkmate-patterns",
  plannedFeatures: [
    "Core checkmate patterns and motifs",
    "Pattern recognition drills",
    "Guided mating attacks step by step",
    "Spaced review of missed patterns",
  ],
};
