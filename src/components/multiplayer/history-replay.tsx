"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  Download,
  History,
  Info,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { CapturedPieces } from "@/components/chess/captured-pieces";
import {
  MoveHistory,
  type MoveHistoryEntry,
} from "@/components/chess/move-history";
import { ChessGame, uciToMoveInput } from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import { useMovePlayback } from "@/hooks/use-move-playback";
import type { GameHistoryDetail } from "@/modules/multiplayer";

export function HistoryReplay({ game }: { game: GameHistoryDetail }) {
  const totalPlies = game.moves.length;
  const [currentPly, setCurrentPly] = useState(totalPlies);
  const [manualOrientation, setManualOrientation] = useState<"white" | "black" | null>(
    null,
  );

  const playback = useMovePlayback({
    currentPly,
    totalPlies,
    onGoToPly: setCurrentPly,
    resetKey: game.id,
  });

  const fens = useMemo(() => {
    const positions = [game.initialFen];
    const chess = new ChessGame(game.initialFen);
    for (const move of game.moves) {
      const input = uciToMoveInput(move.uci);
      if (!input) break;
      const result = chess.tryMove(input);
      if (!result.ok) break;
      positions.push(chess.fen);
    }
    while (positions.length <= totalPlies) {
      positions.push(positions[positions.length - 1]);
    }
    return positions;
  }, [game.initialFen, game.moves, totalPlies]);

  const captured = useMemo(() => {
    const chess = new ChessGame(game.initialFen);
    for (let index = 0; index < currentPly && index < game.moves.length; index += 1) {
      const input = uciToMoveInput(game.moves[index].uci);
      if (!input) break;
      const result = chess.tryMove(input);
      if (!result.ok) break;
    }
    return chess.capturedPieces();
  }, [currentPly, game.initialFen, game.moves]);

  const entries = useMemo<MoveHistoryEntry[]>(
    () =>
      game.moves.map((move) => ({
        ply: move.ply,
        moveNumber: move.moveNumber,
        color: move.color,
        san: move.san,
      })),
    [game.moves],
  );

  const fen = fens[Math.min(currentPly, fens.length - 1)] ?? game.initialFen;
  const lastMove =
    currentPly > 0
      ? {
          from: game.moves[currentPly - 1]?.from as Square,
          to: game.moves[currentPly - 1]?.to as Square,
        }
      : null;
  const orientation = manualOrientation ?? (game.viewerColor ?? "white");

  const infoPanel = (
    <div className="space-y-4 text-sm">
      <div className="rounded-xl border border-border bg-card p-3">
        <p className="font-semibold">
          {game.whiteName} vs {game.blackName}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {game.resultLabel ?? "*"} · {game.terminationLabel ?? "Finished"}
        </p>
        <p className="text-xs text-muted-foreground">
          {game.timeControl.label} · {game.rated ? "Rated" : "Casual"} ·{" "}
          {game.plies} plies
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" asChild>
          <a href={`/api/multiplayer/games/${game.id}/pgn`} download>
            <Download className="size-3.5" aria-hidden="true" />
            Export PGN
          </a>
        </Button>
        <Button size="sm" variant="outline" asChild>
          <Link href="/play/friend/history">All games</Link>
        </Button>
        <Button size="sm" variant="ghost" asChild>
          <Link href="/play/friend">Play a Friend</Link>
        </Button>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Captured at move {currentPly}
        </p>
        <CapturedPieces captured={captured} />
      </div>
    </div>
  );

  const movesPanel = (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Select any move to jump to that position.
      </p>
      <MoveHistory
        entries={entries}
        currentPly={currentPly > 0 ? currentPly : null}
        onSelectPly={(ply) => playback.goToPly(ply)}
        emptyMessage="This game has no moves."
        scrollClassName="max-h-[26rem]"
      />
    </div>
  );

  return (
    <UniversalChessWorkspace
      fen={fen}
      orientation={orientation}
      onFlip={() => {
        const current = orientation;
        setManualOrientation(current === "white" ? "black" : "white");
      }}
      isManualOrientation={manualOrientation !== null}
      onReturnToAutoOrientation={() => setManualOrientation(null)}
      interactive={false}
      lastMove={lastMove}
      showEvaluationBar={false}
      topBar={
        <div className="flex min-w-0 items-center gap-2">
          <Button variant="ghost" size="icon-sm" asChild>
            <Link href="/play/friend/history" aria-label="Back to game history">
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Link>
          </Button>
          <span className="truncate text-sm font-medium">
            {game.whiteName} vs {game.blackName}
          </span>
          <Badge variant="outline">{game.resultLabel ?? "*"}</Badge>
          <Badge variant="secondary" className="hidden sm:inline-flex">
            {game.timeControl.label}
          </Badge>
        </div>
      }
      controls={{
        currentPly,
        totalPlies,
        onFirst: () => playback.goToPly(0),
        onPrevious: () => playback.goToPly(Math.max(0, currentPly - 1)),
        onNext: () => playback.goToPly(Math.min(totalPlies, currentPly + 1)),
        onLast: () => playback.goToPly(totalPlies),
        canGoPrevious: currentPly > 0,
        canGoNext: currentPly < totalPlies,
        playing: playback.playing,
        onPlayToggle: playback.toggle,
        playbackSpeed: playback.speed,
        onPlaybackSpeedChange: playback.setSpeed,
      }}
      sidePanelTitle={
        <span className="text-sm font-semibold">Replay</span>
      }
      sidePanel={
        <div className="space-y-4">
          {infoPanel}
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Moves
            </p>
            {movesPanel}
          </div>
        </div>
      }
      panels={[
        {
          id: "moves",
          label: "Moves",
          description: "Jump to any move in the game",
          icon: <History className="size-4" aria-hidden="true" />,
          content: movesPanel,
        },
        {
          id: "info",
          label: "Game info & PGN",
          description: "Result, captured pieces, and PGN export",
          icon: <Info className="size-4" aria-hidden="true" />,
          content: infoPanel,
        },
      ]}
      instruction={
        <div className="flex h-full flex-col justify-center rounded-xl border border-border bg-card px-3 py-2 text-center">
          <p className="text-sm font-medium">
            {currentPly === 0
              ? "Starting position"
              : `Move ${Math.ceil(currentPly / 2)} · ${game.moves[currentPly - 1]?.san}`}
          </p>
          <p className="text-xs text-muted-foreground">
            {game.whiteName} vs {game.blackName} · {game.resultLabel ?? "*"} ·{" "}
            {game.terminationLabel ?? "Finished"}
          </p>
        </div>
      }
    />
  );
}
