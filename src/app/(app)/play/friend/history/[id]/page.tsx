import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HistoryReplay } from "@/components/multiplayer/history-replay";
import { requireUser } from "@/server/auth/session";
import { loadGameHistoryDetail } from "@/server/multiplayer/queries";

export const metadata: Metadata = {
  title: "Game Replay",
};

export default async function GameReplayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const game = await loadGameHistoryDetail(user.id, id);
  if (!game) notFound();
  return <HistoryReplay game={game} />;
}
