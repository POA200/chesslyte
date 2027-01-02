import { AudioLines } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const voiceCoachModule: ModuleDefinition = {
  id: "voice-coach",
  name: "Voice Coach",
  summary:
    "A shared narrator that explains openings, puzzles, drills, and game analysis with chess-aware speech and a dedicated AI voice provider.",
  status: "available",
  icon: AudioLines,
  route: "/settings/voice",
  plannedFeatures: [
    "One shared narration system across every learning module",
    "Dedicated AI text-to-speech provider with audio caching and rate limits",
    "Chess notation pronunciation (Nf3 → Knight to F3)",
    "Context-aware narration for studying, solving, practising, and reviewing",
    "Mute, pause/resume, replay, playback speed, and coach voice selection",
  ],
};
