import { Sparkles } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const aiAssistantModule: ModuleDefinition = {
  id: "ai-assistant",
  name: "AI Assistant",
  summary:
    "An optional, off-by-default study companion that explains positions, reviews games, and builds personalised training plans.",
  status: "available",
  icon: Sparkles,
  route: "/assistant",
  plannedFeatures: [
    "Contextual explanations for positions, moves, variations, openings, tactics, and endgames",
    "AI-assisted game review grounded in real Stockfish analysis",
    "Personalised training recommendations from recorded progress",
    "Persistent conversations, usage tracking, and per-user AI controls",
  ],
};
