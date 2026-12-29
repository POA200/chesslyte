import { BookOpen } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const openingsModule: ModuleDefinition = {
  id: "openings",
  name: "Openings",
  summary:
    "A searchable opening library with curated guides, Lichess reference variations, interactive boards, personal repertoires, and spaced-repetition practice.",
  status: "available",
  icon: BookOpen,
  route: "/learn/openings",
  plannedFeatures: [
    "23 curated opening guides with move-by-move explanations",
    "Search and filters for ECO, family, side, difficulty, style, and popularity",
    "Lichess reference variations and variation explorer",
    "Personal repertoires with spaced-repetition practice",
  ],
};
