"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { FriendSummary, MultiplayerGameState } from "@/modules/multiplayer";
import { LiveGameView } from "@/components/multiplayer/live-game-view";
import { WaitingRoom } from "@/components/multiplayer/waiting-room";

interface GameViewProps {
  gameId: string;
  currentUserId: string;
  spectatorCode: string | null;
  friends: FriendSummary[];
}

type ConnectionState = "live" | "reconnecting" | "loading";

export function GameView({
  gameId,
  currentUserId,
  spectatorCode,
  friends,
}: GameViewProps) {
  const [state, setState] = useState<MultiplayerGameState | null>(null);
  const [receivedAt, setReceivedAt] = useState(() => Date.now());
  const [connection, setConnection] = useState<ConnectionState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const hasStateRef = useRef(false);

  const spectatorQuery = spectatorCode
    ? `?spectate=${encodeURIComponent(spectatorCode)}`
    : "";

  const applyState = useCallback((next: MultiplayerGameState) => {
    hasStateRef.current = true;
    setState(next);
    setReceivedAt(Date.now());
    setError(null);
    setLoading(false);
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/multiplayer/games/${gameId}${spectatorQuery}`,
        { cache: "no-store" },
      );
      const payload = (await response.json().catch(() => null)) as
        | { state?: MultiplayerGameState; error?: string }
        | null;
      if (!response.ok || !payload?.state) {
        const message = payload?.error ?? "Could not load this game.";
        if (!hasStateRef.current) setError(message);
        setLoading(false);
        if (response.status === 403 || response.status === 404) {
          setConnection("live");
        }
        return;
      }
      applyState(payload.state);
      setConnection("live");
    } catch {
      setConnection("reconnecting");
      setLoading(false);
      if (!hasStateRef.current) {
        setError("Could not reach the game server. Reconnecting…");
      }
    }
  }, [applyState, gameId, spectatorQuery]);

  useEffect(() => {
    let cancelled = false;
    let source: EventSource | null = null;
    let pollId: number | undefined;

    async function start() {
      await fetchState();
      if (cancelled) return;
      source = new EventSource(
        `/api/multiplayer/games/${gameId}/stream${spectatorQuery}`,
      );
      source.addEventListener("open", () => {
        if (!cancelled) setConnection("live");
      });
      source.addEventListener("state", (event) => {
        if (cancelled) return;
        const message = event as MessageEvent<string>;
        try {
          const parsed = JSON.parse(message.data) as MultiplayerGameState;
          applyState(parsed);
          setConnection("live");
        } catch {
          // Ignore malformed frames and wait for the next update.
        }
      });
      source.addEventListener("error", (event) => {
        if (cancelled) return;
        const message = event as MessageEvent<string>;
        if (typeof message.data === "string") {
          try {
            const parsed = JSON.parse(message.data) as { error?: string };
            if (parsed.error && !hasStateRef.current) setError(parsed.error);
          } catch {
            // Ignore malformed error frames.
          }
          source?.close();
          return;
        }
        setConnection("reconnecting");
        void fetchState();
      });
      pollId = window.setInterval(() => {
        if (cancelled) return;
        if (!source || source.readyState !== EventSource.OPEN) {
          setConnection("reconnecting");
          void fetchState();
        }
      }, 5000);
    }

    void start();
    return () => {
      cancelled = true;
      source?.close();
      if (pollId) window.clearInterval(pollId);
    };
  }, [applyState, fetchState, gameId, spectatorQuery]);

  const refreshState = useCallback(() => {
    void fetchState();
  }, [fetchState]);

  if (!state && loading) {
    return (
      <div className="mx-auto max-w-md py-10">
        <Card className="shadow-none">
          <CardContent className="flex items-center gap-3 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Loading game…
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="mx-auto max-w-lg py-6">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle>Game unavailable</CardTitle>
            <CardDescription>{error ?? "This game could not be loaded."}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={refreshState}>
              <RefreshCw className="size-4" aria-hidden="true" />
              Try again
            </Button>
            <Button asChild>
              <Link href="/play/friend">Back to Play a Friend</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (
    state.status === "PENDING" ||
    (state.status === "ABANDONED" && state.moves.length === 0)
  ) {
    return (
      <WaitingRoom
        state={state}
        currentUserId={currentUserId}
        connection={connection}
        friends={friends}
        applyState={applyState}
        refreshState={refreshState}
      />
    );
  }

  return (
    <LiveGameView
      state={state}
      currentUserId={currentUserId}
      receivedAt={receivedAt}
      spectatorQuery={spectatorQuery}
      connection={connection}
      applyState={applyState}
      refreshState={refreshState}
    />
  );
}
