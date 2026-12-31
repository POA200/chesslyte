import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { PlayFriendLanding } from "@/components/multiplayer/play-friend-landing";
import { requireUser } from "@/server/auth/session";
import { loadMultiplayerLanding } from "@/server/multiplayer/queries";

export const metadata: Metadata = {
  title: "Play a Friend",
};

export default async function PlayFriendPage() {
  const user = await requireUser();
  const data = await loadMultiplayerLanding(user.id);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Play a Friend"
        description="Private rooms with shareable invite links, server-authoritative clocks, friends, and game history."
      />
      <PlayFriendLanding data={data} />
    </div>
  );
}
