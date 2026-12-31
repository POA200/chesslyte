"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ChevronLeft,
  Clock,
  Copy,
  Download,
  Flag,
  Handshake,
  History,
  RefreshCw,
  Repeat2,
  Shield,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { useUserPreferences } from "@/components/providers/user-preferences-provider";
import { CapturedPieces } from "@/components/chess/captured-pieces";
import {
  MoveHistory,
  type MoveHistoryEntry,
} from "@/components/chess/move-history";
import { PIECE_VALUE, type MoveInput } from "@/modules/chess/game";
import type { PieceType, Square } from "@/modules/chess/types";
import {
  effectiveClockMs,
  formatClockMs,
  type MultiplayerColor,
  type MultiplayerGameState,
  type MultiplayerPlayerInfo,
} from "@/modules/multiplayer";
import {
  cancelRematchAction,
  offerDrawAction,
  requestRematchAction,
  resignAction,
  respondDrawAction,
  submitMoveAction,
} from "@/server/actions/multiplayer";

interface LiveGameViewProps {
  state: MultiplayerGameState;
  currentUserId: string;
  receivedAt: number;
  spectatorQuery: string;
  connection: "live" | "reconnecting" | "loading";
  applyState: (state: MultiplayerGameState) => void;
  refreshState: () => void;
}

function LiveClock({
  remainingMs,
  running,
  turnStartedAt,
  serverNowMs,
  receivedAt,
}: {
  remainingMs: number | null;
  running: boolean;
  turnStartedAt: string | null;
  serverNowMs: number;
  receivedAt: number;
}) {
  const [driftMs, setDriftMs] = useState(0);
  useEffect(() => {
    if (!running || remainingMs === null) return;
    const id = window.setInterval(() => {
      setDriftMs(Date.now() - receivedAt);
    }, 100);
    return () => window.clearInterval(id);
  }, [running, remainingMs, receivedAt]);

  const turnStartedMs = turnStartedAt ? Date.parse(turnStartedAt) : null;
  const estimatedServerNow = serverNowMs + driftMs;
  const displayed = effectiveClockMs(
    remainingMs,
    running,
    turnStartedMs,
    estimatedServerNow,
  );
  const low =
    running && displayed !== null && displayed > 0 && displayed < 20_000;
  return (
    <span
      className={
        "inline-flex min-w-[3.25rem] justify-end rounded-md px-1.5 py-0.5 font-mono text-sm font-semibold tabular-nums " +
        (running
          ? low
            ? "bg-destructive/15 text-destructive"
            : "bg-primary/10 text-primary"
          : "text-muted-foreground")
      }
    >
      {formatClockMs(displayed)}
    </span>
  );
}

function PlayerLine({
  color,
  player,
  active,
  remainingMs,
  running,
  state,
  receivedAt,
}: {
  color: MultiplayerColor;
  player: MultiplayerPlayerInfo;
  active: boolean;
  remainingMs: number | null;
  running: boolean;
  state: MultiplayerGameState;
  receivedAt: number;
}) {
  const name = player.displayName ?? (color === "white" ? "White" : "Black");
  return (
    <div className="flex min-h-6 items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-1.5">
        <span
          className={
            "size-2 shrink-0 rounded-full " +
            (player.connected
              ? "bg-emerald-500"
              : player.presenceHidden
                ? "bg-muted-foreground/40"
                : "bg-amber-500")
          }
          title={
            player.connected
              ? "Connected"
              : player.presenceHidden
                ? "Presence hidden"
                : "Disconnected"
          }
        />
        <span className="truncate text-xs font-medium">{name}</span>
        {player.isViewer ? (
          <span className="text-[0.65rem] text-muted-foreground">You</span>
        ) : null}
        <span className="text-[0.65rem] uppercase text-muted-foreground">
          {color === "white" ? "White" : "Black"}
        </span>
        {active ? (
          <span className="size-1.5 rounded-full bg-primary" aria-label="Clock running" />
        ) : null}
      </div>
      <LiveClock
        key={state.serverNowMs}
        remainingMs={remainingMs}
        running={running}
        turnStartedAt={state.turnStartedAt}
        serverNowMs={state.serverNowMs}
        receivedAt={receivedAt}
      />
    </div>
  );
}

function connectionLabel(connection: LiveGameViewProps["connection"]): string {
  if (connection === "live") return "Live";
  if (connection === "reconnecting") return "Reconnecting";
  return "Connecting";
}

export function LiveGameView({
  state,
  currentUserId,
  receivedAt,
  spectatorQuery,
  connection,
  applyState,
  refreshState,
}: LiveGameViewProps) {
  const router = useRouter();
  const preferences = useUserPreferences();
  const viewerColor: MultiplayerColor | null =
    state.viewerRole === "white" || state.viewerRole === "black"
      ? state.viewerRole
      : null;
  const isPlayer = viewerColor !== null;
  const isFinished =
    state.status === "COMPLETED" || state.status === "ABANDONED";
  const [manualOrientation, setManualOrientation] = useState<MultiplayerColor | null>(null);
  const autoOrientation: MultiplayerColor = viewerColor ?? "white";
  const orientation = manualOrientation ?? autoOrientation;
  const [pending, setPending] = useState<string | null>(null);
  const announcedCheckPly = useRef<number | null>(null);

  const myTurn =
    state.status === "IN_PROGRESS" &&
    viewerColor !== null &&
    state.turn === viewerColor;
  const interactive = myTurn && pending !== "move";
  const shouldConfirmResignation = () =>
    !preferences.confirmResignation ||
    window.confirm("Resign this game? Your opponent will win immediately.");
  const shouldConfirmDrawOffer = () =>
    !preferences.confirmDrawOffers ||
    window.confirm("Offer a draw to your opponent?");

  useEffect(() => {
    if (state.status === "IN_PROGRESS" && state.inCheck && myTurn) {
      if (announcedCheckPly.current !== state.moves.length) {
        announcedCheckPly.current = state.moves.length;
        toast.warning("Check!");
      }
    }
  }, [state.status, state.inCheck, state.moves.length, myTurn]);

  useEffect(() => {
    if (state.rematchGameId && isPlayer) {
      router.replace(`/play/friend/game/${state.rematchGameId}`);
    }
  }, [state.rematchGameId, isPlayer, router]);

  const whiteName = state.white.displayName ?? "White";
  const blackName = state.black.displayName ?? "Black";

  const moveEntries = useMemo<MoveHistoryEntry[]>(
    () =>
      state.moves.map((move) => ({
        ply: move.ply,
        moveNumber: move.moveNumber,
        color: move.color,
        san: move.san,
      })),
    [state.moves],
  );

  const capturedMaterial = useMemo(() => {
    const value = (pieces: readonly PieceType[]) =>
      pieces.reduce((total, piece) => total + PIECE_VALUE[piece], 0);
    const whiteMaterial = value(state.capturedByWhite);
    const blackMaterial = value(state.capturedByBlack);
    return {
      byWhite: state.capturedByWhite,
      byBlack: state.capturedByBlack,
      whiteMaterial,
      blackMaterial,
      whiteAdvantage: whiteMaterial - blackMaterial,
    };
  }, [state.capturedByWhite, state.capturedByBlack]);

  const runAction = async (
    key: string,
    action: () => Promise<
      | { ok: true; state: MultiplayerGameState }
      | { ok: false; error: string; state?: MultiplayerGameState }
    >,
  ) => {
    setPending(key);
    try {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        if (result.state) applyState(result.state);
        else refreshState();
        return null;
      }
      applyState(result.state);
      return result;
    } catch {
      toast.error("Network error. Reconnecting…");
      refreshState();
      return null;
    } finally {
      setPending(null);
    }
  };

  const handleMove = (input: MoveInput): boolean => {
    if (!interactive) return false;
    setPending("move");
    void submitMoveAction({
      gameId: state.id,
      from: input.from,
      to: input.to,
      promotion: input.promotion,
      expectedPly: state.moves.length,
    })
      .then((result) => {
        if (!result.ok) {
          toast.error(result.error);
          refreshState();
          return;
        }
        applyState(result.state);
      })
      .catch(() => {
        toast.error("Network error. Reconnecting…");
        refreshState();
      })
      .finally(() => setPending(null));
    return true;
  };

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied.`);
    } catch {
      toast.error(`Could not copy the ${label.toLowerCase()}.`);
    }
  };

  const spectatorLink = state.spectatorCode
    ? `${window.location.origin}/play/friend/game/${state.id}?spectate=${encodeURIComponent(state.spectatorCode)}`
    : null;
  const inviteLink = state.roomCode
    ? `${window.location.origin}/play/friend/join/${state.roomCode}`
    : null;
  const pgnHref = `/api/multiplayer/games/${state.id}/pgn${spectatorQuery}`;

  const resultHeadline =
    state.result === "WHITE_WIN"
      ? `${whiteName} wins`
      : state.result === "BLACK_WIN"
        ? `${blackName} wins`
        : state.result === "DRAW"
          ? "Draw"
          : state.status === "ABANDONED"
            ? "Game abandoned"
            : "Game ended";
  const resultDetail = [state.resultLabel, state.terminationLabel]
    .filter(Boolean)
    .join(" · ");

  const statusLine = (() => {
    if (state.status === "IN_PROGRESS") {
      if (pending === "move") return "Sending move…";
      if (!isPlayer) return "Spectating — live";
      if (state.inCheck) return myTurn ? "Check! Your move" : "Check!";
      return myTurn ? "Your move" : "Opponent's move";
    }
    return resultDetail || "Game over";
  })();

  const topColor: MultiplayerColor = orientation === "white" ? "black" : "white";
  const bottomColor: MultiplayerColor = orientation;
  const topPlayer = topColor === "white" ? state.white : state.black;
  const bottomPlayer = bottomColor === "white" ? state.white : state.black;
  const topTime = topColor === "white" ? state.whiteTimeMs : state.blackTimeMs;
  const bottomTime = bottomColor === "white" ? state.whiteTimeMs : state.blackTimeMs;
  const clockEnabled = state.clockActive;
  const topRunning = clockEnabled && state.turn === topColor;
  const bottomRunning = clockEnabled && state.turn === bottomColor;

  const canRematch = state.status === "COMPLETED";
  const rematchState = state.rematchGameId
    ? "redirecting"
    : state.rematchRequestedBy === currentUserId
      ? "requested-by-me"
      : state.rematchRequestedBy
        ? "requested-by-opponent"
        : "idle";

  const rematchControls = (
    <div className="space-y-2 text-sm">
      {!isPlayer ? (
        <p className="text-muted-foreground">
          Spectators cannot request rematches.
        </p>
      ) : !canRematch ? (
        <p className="text-muted-foreground">
          Rematch is unavailable for this game.
        </p>
      ) : rematchState === "redirecting" ? (
        <p className="text-muted-foreground">Starting rematch…</p>
      ) : rematchState === "requested-by-me" ? (
        <>
          <p className="text-muted-foreground">
            Rematch requested — waiting for your opponent.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pending === "cancel-rematch"}
            onClick={() =>
              void runAction("cancel-rematch", () =>
                cancelRematchAction({ gameId: state.id }),
              )
            }
          >
            Cancel rematch request
          </Button>
        </>
      ) : rematchState === "requested-by-opponent" ? (
        <>
          <p className="text-muted-foreground">
            Your opponent wants a rematch.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={pending === "rematch"}
              onClick={() =>
                void runAction("rematch", () =>
                  requestRematchAction({ gameId: state.id }),
                )
              }
            >
              Accept rematch
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending === "cancel-rematch"}
              onClick={() =>
                void runAction("cancel-rematch", () =>
                  cancelRematchAction({ gameId: state.id }),
                )
              }
            >
              Decline
            </Button>
          </div>
        </>
      ) : (
        <Button
          type="button"
          size="sm"
          disabled={pending === "rematch"}
          onClick={() =>
            void runAction("rematch", () =>
              requestRematchAction({ gameId: state.id }),
            )
          }
        >
          <Repeat2 className="size-3.5" aria-hidden="true" />
          Request rematch
        </Button>
      )}
    </div>
  );

  const actionPanel = isFinished ? (
    <div className="space-y-3">
      <div className="rounded-xl border border-border bg-card p-3">
        <p className="font-medium">{resultHeadline}</p>
        {resultDetail ? (
          <p className="text-xs text-muted-foreground">{resultDetail}</p>
        ) : null}
      </div>
      {rematchControls}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" asChild>
          <a href={pgnHref} download>
            <Download className="size-3.5" aria-hidden="true" />
            Export PGN
          </a>
        </Button>
        {isPlayer ? (
          <Button type="button" size="sm" variant="outline" asChild>
            <Link href={`/play/friend/history/${state.id}`}>
              <History className="size-3.5" aria-hidden="true" />
              Open replay
            </Link>
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="ghost" asChild>
          <Link href="/play/friend">Back to Play a Friend</Link>
        </Button>
      </div>
    </div>
  ) : (
    <div className="space-y-3">
      <div className="space-y-2">
        {state.drawOfferedBy === currentUserId ? (
          <>
            <p className="text-xs text-muted-foreground">
              Draw offer sent. Waiting for your opponent.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pending === "draw"}
              onClick={() => {
                if (!shouldConfirmDrawOffer()) return;
                void runAction("draw", () =>
                  offerDrawAction({ gameId: state.id }),
                );
              }}
            >
              Cancel draw offer
            </Button>
          </>
        ) : state.drawOfferedBy ? (
          <>
            <p className="text-xs font-medium">Opponent offers a draw.</p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                disabled={pending === "draw-response"}
                onClick={() =>
                  void runAction("draw-response", () =>
                    respondDrawAction({ gameId: state.id, accept: true }),
                  )
                }
              >
                Accept draw
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pending === "draw-response"}
                onClick={() =>
                  void runAction("draw-response", () =>
                    respondDrawAction({ gameId: state.id, accept: false }),
                  )
                }
              >
                Decline
              </Button>
            </div>
          </>
        ) : isPlayer ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={pending === "draw"}
            onClick={() => {
              if (!shouldConfirmDrawOffer()) return;
              void runAction("draw", () =>
                offerDrawAction({ gameId: state.id }),
              );
            }}
          >
            <Handshake className="size-3.5" aria-hidden="true" />
            Offer draw
          </Button>
        ) : null}
      </div>
      {isPlayer ? (
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={pending === "resign"}
          onClick={() => {
            if (!shouldConfirmResignation()) return;
            void runAction("resign", () => resignAction({ gameId: state.id }));
          }}
        >
          <Flag className="size-3.5" aria-hidden="true" />
          Resign
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">
          Spectator mode — moves and actions are disabled.
        </p>
      )}
    </div>
  );

  const sharePanel = (
    <div className="space-y-2 text-xs">
      {state.roomCode ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">Room code</span>
          <div className="flex items-center gap-1.5">
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              {state.roomCode}
            </code>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={() => copyText("Room code", state.roomCode ?? "")}
              aria-label="Copy room code"
            >
              <Copy className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}
      {inviteLink && state.status === "PENDING" ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full"
          onClick={() => copyText("Invite link", inviteLink)}
        >
          <Copy className="size-3.5" aria-hidden="true" />
          Copy invite link
        </Button>
      ) : null}
      {spectatorLink ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full"
          onClick={() => copyText("Spectator link", spectatorLink)}
        >
          <Copy className="size-3.5" aria-hidden="true" />
          Copy spectator link
        </Button>
      ) : null}
      {state.isPublic ? (
        <p className="text-muted-foreground">
          This game is public: signed-in players can watch from Play a Friend.
        </p>
      ) : state.spectatorCode ? (
        <p className="text-muted-foreground">
          Only people with the spectator link can watch this private game.
        </p>
      ) : null}
      <p className="text-muted-foreground">
        {state.timeControl.label}
        {state.rated ? " · Rated" : " · Casual"}
      </p>
    </div>
  );

  const movesPanel = (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Captured pieces
        </p>
        <CapturedPieces captured={capturedMaterial} />
      </div>
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Moves
        </p>
        <MoveHistory
          entries={moveEntries}
          currentPly={state.moves.length > 0 ? state.moves.length : null}
          emptyMessage="No moves yet."
          scrollClassName="max-h-72"
        />
      </div>
    </div>
  );

  const sidePanel = (
    <div className="space-y-4">
      {isFinished ? (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
          <p className="text-base font-semibold">{resultHeadline}</p>
          {resultDetail ? (
            <p className="text-xs text-muted-foreground">{resultDetail}</p>
          ) : null}
        </div>
      ) : null}
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {isFinished ? "Rematch & export" : "Actions"}
        </h2>
        {actionPanel}
      </section>
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Game details
        </h2>
        {sharePanel}
      </section>
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Moves & captures
        </h2>
        {movesPanel}
      </section>
    </div>
  );

  const compactExtra = (
    <div className="flex items-center gap-1 xl:hidden">
      {isFinished ? (
        <>
          {isPlayer && canRematch && rematchState === "idle" ? (
            <Button
              type="button"
              size="sm"
              disabled={pending === "rematch"}
              onClick={() =>
                void runAction("rematch", () =>
                  requestRematchAction({ gameId: state.id }),
                )
              }
              className="h-10 sm:h-11"
            >
              <Repeat2 className="size-4" aria-hidden="true" />
              Rematch
            </Button>
          ) : null}
          {isPlayer && canRematch && rematchState === "requested-by-opponent" ? (
            <Button
              type="button"
              size="sm"
              disabled={pending === "rematch"}
              onClick={() =>
                void runAction("rematch", () =>
                  requestRematchAction({ gameId: state.id }),
                )
              }
              className="h-10 sm:h-11"
            >
              Accept rematch
            </Button>
          ) : null}
          <Button type="button" size="sm" variant="outline" asChild className="h-10 sm:h-11">
            <a href={pgnHref} download>
              <Download className="size-4" aria-hidden="true" />
              PGN
            </a>
          </Button>
        </>
      ) : isPlayer ? (
        <>
          {state.drawOfferedBy && state.drawOfferedBy !== currentUserId ? (
            <Button
              type="button"
              size="sm"
              disabled={pending === "draw-response"}
              onClick={() =>
                void runAction("draw-response", () =>
                  respondDrawAction({ gameId: state.id, accept: true }),
                )
              }
              className="h-10 sm:h-11"
            >
              Accept draw
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={
                pending === "draw" || state.drawOfferedBy === currentUserId
              }
              onClick={() => {
                if (!shouldConfirmDrawOffer()) return;
                void runAction("draw", () =>
                  offerDrawAction({ gameId: state.id }),
                );
              }}
              className="h-10 sm:h-11"
            >
              <Handshake className="size-4" aria-hidden="true" />
              {state.drawOfferedBy === currentUserId ? "Draw sent" : "Draw"}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="destructive"
            disabled={pending === "resign"}
            onClick={() => {
              if (!shouldConfirmResignation()) return;
              void runAction("resign", () => resignAction({ gameId: state.id }));
            }}
            className="h-10 sm:h-11"
          >
            <Flag className="size-4" aria-hidden="true" />
            Resign
          </Button>
        </>
      ) : null}
    </div>
  );

  return (
    <UniversalChessWorkspace
      fen={state.fen}
      orientation={orientation}
      onFlip={() =>
        setManualOrientation(orientation === "white" ? "black" : "white")
      }
      isManualOrientation={manualOrientation !== null}
      onReturnToAutoOrientation={() => setManualOrientation(null)}
      onMove={handleMove}
      interactive={interactive}
      lastMove={
        state.lastMove
          ? {
              from: state.lastMove.from as Square,
              to: state.lastMove.to as Square,
            }
          : null
      }
      checkSquare={state.checkSquare as Square | null}
      showEvaluationBar={false}
      disableAiContext
      topBar={
        <div className="flex min-w-0 items-center gap-2">
          <Button type="button" variant="ghost" size="icon-sm" asChild>
            <Link href="/play/friend" aria-label="Back to Play a Friend">
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Link>
          </Button>
          <span className="truncate text-sm font-medium">
            {whiteName} vs {blackName}
          </span>
          <Badge variant="outline">{state.timeControl.label}</Badge>
          {state.rated ? <Badge variant="secondary">Rated</Badge> : null}
          {!isPlayer ? <Badge variant="secondary">Spectator</Badge> : null}
        </div>
      }
      topBarActions={
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span
            className={
              connection === "live"
                ? "size-2 rounded-full bg-emerald-500"
                : "size-2 rounded-full bg-amber-500"
            }
          />
          <span className="hidden sm:inline">{connectionLabel(connection)}</span>
        </span>
      }
      instruction={
        <div className="flex h-full flex-col justify-between rounded-xl border border-border bg-card px-3 py-2">
          <PlayerLine
            color={topColor}
            player={topPlayer}
            active={topRunning}
            remainingMs={topTime}
            running={topRunning}
            state={state}
            receivedAt={receivedAt}
          />
          <div
            className={
              "truncate text-center text-[0.7rem] font-medium " +
              (state.inCheck && !isFinished
                ? "text-destructive"
                : myTurn && !isFinished
                  ? "text-primary"
                  : "text-muted-foreground")
            }
            aria-live="polite"
          >
            {statusLine}
          </div>
          <PlayerLine
            color={bottomColor}
            player={bottomPlayer}
            active={bottomRunning}
            remainingMs={bottomTime}
            running={bottomRunning}
            state={state}
            receivedAt={receivedAt}
          />
        </div>
      }
      controls={{
        extra: compactExtra,
      }}
      sidePanelTitle={
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold">
            {isFinished ? "Game over" : "Live game"}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            {isPlayer ? (
              <>
                <Shield className="size-3.5" aria-hidden="true" />
                {viewerColor === "white" ? "White" : "Black"}
              </>
            ) : (
              <>
                <Users className="size-3.5" aria-hidden="true" />
                Spectating
              </>
            )}
          </span>
        </div>
      }
      sidePanel={sidePanel}
      panels={[
        {
          id: "game",
          label: isFinished ? "Game over & rematch" : "Game actions",
          description: "Actions, sharing, and result details",
          icon: <Clock className="size-4" aria-hidden="true" />,
          content: (
            <div className="space-y-4">
              {isFinished ? (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
                  <p className="font-semibold">{resultHeadline}</p>
                  {resultDetail ? (
                    <p className="text-xs text-muted-foreground">{resultDetail}</p>
                  ) : null}
                </div>
              ) : null}
              {actionPanel}
              {sharePanel}
            </div>
          ),
        },
        {
          id: "moves",
          label: "Moves & captured pieces",
          description: "Full move history and captured material",
          icon: <History className="size-4" aria-hidden="true" />,
          content: movesPanel,
        },
      ]}
      boardOverlay={
        isFinished ? (
          <div className="pointer-events-none absolute inset-x-2 top-2 flex justify-center">
            <div className="rounded-lg border border-border bg-card/95 px-3 py-1.5 text-center shadow-sm backdrop-blur">
              <p className="text-sm font-semibold">{resultHeadline}</p>
              {resultDetail ? (
                <p className="text-[0.7rem] text-muted-foreground">{resultDetail}</p>
              ) : null}
            </div>
          </div>
        ) : state.inCheck && myTurn ? (
          <div className="pointer-events-none absolute inset-x-2 top-2 flex justify-center">
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-1 text-xs font-semibold text-destructive shadow-sm">
              Check!
            </div>
          </div>
        ) : connection === "reconnecting" ? (
          <div className="pointer-events-none absolute inset-x-2 top-2 flex justify-center">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card/95 px-3 py-1 text-xs text-muted-foreground shadow-sm">
              <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" />
              Reconnecting…
            </div>
          </div>
        ) : null
      }
    />
  );
}
