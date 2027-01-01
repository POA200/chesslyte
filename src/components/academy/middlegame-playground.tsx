"use client";

import { useUserPreferences } from "@/components/providers/user-preferences-provider";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Chess } from "chess.js";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Cpu,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { EnginePanel } from "@/components/analysis/engine-panel";
import {
  BOARD_THEMES,
  boardThemeNameFromSetting,
} from "@/components/chess/board-theme";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
import { MoveHistory, type MoveHistoryEntry } from "@/components/chess/move-history";
import { usePositionAnalysis } from "@/hooks/use-position-analysis";
import { useStockfish } from "@/hooks/use-stockfish";
import { replayAcademyMoves } from "@/modules/academy/chess";
import {
  getStatusForFen,
  parseUciMove,
  promotionToSymbol,
  sideToMoveFromFen,
  type MoveInput,
} from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import { toWhitePerspective } from "@/modules/engine/evaluation";
import type { EngineScore } from "@/modules/engine/types";
import { cn } from "@/lib/utils";

const LIVE_ANALYSIS_DESKTOP = {
  depth: 11,
  movetimeMs: 700,
  multiPV: 2,
  skillLevel: 20,
};

const LIVE_ANALYSIS_MOBILE = {
  depth: 8,
  movetimeMs: 450,
  multiPV: 1,
  skillLevel: 20,
};

const ENGINE_OPTIONS = [
  { value: 0, label: "Beginner (0)" },
  { value: 4, label: "Club (4)" },
  { value: 8, label: "Intermediate (8)" },
  { value: 12, label: "Strong (12)" },
  { value: 16, label: "Expert (16)" },
  { value: 20, label: "Maximum (20)" },
];

export interface PlaygroundPosition {
  slug: string;
  title: string;
  prompt: string;
  fen: string;
}

export function MiddlegamePlayground({
  positions,
  queueContent,
}: {
  positions: PlaygroundPosition[];
  queueContent?: ReactNode;
}) {
  const preferences = useUserPreferences();
  const arrowColor =
    BOARD_THEMES[boardThemeNameFromSetting(preferences.boardTheme)]?.arrow ??
    BOARD_THEMES.forest.arrow;
  const initial = positions[0];
  const [selectedSlug, setSelectedSlug] = useState(initial?.slug ?? "");
  const selected = positions.find((item) => item.slug === selectedSlug) ?? initial;
  const [startFen, setStartFen] = useState(initial?.fen ?? "");
  const [fen, setFen] = useState(initial?.fen ?? "");
  const [moves, setMoves] = useState<string[]>([]);
  const movesRef = useRef<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(
    null,
  );
  const [engineBusy, setEngineBusy] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [engineRetry, setEngineRetry] = useState(0);
  const [engineSkill, setEngineSkill] = useState(preferences.defaultEngineStrength);
  const [compact, setCompact] = useState(false);
  const orientationState = useBoardOrientation(
    startFen ? sideToMoveFromFen(startFen) : "white",
  );
  const [selectedLineState, setSelectedLineState] = useState<{
    line: number;
    fen: string;
  }>({ line: 1, fen: initial?.fen ?? "" });

  const stockfish = useStockfish({ autoInit: true });
  const analyze = stockfish.analyze;
  const status = useMemo(() => getStatusForFen(fen), [fen]);
  const userColor = startFen ? sideToMoveFromFen(startFen) : "white";
  const sideToMove = sideToMoveFromFen(fen);
  const isUserTurn = sideToMove === userColor;
  const liveSettings = compact ? LIVE_ANALYSIS_MOBILE : LIVE_ANALYSIS_DESKTOP;

  const terminalOutcome: "white" | "black" | "draw" | null = status.isGameOver
    ? status.isCheckmate
      ? status.winner
      : "draw"
    : null;
  const terminalLabel =
    terminalOutcome === "white"
      ? "1-0"
      : terminalOutcome === "black"
        ? "0-1"
        : terminalOutcome === "draw"
          ? "½-½"
          : null;

  const liveAnalysis = usePositionAnalysis({
    fen,
    autoAnalyze: !engineBusy && isUserTurn && !status.isGameOver,
    engineStatus: stockfish.status,
    analyze: stockfish.analyze,
    settings: liveSettings,
  });

  const activeSnapshot =
    liveAnalysis.snapshot?.fen === fen ? liveAnalysis.snapshot : null;
  const activeResult =
    liveAnalysis.result?.fen === fen ? liveAnalysis.result : null;

  const evaluationScore = useMemo<EngineScore | null>(() => {
    if (!activeSnapshot) return null;
    const line =
      activeSnapshot.lines.find((item) => item.multipv === 1) ??
      activeSnapshot.lines[0];
    if (!line) return null;
    return toWhitePerspective(line.score, activeSnapshot.sideToMove);
  }, [activeSnapshot]);

  const bestMoveUci = useMemo(() => {
    if (activeResult?.bestMove) return activeResult.bestMove;
    return (
      activeSnapshot?.lines.find((line) => line.multipv === 1)?.pv[0] ??
      activeSnapshot?.lines[0]?.pv[0] ??
      null
    );
  }, [activeResult, activeSnapshot]);

  const selectedLine =
    selectedLineState.fen === fen ? selectedLineState.line : 1;
  const handleSelectLine = useCallback(
    (multipv: number) => setSelectedLineState({ line: multipv, fen }),
    [fen],
  );

  const arrows = useMemo(() => {
    if (
      !isUserTurn ||
      engineBusy ||
      !activeSnapshot ||
      activeSnapshot.lines.length === 0
    ) {
      return undefined;
    }
    const line =
      activeSnapshot.lines.find((item) => item.multipv === selectedLine) ??
      activeSnapshot.lines[0];
    const uci = line?.pv[0];
    if (!uci) return undefined;
    const parsed = parseUciMove(uci);
    if (!parsed) return undefined;
    return [
      {
        startSquare: parsed.from,
        endSquare: parsed.to,
        color: arrowColor,
      },
    ];
  }, [activeSnapshot, arrowColor, engineBusy, isUserTurn, selectedLine]);

  const historyEntries = useMemo<MoveHistoryEntry[]>(() => {
    if (!startFen) return [];
    try {
      return replayAcademyMoves(startFen, moves).moves.map((move) => ({
        ply: move.ply,
        moveNumber: move.moveNumber,
        color: move.color,
        san: move.san,
      }));
    } catch {
      return [];
    }
  }, [moves, startFen]);

  useEffect(() => {
    const maybeDefault = () => {
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      const narrow = window.innerWidth < 768;
      const lowCores = (navigator.hardwareConcurrency ?? 8) <= 4;
      if (coarse || narrow || lowCores) setCompact(true);
    };
    maybeDefault();
  }, []);

  useEffect(() => {
    if (!fen || status.isGameOver) return;
    const side = sideToMoveFromFen(fen);
    if (side === userColor) return;

    const controller = new AbortController();
    let cancelled = false;
    const markSearching = () => {
      setEngineBusy(true);
      setEngineError(null);
    };
    markSearching();

    void (async () => {
      try {
        const analysis = await analyze(fen, {
          depth: compact ? 7 : 9,
          movetimeMs: compact ? 350 : 500,
          multiPV: 1,
          skillLevel: engineSkill,
          signal: controller.signal,
        });
        if (cancelled || controller.signal.aborted) return;
        if (analysis.cancelled) {
          setEngineError("Engine search was cancelled. Retry the engine.");
          return;
        }
        const chess = new Chess(fen);
        let move = null;
        const parsed = analysis.bestMove
          ? parseUciMove(analysis.bestMove)
          : null;
        if (parsed) {
          try {
            move = chess.move({
              from: parsed.from,
              to: parsed.to,
              promotion: parsed.promotion
                ? promotionToSymbol(parsed.promotion)
                : undefined,
            });
          } catch {
            move = null;
          }
        }
        if (!move) {
          const fallback = chess.moves({ verbose: true })[0];
          if (fallback) {
            try {
              move = chess.move({
                from: fallback.from,
                to: fallback.to,
                promotion: fallback.promotion,
              });
            } catch {
              move = null;
            }
          }
        }
        if (!move) return;
        const nextMoves = [...movesRef.current, move.san];
        movesRef.current = nextMoves;
        setMoves(nextMoves);
        setFen(chess.fen());
        setLastMove({ from: move.from as Square, to: move.to as Square });
      } catch (nextError) {
        if (!cancelled && !controller.signal.aborted) {
          setEngineError(
            nextError instanceof Error
              ? nextError.message
              : "Stockfish could not complete its move.",
          );
        }
      } finally {
        if (!cancelled && !controller.signal.aborted) setEngineBusy(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    analyze,
    compact,
    engineRetry,
    engineSkill,
    fen,
    status.isGameOver,
    userColor,
  ]);

  const handleUserMove = useCallback(
    (input: MoveInput): boolean => {
      if (engineBusy || !isUserTurn || status.isGameOver) return false;
      const chess = new Chess(fen);
      let move;
      try {
        move = chess.move({
          from: input.from,
          to: input.to,
          promotion: input.promotion
            ? promotionToSymbol(input.promotion)
            : undefined,
        });
      } catch {
        return false;
      }
      if (!move) return false;
      const nextMoves = [...movesRef.current, move.san];
      movesRef.current = nextMoves;
      setMoves(nextMoves);
      setFen(chess.fen());
      setLastMove({ from: move.from as Square, to: move.to as Square });
      return true;
    },
    [engineBusy, fen, isUserTurn, status.isGameOver],
  );

  const resetPosition = (positionFen: string) => {
    movesRef.current = [];
    setStartFen(positionFen);
    setFen(positionFen);
    setMoves([]);
    setLastMove(null);
    setEngineBusy(false);
    setEngineError(null);
    setEngineRetry((value) => value + 1);
    setSelectedLineState({ line: 1, fen: positionFen });
  };

  const handleSelectPosition = (slug: string) => {
    const next = positions.find((item) => item.slug === slug);
    if (!next) return;
    setSelectedSlug(slug);
    resetPosition(next.fen);
  };

  const canInteract =
    isUserTurn && !engineBusy && !status.isGameOver && !engineError;
  const engineErrorText = engineError ?? stockfish.error ?? liveAnalysis.error;

  const annotationsForBoard = useMemo(() => {
    if (!arrows || arrows.length === 0) return null;
    return {
      arrows: arrows.map((arrow) => ({
        from: arrow.startSquare as Square,
        to: arrow.endSquare as Square,
        color: arrow.color,
      })),
    };
  }, [arrows]);

  if (!initial) {
    return (
      <Card className="shadow-none">
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          No middlegame practice positions are available yet. Import academy
          content to enable the playground.
        </CardContent>
      </Card>
    );
  }

  const instruction = (
    <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Badge variant="secondary" className="shrink-0 text-[0.65rem]">
            You play {userColor === "white" ? "White" : "Black"}
          </Badge>
          <p className="truncate text-sm font-semibold">
            {selected?.title ?? "Middlegame playground"}
          </p>
        </div>
        {status.isGameOver ? (
          <Badge variant="outline" className="shrink-0">
            {status.label}
          </Badge>
        ) : null}
      </div>
      <p className="line-clamp-2 text-xs leading-relaxed text-foreground/90">
        {selected?.prompt ?? "Choose a study position to explore."}
      </p>
      <p
        role={engineErrorText ? "alert" : "status"}
        className={cn(
          "line-clamp-1 text-[0.68rem] font-medium",
          engineErrorText
            ? "text-destructive"
            : isUserTurn && !engineBusy
              ? "text-success"
              : "text-muted-foreground",
        )}
      >
        {engineErrorText
          ? engineErrorText
          : engineBusy || !isUserTurn
            ? "Stockfish is thinking…"
            : status.isGameOver
              ? status.label
              : "Your move — play your idea against Stockfish."}
      </p>
    </div>
  );

  const setupPanel = (
    <div className="space-y-3">
      <div className="space-y-1">
        <label
          htmlFor="middle-playground-position"
          className="text-xs font-medium text-muted-foreground"
        >
          Starting position
        </label>
        <select
          id="middle-playground-position"
          value={selectedSlug}
          onChange={(event) => handleSelectPosition(event.target.value)}
          className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {positions.map((position) => (
            <option key={position.slug} value={position.slug}>
              {position.title}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label
          htmlFor="middle-playground-strength"
          className="text-xs font-medium text-muted-foreground"
        >
          Engine strength
        </label>
        <select
          id="middle-playground-strength"
          value={engineSkill}
          disabled={engineBusy}
          onChange={(event) => setEngineSkill(Number(event.target.value))}
          className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {ENGINE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => resetPosition(startFen)}
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Reset
        </Button>
        {selected ? (
          <Button asChild size="sm" variant="outline">
            <Link href={`/learn/middlegame/${selected.slug}/exercise`}>
              Full exercise
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </div>
      {engineErrorText ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-2.5 text-xs text-destructive"
        >
          <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">{engineErrorText}</span>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={() => {
              setEngineError(null);
              setEngineRetry((value) => value + 1);
              void stockfish.retry();
            }}
          >
            <RefreshCw className="size-3" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}
    </div>
  );

  const movesPanel = (
    <div className="space-y-3">
      <MoveHistory
        entries={historyEntries}
        currentPly={moves.length > 0 ? moves.length : null}
        emptyMessage="Make a move on the board; Stockfish replies automatically."
        scrollClassName="max-h-[50vh]"
      />
      <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/20 p-2.5 text-xs leading-relaxed text-muted-foreground">
        <Cpu className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p>
          Play out any strategic position against Stockfish. The engine runs
          locally in a Web Worker, so the board stays responsive while it
          analyses and replies.
        </p>
      </div>
    </div>
  );

  const enginePanelContent = (
    <EnginePanel
      status={stockfish.status}
      info={stockfish.info}
      error={engineErrorText ?? liveAnalysis.error}
      snapshot={activeSnapshot}
      isAnalyzing={engineBusy || (!engineBusy && isUserTurn && liveAnalysis.isAnalyzing)}
      fen={fen}
      bestMoveUci={bestMoveUci}
      selectedLine={selectedLine}
      onSelectLine={handleSelectLine}
      onPlayMove={(uci) => {
        if (!canInteract) return;
        const input = parseUciMove(uci);
        if (input) handleUserMove(input);
      }}
      onRetry={() => {
        setEngineError(null);
        setEngineRetry((value) => value + 1);
        void stockfish.retry();
      }}
      onStop={liveAnalysis.stopAnalysis}
      disabled={!canInteract}
      gameOverLabel={status.isGameOver ? status.label : null}
    />
  );

  const panels = [
    {
      id: "positions",
      label: "Positions & controls",
      description: "Choose a study position and engine strength",
      content: setupPanel,
    },
    {
      id: "engine",
      label: "Engine analysis",
      description: "Stockfish candidate lines and evaluation",
      content: enginePanelContent,
    },
    {
      id: "moves",
      label: "Move history",
      description: "Moves played in this study line",
      content: movesPanel,
    },
    ...(queueContent
      ? [
          {
            id: "queue",
            label: "Exercise queue",
            description: "All strategic exercises in the academy",
            content: queueContent,
          },
        ]
      : []),
  ];

  return (
    <UniversalChessWorkspace
      fen={fen}
      orientation={orientationState.orientation}
      onFlip={orientationState.flip}
      isManualOrientation={orientationState.isManual}
      onReturnToAutoOrientation={orientationState.resetToAuto}
      onMove={handleUserMove}
      interactive={canInteract}
      lastMove={lastMove}
      annotations={annotationsForBoard}
      evaluation={{
        score: evaluationScore,
        isAnalyzing: !engineBusy && liveAnalysis.isAnalyzing,
        engineLoading: stockfish.status === "loading",
        engineUnavailable: stockfish.status === "error",
        terminalLabel,
        terminalOutcome,
      }}
      instruction={instruction}
      topBar={
        <div className="flex min-w-0 items-center gap-2">
          <Button asChild variant="ghost" size="icon-sm" className="shrink-0 rounded-xl" title="Back to Middlegame Academy">
            <Link href="/learn/middlegame" aria-label="Back to Middlegame Academy">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
          </Button>
          <p className="truncate text-sm font-semibold">Middlegame practice</p>
        </div>
      }
      controls={{
        onReset: () => resetPosition(startFen),
        resetLabel: "Reset position",
      }}
      sidePanel={
        <div className="space-y-4">
          {setupPanel}
          <div className="border-t border-border pt-3">{movesPanel}</div>
        </div>
      }
      sidePanelTitle="Playground workspace"
      panels={panels}
      menuTitle="Middlegame practice"
    />
  );
}
