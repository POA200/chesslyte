import { Users } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const multiplayerModule: ModuleDefinition = {
  id: "multiplayer",
  name: "Play a Friend",
  summary:
    "Private rooms, server-authoritative clocks, real-time games, friends, history, and spectating.",
  status: "available",
  icon: Users,
  route: "/play/friend",
  plannedFeatures: [
    "Private rooms with invite links and room codes",
    "Server-authoritative clocks and legal-move validation",
    "Friends, invitations, online status, and privacy controls",
    "Persistent game history with replay and PGN export",
  ],
};

export * from "./types";
export * from "./logic";
