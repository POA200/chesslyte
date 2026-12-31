import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { JoinRoomView } from "@/components/multiplayer/join-room-view";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { requireUser } from "@/server/auth/session";
import { loadRoomPreview } from "@/server/multiplayer/queries";

export const metadata: Metadata = {
  title: "Join Room",
};

export default async function JoinFriendRoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const user = await requireUser();
  const { code } = await params;
  const preview = await loadRoomPreview(code, user.id);
  if (!preview) {
    return (
      <div className="mx-auto max-w-lg py-6">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Room not found</CardTitle>
            <CardDescription>
              That room code does not match an existing room.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href="/play/friend">Back to Play a Friend</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }
  if (preview.viewerInRoom) {
    redirect(`/play/friend/game/${preview.gameId}`);
  }
  return <JoinRoomView preview={preview} />;
}
