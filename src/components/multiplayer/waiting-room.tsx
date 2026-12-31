"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CheckCircle2,
  ChevronLeft,
  Clock,
  Copy,
  Loader2,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  FriendSummary,
  MultiplayerGameState,
  MultiplayerPlayerInfo,
} from "@/modules/multiplayer";
import {
  cancelRoomAction,
  sendGameInvitationAction,
  setReadyAction,
} from "@/server/actions/multiplayer";

interface WaitingRoomProps {
  state: MultiplayerGameState;
  currentUserId: string;
  connection: "live" | "reconnecting" | "loading";
  friends: FriendSummary[];
  applyState: (state: MultiplayerGameState) => void;
  refreshState: () => void;
}

function PlayerSlot({
  color,
  player,
  isViewer,
}: {
  color: "white" | "black";
  player: MultiplayerPlayerInfo;
  isViewer: boolean;
}) {
  const name = player.displayName ?? "Open seat";
  const empty = player.id === null;
  return (
    <div
      className={
        "flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 " +
        (isViewer ? "border-primary/50 bg-primary/5" : "border-border bg-card")
      }
    >
      <div className="flex min-w-0 items-center gap-2">
        <span
          className={
            "size-3 shrink-0 rounded-full " +
            (color === "white"
              ? "border border-border bg-white"
              : "border border-white/20 bg-zinc-900")
          }
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">
            {name}
            {isViewer ? <span className="ml-1.5 text-xs text-muted-foreground">You</span> : null}
          </p>
          <p className="text-[0.7rem] uppercase tracking-wide text-muted-foreground">
            {color}
          </p>
        </div>
      </div>
      {empty ? (
        <Badge variant="outline">Waiting</Badge>
      ) : player.ready ? (
        <Badge>
          <CheckCircle2 className="size-3" aria-hidden="true" />
          Ready
        </Badge>
      ) : (
        <Badge variant="secondary">
          <XCircle className="size-3" aria-hidden="true" />
          Not ready
        </Badge>
      )}
    </div>
  );
}

export function WaitingRoom({
  state,
  currentUserId,
  connection,
  friends,
  applyState,
  refreshState,
}: WaitingRoomProps) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [friendId, setFriendId] = useState(friends[0]?.id ?? "");
  const viewerColor =
    state.viewerRole === "white" || state.viewerRole === "black"
      ? state.viewerRole
      : null;
  const viewerReady =
    viewerColor === "white"
      ? state.white.ready
      : viewerColor === "black"
        ? state.black.ready
        : false;

  const inviteLink = state.roomCode
    ? `${window.location.origin}/play/friend/join/${state.roomCode}`
    : "";
  const spectatorLink = state.spectatorCode
    ? `${window.location.origin}/play/friend/game/${state.id}?spectate=${encodeURIComponent(state.spectatorCode)}`
    : null;

  async function run(
    key: string,
    action: () => Promise<
      | { ok: true; state?: MultiplayerGameState; data?: unknown }
      | { ok: false; error: string }
    >,
  ) {
    setPending(key);
    try {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        refreshState();
        return null;
      }
      if (result.state) applyState(result.state);
      return result;
    } catch {
      toast.error("Network error. Reconnecting…");
      refreshState();
      return null;
    } finally {
      setPending(null);
    }
  }

  if (state.status !== "PENDING") {
    return (
      <div className="mx-auto max-w-lg py-6">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Room unavailable</CardTitle>
            <CardDescription>
              This room has expired, was cancelled, or has already started.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/play/friend">Back to Play a Friend</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/play/friend/history">Game history</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  async function copyText(label: string, text: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied.`);
    } catch {
      toast.error(`Could not copy the ${label.toLowerCase()}.`);
    }
  }

  async function toggleReady() {
    await run("ready", () =>
      setReadyAction({ gameId: state.id, ready: !viewerReady }),
    );
  }

  async function inviteFriend() {
    if (!friendId) return;
    const result = await run("invite", () =>
      sendGameInvitationAction({ friendId, gameId: state.id }),
    );
    if (result) toast.success("Game invitation sent.");
  }

  async function cancelRoom() {
    if (!window.confirm("Cancel this room? Its invite link will stop working.")) {
      return;
    }
    setPending("cancel");
    const result = await cancelRoomAction({ gameId: state.id });
    setPending(null);
    if (!result.ok) {
      toast.error(result.error);
      refreshState();
      return;
    }
    toast.success("Room cancelled.");
    router.push("/play/friend");
  }

  const bothAssigned = Boolean(state.white.id && state.black.id);
  const canReady = viewerColor !== null;

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/play/friend">
            <ChevronLeft className="size-4" aria-hidden="true" />
            Play a Friend
          </Link>
        </Button>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span
            className={
              connection === "live"
                ? "size-2 rounded-full bg-emerald-500"
                : "size-2 rounded-full bg-amber-500"
            }
          />
          {connection === "live" ? "Live updates on" : "Reconnecting…"}
        </span>
      </div>

      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-xl">
            Waiting room
            <Badge variant="outline">{state.timeControl.label}</Badge>
            {state.rated ? <Badge variant="secondary">Rated</Badge> : null}
          </CardTitle>
          <CardDescription>
            Share the room code or invite link. Both players must ready up to start.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-col gap-3 rounded-xl border border-dashed border-border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Room code
              </p>
              <p className="font-mono text-2xl font-semibold tracking-[0.2em]">
                {state.roomCode ?? "—"}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copyText("Room code", state.roomCode ?? "")}
              >
                <Copy className="size-3.5" aria-hidden="true" />
                Copy code
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copyText("Invite link", inviteLink)}
              >
                <Copy className="size-3.5" aria-hidden="true" />
                Copy invite link
              </Button>
              {spectatorLink ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => copyText("Spectator link", spectatorLink)}
                >
                  <Copy className="size-3.5" aria-hidden="true" />
                  Copy spectator link
                </Button>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <PlayerSlot
              color="white"
              player={state.white}
              isViewer={state.white.id === currentUserId}
            />
            <PlayerSlot
              color="black"
              player={state.black}
              isViewer={state.black.id === currentUserId}
            />
          </div>

          {!bothAssigned ? (
            <p className="text-sm text-muted-foreground">
              Waiting for an opponent to join. Colors are assigned when they arrive.
              {state.expiresAt
                ? ` This room expires at ${new Date(state.expiresAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}.`
                : ""}
            </p>
          ) : !viewerColor && state.viewerIsHost ? (
            <p className="text-sm text-muted-foreground">
              You are hosting this room. Reload if your color does not appear.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            {canReady ? (
              <Button
                type="button"
                onClick={() => void toggleReady()}
                disabled={pending === "ready"}
              >
                {pending === "ready" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : viewerReady ? (
                  <XCircle className="size-4" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                )}
                {viewerReady ? "Cancel ready" : "I'm ready"}
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">
                {state.viewerIsHost
                  ? "You will receive your color when your opponent joins."
                  : "Spectating this waiting room."}
              </p>
            )}
            {viewerColor ? (
              <span className="text-sm text-muted-foreground">
                You will play {viewerColor}.
              </span>
            ) : null}
            {state.viewerIsHost ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="ml-auto"
                onClick={() => void cancelRoom()}
                disabled={pending === "cancel"}
              >
                Cancel room
              </Button>
            ) : null}
          </div>

          {bothAssigned ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="size-3.5" aria-hidden="true" />
              The game starts automatically as soon as both players are ready.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {state.viewerIsHost ? (
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="size-4" aria-hidden="true" />
              Invite a friend
            </CardTitle>
            <CardDescription>
              Only friends can receive direct game invitations.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {friends.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                You do not have friends yet.{" "}
                <Link href="/play/friend" className="underline">
                  Search for players on the Play a Friend page.
                </Link>
              </p>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <select
                  value={friendId}
                  onChange={(event) => setFriendId(event.target.value)}
                  className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Choose a friend to invite"
                >
                  {friends.map((friend) => (
                    <option key={friend.id} value={friend.id}>
                      {friend.displayName} (@{friend.username})
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  onClick={() => void inviteFriend()}
                  disabled={pending === "invite" || !friendId}
                >
                  <Users className="size-4" aria-hidden="true" />
                  {pending === "invite" ? "Sending…" : "Send invite"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
