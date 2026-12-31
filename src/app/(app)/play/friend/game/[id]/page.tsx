import type { Metadata } from "next";
import { GameView } from "@/components/multiplayer/game-view";
import { requireUser } from "@/server/auth/session";
import { listFriendsForUser } from "@/server/multiplayer/queries";

export const metadata: Metadata = {
  title: "Game Room",
};

export default async function FriendGamePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ spectate?: string | string[] }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const query = await searchParams;
  const rawSpectate = query.spectate;
  const spectatorCode = Array.isArray(rawSpectate)
    ? (rawSpectate[0] ?? null)
    : (rawSpectate ?? null);
  const friends = await listFriendsForUser(user.id);
  return (
    <GameView
      gameId={id}
      currentUserId={user.id}
      spectatorCode={spectatorCode}
      friends={friends}
    />
  );
}
