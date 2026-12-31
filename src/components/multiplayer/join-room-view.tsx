"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ChevronLeft, Clock, Loader2, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { RoomPreview } from "@/modules/multiplayer";
import { joinRoomByCodeAction } from "@/server/actions/multiplayer";

export function JoinRoomView({ preview }: { preview: RoomPreview }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const canJoin =
    preview.status === "PENDING" &&
    !preview.full &&
    !preview.viewerInRoom;

  async function handleJoin() {
    setPending(true);
    const result = await joinRoomByCodeAction({ code: preview.roomCode });
    setPending(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    router.push(`/play/friend/game/${result.data?.gameId}`);
  }

  return (
    <div className="mx-auto max-w-lg space-y-4 py-4">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/play/friend">
          <ChevronLeft className="size-4" aria-hidden="true" />
          Play a Friend
        </Link>
      </Button>
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle>Join private room</CardTitle>
          <CardDescription>
            {preview.hostName} invited you to a game.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-xl border border-dashed border-border p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Room code
            </p>
            <p className="font-mono text-3xl font-semibold tracking-[0.2em]">
              {preview.roomCode}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge variant="outline">
                <Clock className="size-3" aria-hidden="true" />
                {preview.timeControl.label}
              </Badge>
              <Badge variant="secondary">{preview.rated ? "Rated" : "Casual"}</Badge>
              {preview.isPublic ? <Badge variant="outline">Public spectating</Badge> : null}
            </div>
          </div>

          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Users className="size-4" aria-hidden="true" />
            <span>
              {preview.opponentName
                ? `${preview.hostName} vs ${preview.opponentName}`
                : `${preview.hostName} is waiting for an opponent`}
            </span>
          </div>

          {preview.status !== "PENDING" ? (
            <p className="text-sm text-muted-foreground">
              {preview.status === "ABANDONED"
                ? "This room has expired or was cancelled."
                : "This game has already started or finished."}
            </p>
          ) : preview.full && !preview.viewerInRoom ? (
            <p className="text-sm text-muted-foreground">This room is full.</p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {preview.viewerInRoom ? (
              <Button asChild>
                <Link href={`/play/friend/game/${preview.gameId}`}>Open room</Link>
              </Button>
            ) : canJoin ? (
              <Button type="button" onClick={() => void handleJoin()} disabled={pending}>
                {pending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : null}
                Join room
              </Button>
            ) : null}
            <Button variant="outline" asChild>
              <Link href="/play/friend">Back</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
