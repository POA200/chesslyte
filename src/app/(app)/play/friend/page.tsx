import type { Metadata } from "next";
import { ModulePage } from "@/components/shared/module-page";
import { moduleRegistry } from "@/modules/registry";

export const metadata: Metadata = {
  title: "Play a Friend",
};

export default function PlayFriendPage() {
  return (
    <ModulePage
      module={moduleRegistry.multiplayer}
      backHref="/dashboard"
      backLabel="Dashboard"
    />
  );
}
