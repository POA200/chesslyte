"use client";

import {
  AlertTriangle,
  Cpu,
  Loader2,
  Play,
  RefreshCw,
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatWhiteScore,
  sideToMoveFromFen,
  toWhitePerspective,
} from "@/modules/engine/evaluation";
import type {
  EngineInfo,
  EngineSnapshot,
  EngineStatus,
} from "@/modules/engine/types";
import {
  pvToSan,
  uciToSan,
} from "@/modules/chess/game";
import { cn } from "@/lib/utils";

const STATUS_META: Record<
  EngineStatus,
  { label: string; className: string; pulse?: boolean }
> = {
  idle: {
    label: "Idle",
    className: "border-border bg-muted text-muted-foreground",
  },
  loading: {
    label: "Loading",
    className:
      "border-highlight/35 bg-highlight-soft text-highlight-foreground dark:text-highlight",
    pulse: true,
  },
  ready: {
    label: "Ready",
    className: "border-success/30 bg-success-soft text-success",
  },
  thinking: {
    label: "Thinking",
    className: "border-primary/30 bg-primary/10 text-primary",
    pulse: true,
  },
  error: {
    label: "Error",
    className: "border-destructive/30 bg-destructive/10 text-destructive",
  },
};

function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return value.toLocaleString("en-US");
}

function formatPv(fen: string, pv: readonly string[], maxPlies = 14): string {
  const sans = pvToSan(fen, pv);
  if (sans.length === 0) return "";
  const sideToMove = sideToMoveFromFen(fen);
  const fullmove = Number.parseInt(fen.split(/\s+/)[5] ?? "1", 10) || 1;
  let moveNumber = fullmove;
  let color = sideToMove;
  const parts: string[] = [];

  for (let index = 0; index < Math.min(sans.length, maxPlies); index += 1) {
    const san = sans[index];
    if (color === "white") {
      parts.push(`${moveNumber}. ${san}`);
      color = "black";
    } else {
      if (index === 0) parts.push(`${moveNumber}... ${san}`);
      else parts.push(san);
      color = "white";
      moveNumber += 1;
    }
  }
  return `${parts.join(" ")}${sans.length > maxPlies ? " …" : ""}`;
}

export interface EnginePanelProps {
  status: EngineStatus;
  info: EngineInfo | null;
  error: string | null;
  snapshot: EngineSnapshot | null;
  isAnalyzing: boolean;
  fen: string;
  bestMoveUci: string | null;
  selectedLine: number | null;
  onSelectLine: (multipv: number) => void;
  onPlayMove: (uci: string) => void;
  onRetry: () => void;
  onStop: () => void;
  disabled?: boolean;
  gameOverLabel?: string | null;
  className?: string;
}

export function EnginePanel({
  status,
  info,
  error,
  snapshot,
  isAnalyzing,
  fen,
  bestMoveUci,
  selectedLine,
  onSelectLine,
  onPlayMove,
  onRetry,
  onStop,
  disabled = false,
  gameOverLabel = null,
  className,
}: EnginePanelProps) {
  const meta = STATUS_META[status];
  const activeSnapshot = snapshot && snapshot.fen === fen ? snapshot : null;
  const lines = activeSnapshot?.lines ?? [];
  const effectiveSelectedLine =
    lines.find((line) => line.multipv === selectedLine)?.multipv ??
    lines[0]?.multipv ??
    1;
  const topLine = lines.find((line) => line.multipv === 1) ?? lines[0] ?? null;
  const bestMoveSan = bestMoveUci ? uciToSan(fen, bestMoveUci) ?? bestMoveUci : null;
  const topScore = topLine
    ? formatWhiteScore(toWhitePerspective(topLine.score, activeSnapshot?.sideToMove ?? "white"))
    : null;

  const stats = [
    { label: "Depth", value: activeSnapshot?.depth ? String(activeSnapshot.depth) : "—" },
    { label: "Sel. depth", value: activeSnapshot?.seldepth != null ? String(activeSnapshot.seldepth) : "—" },
    { label: "Nodes", value: formatNumber(activeSnapshot?.nodes) },
    { label: "Speed", value: activeSnapshot?.nps != null ? `${formatNumber(activeSnapshot.nps)} n/s` : "—" },
    { label: "Time", value: activeSnapshot?.timeMs != null ? `${(activeSnapshot.timeMs / 1000).toFixed(2)} s` : "—" },
    { label: "Hash", value: activeSnapshot?.hashfull != null ? `${(activeSnapshot.hashfull / 10).toFixed(1)}%` : "—" },
  ];

  return (
    <Card size="sm" className={cn("shadow-none", className)}>
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Cpu className="size-4 text-primary" aria-hidden="true" />
              Stockfish engine
            </CardTitle>
            <CardDescription>
              {info?.name ?? "Stockfish WebAssembly"} · runs locally in a Web
              Worker
            </CardDescription>
          </div>
          <Badge
            variant="outline"
            className={cn(
              "shrink-0 gap-1 rounded-full px-2 py-0.5 text-[0.68rem] font-medium",
              meta.className,
            )}
          >
            {meta.pulse ? (
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            ) : null}
            {meta.label}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {status === "error" ? (
          <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
            <div className="flex items-start gap-2">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-destructive"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="text-sm font-medium text-destructive">
                  Engine failed to start
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {error ??
                    "The Stockfish worker could not be loaded. Check that /engine/stockfish-19-lite-single.wasm is being served and try again."}
                </p>
              </div>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={onRetry}>
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Retry engine
            </Button>
          </div>
        ) : null}

        {status === "loading" ? (
          <div className="space-y-2.5" aria-live="polite">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Loading Stockfish 19 WebAssembly (~1.8 MB)…
            </div>
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-8 w-full rounded-lg" />
            <Skeleton className="h-8 w-4/5 rounded-lg" />
          </div>
        ) : null}

        {gameOverLabel && status !== "error" && status !== "loading" ? (
          <div className="rounded-lg border border-primary/25 bg-primary/5 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Game over
            </p>
            <p className="mt-0.5 text-sm font-medium text-foreground">
              {gameOverLabel}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              The engine is paused because this position is finished.
            </p>
          </div>
        ) : null}

        {!gameOverLabel && (status === "ready" || status === "thinking") ? (
          <>
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Best move
                  </p>
                  {isAnalyzing && !bestMoveSan && lines.length === 0 ? (
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      Calculating…
                    </p>
                  ) : bestMoveSan ? (
                    <p className="flex flex-wrap items-baseline gap-2">
                      <span className="font-mono text-lg font-semibold text-foreground">
                        {bestMoveSan}
                      </span>
                      {topScore ? (
                        <span className="font-mono text-sm tabular-nums text-muted-foreground">
                          {topScore}
                        </span>
                      ) : null}
                    </p>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No best move reported yet.
                    </p>
                  )}
                </div>
                {bestMoveUci && !disabled ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onPlayMove(bestMoveUci)}
                  >
                    <Play className="size-3.5" aria-hidden="true" />
                    Play best
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2" aria-label="Engine search statistics">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-border/70 px-2.5 py-2"
                >
                  <p className="text-[0.62rem] font-semibold uppercase tracking-wide text-muted-foreground">
                    {stat.label}
                  </p>
                  <p className="truncate font-mono text-xs tabular-nums text-foreground">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Candidate lines
                </p>
                <span className="text-[0.65rem] text-muted-foreground">
                  Eval from White&apos;s view
                </span>
              </div>
              {lines.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                  {isAnalyzing
                    ? "Waiting for the engine's first principal variation…"
                    : "Run the engine to see candidate variations."}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {lines
                    .slice()
                    .sort((a, b) => a.multipv - b.multipv)
                    .map((line) => {
                      const selected = line.multipv === effectiveSelectedLine;
                      const evaluation = activeSnapshot
                        ? formatWhiteScore(
                            toWhitePerspective(
                              line.score,
                              activeSnapshot.sideToMove,
                            ),
                          )
                        : "";
                      const pvText = activeSnapshot
                        ? formatPv(activeSnapshot.fen, line.pv)
                        : "";
                      const firstMove = line.pv[0];
                      return (
                        <li
                          key={line.multipv}
                          className={cn(
                            "flex items-start gap-1.5 rounded-lg border p-1.5 transition-colors",
                            selected
                              ? "border-primary/40 bg-primary/5"
                              : "border-border/70 hover:border-border",
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectLine(line.multipv)}
                            aria-pressed={selected}
                            className="flex min-w-0 flex-1 items-start gap-2 rounded-md px-1 py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <span className="mt-0.5 w-4 shrink-0 text-center font-mono text-[0.68rem] text-muted-foreground">
                              {line.multipv}
                            </span>
                            <span className="w-14 shrink-0 rounded bg-background px-1 py-0.5 text-center font-mono text-xs font-semibold tabular-nums text-foreground ring-1 ring-border">
                              {evaluation}
                            </span>
                            <span className="min-w-0 flex-1 break-words font-mono text-[0.72rem] leading-relaxed text-foreground">
                              {pvText || line.pv.join(" ")}
                            </span>
                          </button>
                          {firstMove && !disabled ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              className="mt-0.5 shrink-0"
                              onClick={() => onPlayMove(firstMove)}
                              aria-label={`Play ${uciToSan(fen, firstMove) ?? firstMove}`}
                              title="Play this move on the board"
                            >
                              <Play className="size-3" aria-hidden="true" />
                            </Button>
                          ) : null}
                        </li>
                      );
                    })}
                </ul>
              )}
            </div>

            {isAnalyzing ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={onStop}
                disabled={disabled}
              >
                Stop search
              </Button>
            ) : null}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
