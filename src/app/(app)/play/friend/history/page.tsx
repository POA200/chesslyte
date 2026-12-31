import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/server/auth/session";
import { listGameHistory } from "@/server/multiplayer/queries";

export const metadata: Metadata = {
  title: "Game History",
};

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function GameHistoryPage() {
  const user = await requireUser();
  const games = await listGameHistory(user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Game history"
        description="Completed multiplayer games. Replay games move by move and export PGN."
        actions={
          <Button variant="outline" asChild>
            <Link href="/play/friend">Play a Friend</Link>
          </Button>
        }
      />
      {games.length === 0 ? (
        <EmptyState
          icon={History}
          title="No completed games yet"
          description="Finish a private game against a friend and it will be saved here with full move history and PGN."
          action={
            <Button asChild>
              <Link href="/play/friend">Create a room</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {games.map((game) => (
            <Card key={game.id} className="shadow-none">
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                <div className="min-w-0">
                  <CardTitle className="text-base">
                    {game.whiteName} vs {game.blackName}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(game.endedAt)} · {game.timeControl.label} ·{" "}
                    {game.terminationLabel ?? "Finished"} · {game.plies} plies
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {game.rated ? <Badge variant="secondary">Rated</Badge> : null}
                  <Badge variant="outline">{game.resultLabel ?? "*"}</Badge>
                </div>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-2 pt-0">
                <p className="text-xs text-muted-foreground">
                  {game.viewerColor
                    ? `You played ${game.viewerColor}`
                    : "Spectated game"}
                  {game.roomCode ? ` · Room ${game.roomCode}` : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <a href={`/api/multiplayer/games/${game.id}/pgn`} download>
                      Export PGN
                    </a>
                  </Button>
                  <Button size="sm" asChild>
                    <Link href={`/play/friend/history/${game.id}`}>Replay</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
