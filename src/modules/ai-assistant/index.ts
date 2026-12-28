import { Sparkles } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const aiAssistantModule: ModuleDefinition = {
  id: "ai-assistant",
  name: "AI Assistant",
  summary:
    "A study companion that explains positions, suggests training plans, and answers your questions.",
  status: "planned",
  icon: Sparkles,
  plannedFeatures: [
    "Plain-language position explanations",
    "Personalised training suggestions",
    "Questions about your games",
    "Concept explanations on demand",
  ],
};
