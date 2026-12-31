"use client";

import { useUserPreferences } from "@/components/providers/user-preferences-provider";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Clock,
  Copy,
  Eye,
  History,
  Plus,
  Search,
  Swords,
  UserPlus,
  Users,
  X,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  TIME_CONTROLS,
  type FriendRelationship,
  type FriendSearchResult,
  type FriendSummary,
  type MultiplayerLandingData,
} from "@/modules/multiplayer";
import {
  createRoomAction,
  joinRoomByCodeAction,
  removeFriendAction,
  respondFriendRequestAction,
  respondGameInvitationAction,
  searchFriendsAction,
  sendFriendRequestAction,
  sendGameInvitationAction,
  updatePrivacyAction,
} from "@/server/actions/multiplayer";

type Modal = "create" | "join" | null;

function formatWhen(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatusDot({ friend }: { friend: FriendSummary }) {
  if (friend.statusHidden) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className="size-2 rounded-full bg-muted-foreground/40" />
        Status hidden
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span
        className={
          friend.online
            ? "size-2 rounded-full bg-emerald-500"
            : "size-2 rounded-full bg-muted-foreground/40"
        }
      />
      {friend.online ? "Online" : "Offline"}
    </span>
  );
}

export function PlayFriendLanding({
  data,
}: {
  data: MultiplayerLandingData;
}) {
  const preferences = useUserPreferences();
  const router = useRouter();
  const [modal, setModal] = useState<Modal>(null);
  const [pending, setPending] = useState<string | null>(null);

  // Create room form
  const [colorPreference, setColorPreference] = useState<"white" | "black" | "random">("random");
  const [timeControlKey, setTimeControlKey] = useState(preferences.defaultTimeControl || "10+0");
  const [rated, setRated] = useState(false);
  const [isPublic, setIsPublic] = useState(false);

  // Join form
  const [joinCode, setJoinCode] = useState("");

  // Friend search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<FriendSearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);

  // Privacy
  const [allowFriendRequests, setAllowFriendRequests] = useState(data.privacy.allowFriendRequests);
  const [showOnlineStatus, setShowOnlineStatus] = useState(data.privacy.showOnlineStatus);

  const friendIds = useMemo(
    () => new Set(data.friends.map((friend) => friend.id)),
    [data.friends],
  );

  useEffect(() => {
    const id = window.setInterval(() => router.refresh(), 15_000);
    return () => window.clearInterval(id);
  }, [router]);

  async function handleCreateRoom(event: FormEvent) {
    event.preventDefault();
    setPending("create");
    const result = await createRoomAction({
      colorPreference,
      timeControlKey,
      rated,
      isPublic,
    });
    setPending(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setModal(null);
    router.push(`/play/friend/game/${result.data?.gameId}`);
  }

  async function handleJoinByCode(event: FormEvent) {
    event.preventDefault();
    setPending("join");
    const result = await joinRoomByCodeAction({ code: joinCode });
    setPending(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setModal(null);
    router.push(`/play/friend/game/${result.data?.gameId}`);
  }

  async function handleRespondInvitation(invitationId: string, accept: boolean) {
    setPending(`invite-${invitationId}`);
    const result = await respondGameInvitationAction({ invitationId, accept });
    setPending(null);
    if (!result.ok) {
      toast.error(result.error);
      router.refresh();
      return;
    }
    if (accept && result.data?.gameId) {
      router.push(`/play/friend/game/${result.data.gameId}`);
    } else {
      toast.success("Invitation declined.");
      router.refresh();
    }
  }

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    setSearching(true);
    const result = await searchFriendsAction({ query: searchQuery });
    setSearching(false);
    if (!result.ok) {
      toast.error(result.error);
      setSearchResults([]);
      return;
    }
    setSearchResults(result.data ?? []);
  }

  async function handleAddFriend(result: FriendSearchResult) {
    setPending(`add-${result.id}`);
    const response = await sendFriendRequestAction({ username: result.username });
    setPending(null);
    if (!response.ok) {
      toast.error(response.error);
      return;
    }
    toast.success(
      response.data?.autoAccepted
        ? `You and ${result.displayName} are now friends.`
        : `Friend request sent to ${result.displayName}.`,
    );
    setSearchResults((current) =>
      current?.map((row) =>
        row.id === result.id
          ? {
              ...row,
              relationship: response.data?.autoAccepted ? "friends" : "outgoing",
            }
          : row,
      ) ?? null,
    );
    router.refresh();
  }

  async function handleFriendRequest(requestId: string, accept: boolean) {
    setPending(`request-${requestId}`);
    const result = await respondFriendRequestAction({ requestId, accept });
    setPending(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(accept ? "Friend request accepted." : "Friend request declined.");
    router.refresh();
  }

  async function handleRemoveFriend(friend: FriendSummary) {
    if (!window.confirm(`Remove ${friend.displayName} from your friends?`)) return;
    setPending(`remove-${friend.id}`);
    const result = await removeFriendAction({ friendId: friend.id });
    setPending(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Friend removed.");
    router.refresh();
  }

  async function handleInviteFriend(friend: FriendSummary) {
    setPending(`game-invite-${friend.id}`);
    const result = await sendGameInvitationAction({ friendId: friend.id });
    setPending(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(
      `Invitation sent to ${friend.displayName}. Room code: ${result.data?.roomCode}.`,
    );
    router.refresh();
  }

  async function handleSavePrivacy() {
    setPending("privacy");
    const result = await updatePrivacyAction({
      allowFriendRequests,
      showOnlineStatus,
    });
    setPending(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Privacy settings saved.");
    router.refresh();
  }

  async function copyInviteLink(roomCode: string) {
    const link = `${window.location.origin}/play/friend/join/${roomCode}`;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Invite link copied.");
    } catch {
      toast.error("Could not copy the link. Copy the room code instead.");
    }
  }

  const relationshipLabel: Record<FriendRelationship, string> = {
    friends: "Friends",
    incoming: "Sent you a request",
    outgoing: "Request pending",
    none: "",
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={() => setModal("create")}>
          <Plus className="size-4" aria-hidden="true" />
          Create room
        </Button>
        <Button type="button" variant="outline" onClick={() => setModal("join")}>
          <Swords className="size-4" aria-hidden="true" />
          Join with code
        </Button>
        <Button type="button" variant="outline" asChild>
          <Link href="/play/friend/history">
            <History className="size-4" aria-hidden="true" />
            Game history
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Swords className="size-4" aria-hidden="true" />
                Your rooms &amp; games
              </CardTitle>
              <CardDescription>
                Private rooms are server-validated with authoritative clocks.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.activeGames.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No active rooms. Create a room or join with a friend&apos;s code.
                </p>
              ) : (
                data.activeGames.map((game) => (
                  <div
                    key={game.id}
                    className="flex flex-col gap-2 rounded-xl border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">
                          {game.opponentName
                            ? `vs ${game.opponentName}`
                            : "Waiting for opponent"}
                        </span>
                        <Badge variant={game.status === "IN_PROGRESS" ? "default" : "secondary"}>
                          {game.status === "IN_PROGRESS" ? "In progress" : "Waiting"}
                        </Badge>
                        {game.rated ? <Badge variant="outline">Rated</Badge> : null}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {game.timeControl.label}
                        {game.viewerColor
                          ? ` · You play ${game.viewerColor}`
                          : game.status === "PENDING"
                            ? " · You are hosting"
                            : ""}
                        {game.roomCode ? ` · Code ${game.roomCode}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {game.status === "PENDING" && game.roomCode ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => copyInviteLink(game.roomCode ?? "")}
                        >
                          <Copy className="size-3.5" aria-hidden="true" />
                          Copy link
                        </Button>
                      ) : null}
                      <Button type="button" size="sm" asChild>
                        <Link href={`/play/friend/game/${game.id}`}>
                          {game.status === "IN_PROGRESS" ? "Open game" : "Open room"}
                        </Link>
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {data.incomingInvitations.length > 0 ? (
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="text-base">Game invitations</CardTitle>
                <CardDescription>
                  Friends who invited you to a room.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.incomingInvitations.map((invitation) => (
                  <div
                    key={invitation.id}
                    className="flex flex-col gap-2 rounded-xl border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">
                        {invitation.sender.displayName} invited you
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {invitation.timeControl.label}
                        {invitation.rated ? " · Rated" : " · Casual"} · expires{" "}
                        {formatWhen(invitation.expiresAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={pending === `invite-${invitation.id}`}
                        onClick={() => handleRespondInvitation(invitation.id, true)}
                      >
                        Accept
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={pending === `invite-${invitation.id}`}
                        onClick={() => handleRespondInvitation(invitation.id, false)}
                      >
                        Decline
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="size-4" aria-hidden="true" />
                Friends
              </CardTitle>
              <CardDescription>
                Search by username, send requests, and invite friends to a room.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleSearch} className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search username"
                  aria-label="Search username"
                  maxLength={30}
                />
                <Button type="submit" variant="outline" disabled={searching}>
                  <Search className="size-4" aria-hidden="true" />
                  {searching ? "Searching…" : "Search"}
                </Button>
              </form>

              {searchResults !== null ? (
                <div className="space-y-2">
                  {searchResults.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No players matched that search.
                    </p>
                  ) : (
                    searchResults.map((result) => {
                      const alreadyFriend = friendIds.has(result.id);
                      const relationship = alreadyFriend ? "friends" : result.relationship;
                      return (
                        <div
                          key={result.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {result.displayName}
                              <span className="ml-1.5 text-xs text-muted-foreground">
                                @{result.username}
                              </span>
                            </p>
                            <StatusDot friend={result} />
                          </div>
                          {relationship === "none" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={pending === `add-${result.id}`}
                              onClick={() => handleAddFriend(result)}
                            >
                              <UserPlus className="size-3.5" aria-hidden="true" />
                              Add
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {relationshipLabel[relationship]}
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              ) : null}

              {data.incomingFriendRequests.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Incoming requests
                  </p>
                  {data.incomingFriendRequests.map((request) => (
                    <div
                      key={request.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                    >
                      <div>
                        <p className="text-sm font-medium">{request.user.displayName}</p>
                        <p className="text-xs text-muted-foreground">@{request.user.username}</p>
                      </div>
                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          disabled={pending === `request-${request.id}`}
                          onClick={() => handleFriendRequest(request.id, true)}
                        >
                          Accept
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={pending === `request-${request.id}`}
                          onClick={() => handleFriendRequest(request.id, false)}
                        >
                          Decline
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {data.friends.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  You have no friends yet. Search by username to send a request.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.friends.map((friend) => (
                    <div
                      key={friend.id}
                      className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {friend.displayName}
                          <span className="ml-1.5 text-xs text-muted-foreground">
                            @{friend.username}
                          </span>
                        </p>
                        <StatusDot friend={friend} />
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={pending === `game-invite-${friend.id}`}
                          onClick={() => handleInviteFriend(friend)}
                        >
                          Invite to game
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={pending === `remove-${friend.id}`}
                          onClick={() => handleRemoveFriend(friend)}
                          aria-label={`Remove ${friend.displayName}`}
                        >
                          <X className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {data.outgoingFriendRequests.length > 0 ? (
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Sent requests
                  </p>
                  {data.outgoingFriendRequests.map((request) => (
                    <p key={request.id} className="text-xs text-muted-foreground">
                      @{request.user.username} — pending
                    </p>
                  ))}
                </div>
              ) : null}

              {data.outgoingInvitations.length > 0 ? (
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Sent game invitations
                  </p>
                  {data.outgoingInvitations.map((invitation) => (
                    <p key={invitation.id} className="text-xs text-muted-foreground">
                      {invitation.recipient?.displayName ?? "Friend"} — {invitation.timeControl.label} —{" "}
                      {invitation.status.toLowerCase()}
                    </p>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>

          {data.publicGames.length > 0 ? (
            <Card className="shadow-none">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Eye className="size-4" aria-hidden="true" />
                  Watch public games
                </CardTitle>
                <CardDescription>
                  Spectators cannot affect live games.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.publicGames.map((game) => (
                  <div
                    key={game.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                  >
                    <div className="min-w-0 text-sm">
                      <p className="truncate font-medium">
                        {game.whiteName} vs {game.blackName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {game.timeControl.label}
                        {game.rated ? " · Rated" : ""}
                      </p>
                    </div>
                    <Button type="button" size="sm" variant="outline" asChild>
                      <Link href={`/play/friend/game/${game.id}`}>Watch</Link>
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {data.recentGames.length > 0 ? (
            <Card className="shadow-none">
              <CardHeader className="flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Recent games</CardTitle>
                  <CardDescription>Replay completed games move by move.</CardDescription>
                </div>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/play/friend/history">View all</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.recentGames.map((game) => (
                  <Link
                    key={game.id}
                    href={`/play/friend/history/${game.id}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 transition-colors hover:bg-muted/50"
                  >
                    <div className="min-w-0 text-sm">
                      <p className="truncate font-medium">
                        {game.whiteName} vs {game.blackName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {game.timeControl.label} · {game.terminationLabel ?? "Finished"} ·{" "}
                        {formatWhen(game.endedAt)}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-semibold tabular-nums">
                      {game.resultLabel ?? "*"}
                    </span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="space-y-6">
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="text-base">How private rooms work</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>Create a room, pick colors and a time control, then share the invite link or code.</p>
              <p>Both players mark ready to start. Moves and clocks are validated on the server.</p>
              <p>Refresh or reconnect at any time and the game restores from the server.</p>
            </CardContent>
          </Card>

          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="text-base">Privacy</CardTitle>
              <CardDescription>Control how other players see you.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-primary"
                  checked={allowFriendRequests}
                  onChange={(event) => setAllowFriendRequests(event.target.checked)}
                />
                <span>
                  <span className="font-medium">Allow friend requests</span>
                  <span className="block text-xs text-muted-foreground">
                    When off, other players cannot send you new requests.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-primary"
                  checked={showOnlineStatus}
                  onChange={(event) => setShowOnlineStatus(event.target.checked)}
                />
                <span>
                  <span className="font-medium">Show online status</span>
                  <span className="block text-xs text-muted-foreground">
                    When off, friends see your status as hidden.
                  </span>
                </span>
              </label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleSavePrivacy}
                disabled={pending === "privacy"}
              >
                Save privacy
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {modal === "create" ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-room-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !pending) setModal(null);
          }}
        >
          <Card className="w-full max-w-md shadow-xl">
            <CardHeader className="flex-row items-start justify-between gap-2">
              <div>
                <CardTitle id="create-room-title" className="text-lg">
                  Create private room
                </CardTitle>
                <CardDescription>Configure colors and clock before sharing.</CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setModal(null)}
                aria-label="Close"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateRoom} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="create-color">Play as</Label>
                  <select
                    id="create-color"
                    value={colorPreference}
                    onChange={(event) =>
                      setColorPreference(event.target.value as "white" | "black" | "random")
                    }
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="random">Random color</option>
                    <option value="white">White</option>
                    <option value="black">Black</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="create-time">Time control</Label>
                  <select
                    id="create-time"
                    value={timeControlKey}
                    onChange={(event) => setTimeControlKey(event.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {TIME_CONTROLS.map((option) => (
                      <option key={option.key} value={option.key}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={rated}
                    onChange={(event) => setRated(event.target.checked)}
                  />
                  <span>
                    Rated game
                    <span className="block text-xs text-muted-foreground">
                      Marks the game as rated in history.
                    </span>
                  </span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={isPublic}
                    onChange={(event) => setIsPublic(event.target.checked)}
                  />
                  <span>
                    Public spectating
                    <span className="block text-xs text-muted-foreground">
                      Anyone signed in can watch. Otherwise only people with the spectator link can watch.
                    </span>
                  </span>
                </label>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setModal(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={pending === "create"}>
                    {pending === "create" ? "Creating…" : "Create room"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {modal === "join" ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="join-room-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !pending) setModal(null);
          }}
        >
          <Card className="w-full max-w-sm shadow-xl">
            <CardHeader className="flex-row items-start justify-between gap-2">
              <div>
                <CardTitle id="join-room-title" className="text-lg">
                  Join a room
                </CardTitle>
                <CardDescription>Enter the room code shared by your friend.</CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setModal(null)}
                aria-label="Close"
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleJoinByCode} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="join-code">Room code</Label>
                  <Input
                    id="join-code"
                    value={joinCode}
                    onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                    placeholder="ABC123"
                    maxLength={12}
                    autoComplete="off"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setModal(null)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={pending === "join" || !joinCode.trim()}>
                    {pending === "join" ? "Joining…" : "Join room"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Clock className="size-3.5" aria-hidden="true" />
        Clocks run on the server. Closed rooms expire after 30 minutes.
        {data.incomingInvitations.length > 0 ? (
          <Link href="/play/friend" className="ml-2 underline">
            Refresh
          </Link>
        ) : null}
      </p>
    </div>
  );
}
