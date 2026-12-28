import { Users } from "lucide-react";
import type { ModuleDefinition } from "@/modules/types";

export const multiplayerModule: ModuleDefinition = {
  id: "multiplayer",
  name: "Multiplayer",
  summary:
    "Play friendly games with people you know through private invitations and shareable links.",
  status: "planned",
  icon: Users,
  route: "/play/friend",
  plannedFeatures: [
    "Private friend invitations",
    "Shareable game links",
    "Real-time and correspondence games",
    "Game history with friends",
  ],
};
