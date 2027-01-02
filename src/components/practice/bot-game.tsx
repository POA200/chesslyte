"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Copy,
  Flag,
  RefreshCw,
  RotateCcw,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useUserPreferences } from "@/components/providers/user-preferences-provider";
import { CapturedPieces } from "@/components/chess/captured-pieces";
import {
  MoveHistory,
  type MoveHistoryEntry,
} from "@/components/chess/move-history";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
import { useStockfish } from "@/hooks/use-stockfish";
import type { BoardAnnotations } from "@/modules/chess/annotations";
import {
  getLegalMoves,
  moveInputToUci,
  parseUciMove,
  promotionToSymbol,
  type MoveInput,
} from "@/modules/chess/game";
import {
  PREMOVE_MODES,
  PREMOVE_MODE_LABELS,
  addPremove,
  applyPremove,
  computePremovePreview,
  limitPremovesForMode,
  type Premove,
  type PremoveMode,
} from "@/modules/chess/premove";
import {
  BOT_ACCENT_CLASSES,
  botSearchOptions,
  botStrengthPercent,
  chooseBotMove,
  type BotProfile,
} from "@/modules/practice/bots";
import {
  buildPracticePgn,
  replayPracticeMoves,
  type PracticeResultCode,
} from "@/modules/practice/game";
import { cn } from "@/lib/utils";

type PlayerSide = "white" | "black";
type GameOutcome = "win" | "loss" | "draw";

interface GameResult {
  outcome: GameOutcome;
  title: string;
  detail: string;
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function isCompactDevice(): boolean {
  if (typeof window === "undefined") return false;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const narrow = window.innerWidth < 768;
  const lowCores = (navigator.hardwareConcurrency ?? 8) <= 4;
  return coarse || narrow || lowCores;
}

export interface BotGameProps {
  bot: BotProfile;
  playerSide: PlayerSide;
  onExit: () => void;
  onRematch: () => void;
  onRestart: () => void;
}

export function BotGame({
  bot,
  playerSide,
  onExit,
  onRematch,
  onRestart,
}: BotGameProps) {
  const preferences = useUserPreferences();
  const accent = BOT_ACCENT_CLASSES[bot.accent];
  const orientationState = useBoardOrientation(playerSide);
  const stockfish = useStockfish({ autoInit: true });
  const analyze = stockfish.analyze;

  const [moves, setMoves] = useState<string[]>([]);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [engineRetry, setEngineRetry] = useState(0);
  const [resigned, setResigned] = useState(false);
  const [confirmingResign, setConfirmingResign] = useState(false);
  const [premoves, setPremoves] = useState<Premove[]>([]);
  const [premoveMode, setPremoveMode] = useState<PremoveMode>(
    preferences.premoveMode,
  );

  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [endedAtSeconds, setEndedAtSeconds] = useState<number | null>(null);
  const startedAtRef = useRef<number | null>(null);

  const snapshot = useMemo(() => replayPracticeMoves(moves), [moves]);
  const { fen } = snapshot;

  const markFinished = useCallback(() => {
    const startedAt = startedAtRef.current;
    if (startedAt === null) return;
    setEndedAtSeconds(Math.floor((Date.now() - startedAt) / 1000));
  }, []);

  const result = useMemo<GameResult | null>(() => {
    if (resigned) {
      return {
        outcome: "loss",
        title: `${bot.name} wins`,
        detail: "You resigned the game.",
      };
    }
    const { status } = snapshot;
    if (!status.isGameOver) return null;
    if (!status.winner) {
      switch (status.reason) {
        case "stalemate":
          return {
            outcome: "draw",
            title: "Draw",
            detail: "The game ended in stalemate.",
          };
        case "threefold-repetition":
          return {
            outcome: "draw",
            title: "Draw",
            detail: "Draw by threefold repetition.",
          };
        case "fifty-move-rule":
          return {
            outcome: "draw",
            title: "Draw",
            detail: "Draw by the fifty-move rule.",
          };
        case "insufficient-material":
          return {
            outcome: "draw",
            title: "Draw",
            detail: "Draw by insufficient material.",
          };
        default:
          return {
            outcome: "draw",
            title: "Draw",
            detail: "The game ended in a draw.",
          };
      }
    }
    const playerWon = status.winner === playerSide;
    return {
      outcome: playerWon ? "win" : "loss",
      title: playerWon ? "You win!" : `${bot.name} wins`,
      detail: "Checkmate.",
    };
  }, [bot.name, playerSide, resigned, snapshot]);

  // The bot is playing whenever it is its turn, the game is live, and the
  // engine has not reported an error that needs a manual retry.
  const thinking =
    result === null && engineError === null && snapshot.turn !== playerSide;

  const premoveEnabled = result === null && premoveMode !== "OFF";
  const premovePreview = useMemo(
    () => computePremovePreview(fen, playerSide, premoves),
    [fen, playerSide, premoves],
  );
  // While the bot is thinking the board shows the virtual premove position so
  // queued premoves are visible and the next premove can be chosen from there.
  const boardFen = premoveEnabled ? premovePreview.fen : fen;
  const premoveInputEnabled =
    premoveEnabled &&
    snapshot.turn !== playerSide &&
    !confirmingResign &&
    (premoveMode === "MULTI" || premoves.length === 0);
  const normalCanMove =
    result === null &&
    !thinking &&
    snapshot.turn === playerSide &&
    premoves.length === 0;
  const canInteract = normalCanMove || premoveInputEnabled;

  useEffect(() => {
    startedAtRef.current = Date.now();
    const id = window.setInterval(() => {
      if (startedAtRef.current === null) return;
      setElapsedSeconds(
        Math.floor((Date.now() - startedAtRef.current) / 1000),
      );
    }, 1000);
    return () => {
      window.clearInterval(id);
      startedAtRef.current = null;
    };
  }, []);

  // Play queued premoves as soon as it is the player's turn. An illegal
  // premove invalidates the rest of the queue.
  useEffect(() => {
    if (result !== null || premoves.length === 0) return;
    if (snapshot.turn !== playerSide) return;
    const timer = window.setTimeout(() => {
      const premove = premoves[0];
      if (!premove) return;
      const applied = applyPremove(fen, playerSide, premove);
      if (!applied) {
        setPremoves([]);
        toast.message("Premove discarded", {
          description: "It was no longer legal after the bot's move.",
        });
        return;
      }
      let gameOver = false;
      try {
        const chess = new Chess(fen);
        chess.move({
          from: premove.from,
          to: premove.to,
          promotion: premove.promotion
            ? promotionToSymbol(premove.promotion)
            : undefined,
        });
        gameOver = chess.isGameOver();
      } catch {
        gameOver = false;
      }
      if (gameOver) {
        markFinished();
        setPremoves([]);
      } else {
        setPremoves((queue) => queue.slice(1));
      }
      setConfirmingResign(false);
      setMoves((previous) => [...previous, applied.san]);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fen, markFinished, playerSide, premoves, result, snapshot.turn]);

  useEffect(() => {
    if (result !== null) return;
    if (snapshot.turn === playerSide) return;

    const controller = new AbortController();
    let cancelled = false;
    const searchStartedAt = Date.now();
    const compact = isCompactDevice();

    void (async () => {
      try {
        const options = botSearchOptions(bot, compact);
        const analysis = await analyze(fen, {
          depth: options.depth,
          movetimeMs: options.movetimeMs,
          multiPV: options.multiPV,
          skillLevel: options.skillLevel,
          ...(options.limitStrength
            ? { limitStrength: true, elo: options.elo }
            : {}),
          signal: controller.signal,
        });
        if (cancelled || controller.signal.aborted) return;
        if (analysis.cancelled) {
          setEngineError("The bot's search was interrupted. Retry to continue.");
          return;
        }

        const legalMoves = getLegalMoves(fen).map((move) =>
          moveInputToUci({
            from: move.from,
            to: move.to,
            promotion: move.promotion ?? undefined,
          }),
        );
        const engineMoves = [...analysis.lines]
          .sort((a, b) => a.multipv - b.multipv)
          .map((line) => line.pv[0])
          .filter((move): move is string => Boolean(move));
        if (analysis.bestMove) engineMoves.unshift(analysis.bestMove);

        const chosen = chooseBotMove({
          legalMoves,
          engineMoves,
          randomMoveChance: bot.engine.randomMoveChance,
          random: Math.random,
        });
        if (!chosen) return;
        const parsed = parseUciMove(chosen);
        if (!parsed) {
          setEngineError("The bot produced an unexpected move. Retry to continue.");
          return;
        }

        // Keep very fast low-depth replies from feeling instant.
        const minimumDelayMs = 350;
        const elapsed = Date.now() - searchStartedAt;
        if (elapsed < minimumDelayMs) {
          await new Promise((resolve) =>
            window.setTimeout(resolve, minimumDelayMs - elapsed),
          );
        }
        if (cancelled || controller.signal.aborted) return;

        const chess = new Chess(fen);
        let move;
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
        if (!move) {
          setEngineError("The bot produced an illegal move. Retry to continue.");
          return;
        }
        if (chess.isGameOver()) {
          markFinished();
          setPremoves([]);
        }
        setMoves((previous) => [...previous, move.san]);
      } catch (error) {
        if (cancelled || controller.signal.aborted) return;
        setEngineError(
          error instanceof Error
            ? error.message
            : "The bot could not make a move.",
        );
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    analyze,
    bot,
    engineRetry,
    fen,
    markFinished,
    playerSide,
    result,
    snapshot.turn,
  ]);

  const handleUserMove = useCallback(
    (input: MoveInput): boolean => {
      if (premoveInputEnabled) {
        let move = null;
        try {
          const chess = new Chess(premovePreview.fen);
          move = chess.move({
            from: input.from,
            to: input.to,
            promotion: input.promotion
              ? promotionToSymbol(input.promotion)
              : undefined,
          });
        } catch {
          move = null;
        }
        if (!move || move.captured === "k") return false;
        const premove: Premove = {
          from: input.from,
          to: input.to,
          ...(input.promotion ? { promotion: input.promotion } : {}),
        };
        const next = addPremove(premoves, premove, premoveMode);
        if (!next.added) return false;
        setPremoves(next.premoves);
        setConfirmingResign(false);
        return true;
      }
      if (
        result !== null ||
        thinking ||
        snapshot.turn !== playerSide ||
        premoves.length > 0
      ) {
        return false;
      }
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
      if (chess.isGameOver()) {
        markFinished();
      }
      setConfirmingResign(false);
      setMoves((previous) => [...previous, move.san]);
      return true;
    },
    [
      fen,
      markFinished,
      playerSide,
      premoveInputEnabled,
      premoveMode,
      premovePreview.fen,
      premoves,
      result,
      snapshot.turn,
      thinking,
    ],
  );

  const handleUndo = useCallback(() => {
    if (resigned || moves.length === 0) return;
    setPremoves([]);
    setMoves((previous) => {
      if (previous.length === 0) return previous;
      let next = previous.slice(0, previous.length - 1);
      const chess = new Chess();
      for (const san of next) chess.move(san);
      const playerTurn = playerSide === "white" ? "w" : "b";
      if (chess.turn() !== playerTurn && next.length > 0) {
        next = next.slice(0, next.length - 1);
      }
      return next;
    });
    setEndedAtSeconds(null);
    setEngineError(null);
    setConfirmingResign(false);
  }, [moves.length, playerSide, resigned]);

  const handleResign = useCallback(() => {
    if (result !== null) return;
    if (preferences.confirmResignation && !confirmingResign) {
      setConfirmingResign(true);
      return;
    }
    markFinished();
    setPremoves([]);
    setConfirmingResign(false);
    setResigned(true);
  }, [confirmingResign, markFinished, preferences.confirmResignation, result]);

  const handleClearPremoves = useCallback(() => {
    setPremoves([]);
  }, []);

  const handlePremoveModeChange = useCallback((mode: PremoveMode) => {
    setPremoveMode(mode);
    setPremoves((queue) => limitPremovesForMode(queue, mode));
  }, []);

  const handleRetryEngine = useCallback(() => {
    setEngineError(null);
    void stockfish.retry();
    setEngineRetry((value) => value + 1);
  }, [stockfish]);

  const pgnResult: PracticeResultCode = result
    ? result.outcome === "draw"
      ? "1/2-1/2"
      : result.outcome === "win"
        ? playerSide === "white"
          ? "1-0"
          : "0-1"
        : playerSide === "white"
          ? "0-1"
          : "1-0"
    : "*";

  const handleCopyPgn = useCallback(() => {
    if (moves.length === 0) return;
    const pgn = buildPracticePgn(moves, {
      white: playerSide === "white" ? "You" : bot.name,
      black: playerSide === "black" ? "You" : bot.name,
      result: pgnResult,
    });
    void (async () => {
      try {
        await navigator.clipboard.writeText(pgn);
        toast.success("PGN copied to clipboard.");
      } catch {
        toast.error("Could not copy the PGN. Your browser blocked clipboard access.");
      }
    })();
  }, [bot.name, moves, pgnResult, playerSide]);

  const canUndo =
    result === null &&
    !thinking &&
    !resigned &&
    snapshot.plyCount >= 2 &&
    snapshot.turn === playerSide;
  const canTakeBackLoss =
    result?.outcome === "loss" && !resigned && moves.length >= 2;

  const historyEntries = useMemo<MoveHistoryEntry[]>(
    () =>
      snapshot.moves.map((move) => ({
        ply: move.ply,
        moveNumber: move.moveNumber,
        color: move.color,
        san: move.san,
      })),
    [snapshot.moves],
  );

  const premoveAnnotations = useMemo<BoardAnnotations | null>(() => {
    if (premoves.length === 0) return null;
    return {
      arrows: premoves.map((premove, index) => ({
        id: `premove-${index}`,
        from: premove.from,
        to: premove.to,
        color: "#6366f1",
        opacity: 0.75,
      })),
    };
  }, [premoves]);

  const displaySeconds = endedAtSeconds ?? elapsedSeconds;
  const playerSideLabel = playerSide === "white" ? "White" : "Black";
  const engineAlertText =
    engineError ??
    (stockfish.status === "error"
      ? (stockfish.error ?? "Stockfish could not start.")
      : null);
  const premoveSummary = premovePreview.sans.join(", ");
  const statusText = result
    ? `${result.title} — ${result.detail}`
    : engineAlertText
      ? engineAlertText
      : thinking
        ? premoves.length > 0
          ? `${bot.name} is thinking… Premove${premoves.length > 1 ? "s" : ""}: ${premoveSummary || "queued"}`
          : premoveMode !== "OFF"
            ? `${bot.name} is thinking… you can premove now.`
            : `${bot.name} is thinking…`
        : snapshot.turn === playerSide
          ? snapshot.status.isCheck
            ? "Your move — you are in check."
            : `Your move — play as ${playerSideLabel}.`
          : "Waiting for the bot…";

  const engineAlert =
    engineAlertText && !result ? (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"
      >
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">{engineAlertText}</span>
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={handleRetryEngine}
        >
          <RefreshCw className="size-3" aria-hidden="true" />
          Retry
        </Button>
      </div>
    ) : null;

  const resultSummary = result ? (
    <div
      className={cn(
        "space-y-1 rounded-lg border p-3",
        result.outcome === "win"
          ? "border-emerald-500/35 bg-emerald-500/5"
          : result.outcome === "loss"
            ? "border-rose-500/35 bg-rose-500/5"
            : "border-border bg-muted/20",
      )}
    >
      <p className="font-medium">{result.title}</p>
      <p className="text-xs text-muted-foreground">{result.detail}</p>
    </div>
  ) : null;

  const botPanel = (
    <div className="space-y-3 text-sm">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-12 items-center justify-center rounded-2xl text-sm font-semibold ring-1",
            accent.avatar,
          )}
        >
          {bot.initials}
        </span>
        <div className="min-w-0">
          <p className="font-heading text-base font-semibold tracking-tight">
            {bot.name}
          </p>
          <p className="text-xs text-muted-foreground">
            {bot.tier} · {bot.elo} Elo
          </p>
        </div>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {bot.description}
      </p>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[0.68rem] text-muted-foreground">
          <span>Estimated strength</span>
          <span className="font-medium tabular-nums text-foreground">
            {bot.elo} Elo
          </span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full", accent.bar)}
            style={{ width: `${Math.max(8, botStrengthPercent(bot.elo))}%` }}
          />
        </div>
      </div>
      <p className="text-[0.68rem] leading-relaxed text-muted-foreground">
        Bots run locally with Stockfish in your browser. Estimated ratings are
        approximate and bot games do not affect ratings, XP, or leaderboards.
      </p>
    </div>
  );

  const premoveControls = (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="bot-premove-mode"
          className="text-xs font-medium text-muted-foreground"
        >
          Premoves
        </label>
        <select
          id="bot-premove-mode"
          value={premoveMode}
          onChange={(event) =>
            handlePremoveModeChange(event.target.value as PremoveMode)
          }
          className="h-8 rounded-lg border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {PREMOVE_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {PREMOVE_MODE_LABELS[mode]}
            </option>
          ))}
        </select>
      </div>
      <p className="text-[0.68rem] leading-relaxed text-muted-foreground">
        Queue moves while {bot.name} is thinking. One move queues a single
        premove; Multimove chains several. Premoves that become illegal are
        discarded. Defaults can be changed in Settings → Preferences.
      </p>
      {premoves.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="min-w-0 text-muted-foreground">
            Queued:{" "}
            <span className="font-medium text-foreground">
              {premoveSummary || "—"}
            </span>
          </span>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={handleClearPremoves}
          >
            <X className="size-3" aria-hidden="true" />
            Clear
          </Button>
        </div>
      ) : null}
    </div>
  );

  const actionButtons = (
    <div className="flex flex-wrap gap-2">
      {result ? (
        <>
          <Button type="button" size="sm" onClick={onRematch}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Rematch
          </Button>
          {canTakeBackLoss ? (
            <Button type="button" size="sm" variant="outline" onClick={handleUndo}>
              <Undo2 className="size-3.5" aria-hidden="true" />
              Take back
            </Button>
          ) : null}
          <Button type="button" size="sm" variant="outline" onClick={onExit}>
            New opponent
          </Button>
        </>
      ) : confirmingResign ? (
        <>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={handleResign}
          >
            <Flag className="size-3.5" aria-hidden="true" />
            Confirm resign
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setConfirmingResign(false)}
          >
            Cancel
          </Button>
        </>
      ) : (
        <>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleUndo}
            disabled={!canUndo}
          >
            <Undo2 className="size-3.5" aria-hidden="true" />
            Take back
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleResign}
          >
            <Flag className="size-3.5" aria-hidden="true" />
            Resign
          </Button>
        </>
      )}
      {premoves.length > 0 && !result ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleClearPremoves}
        >
          <X className="size-3.5" aria-hidden="true" />
          Clear premove{premoves.length > 1 ? "s" : ""}
        </Button>
      ) : null}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={handleCopyPgn}
        disabled={moves.length === 0}
      >
        <Copy className="size-3.5" aria-hidden="true" />
        Copy PGN
      </Button>
    </div>
  );

  const movesPanel = (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Material
        </p>
        <CapturedPieces captured={snapshot.captured} />
      </div>
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Moves
        </p>
        <MoveHistory
          entries={historyEntries}
          currentPly={snapshot.plyCount > 0 ? snapshot.plyCount : null}
          emptyMessage="No moves yet. Make your first move on the board."
          scrollClassName="max-h-[45vh]"
        />
      </div>
    </div>
  );

  const instruction = (
    <div className="flex h-full flex-col justify-center gap-1.5 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-lg text-[0.6rem] font-semibold ring-1",
              accent.avatar,
            )}
          >
            {bot.initials}
          </span>
          <p className="truncate text-sm font-semibold">{bot.name}</p>
          <Badge
            variant="outline"
            className="shrink-0 text-[0.62rem] tabular-nums"
          >
            {bot.elo} Elo
          </Badge>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
          <Clock className="size-3.5" aria-hidden="true" />
          {formatElapsed(displaySeconds)}
        </div>
      </div>
      {confirmingResign ? (
        <p className="text-xs font-medium text-destructive">
          Resign this game? Confirm in the game actions.
        </p>
      ) : (
        <p
          role={engineAlertText ? "alert" : "status"}
          className={cn(
            "line-clamp-2 text-xs leading-relaxed",
            engineAlertText ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {statusText}
        </p>
      )}
      <p className="truncate text-[0.68rem] text-muted-foreground">
        You play {playerSideLabel} · {snapshot.plyCount}{" "}
        {snapshot.plyCount === 1 ? "move" : "moves"} played
      </p>
    </div>
  );

  const boardOverlay = result ? (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-background/75 p-3 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-label={result.title}
        className={cn(
          "w-full max-w-xs space-y-2 rounded-2xl border bg-card p-4 text-center shadow-xl",
          result.outcome === "win"
            ? "border-emerald-500/40"
            : result.outcome === "loss"
              ? "border-rose-500/40"
              : "border-border",
        )}
      >
        <p className="font-heading text-lg font-semibold tracking-tight">
          {result.title}
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {result.detail}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <Button type="button" size="sm" onClick={onRematch}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Rematch
          </Button>
          {canTakeBackLoss ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleUndo}
            >
              <Undo2 className="size-3.5" aria-hidden="true" />
              Take back
            </Button>
          ) : null}
          <Button type="button" size="sm" variant="ghost" onClick={onExit}>
            New opponent
          </Button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <UniversalChessWorkspace
      fen={boardFen}
      orientation={orientationState.orientation}
      onFlip={orientationState.flip}
      isManualOrientation={orientationState.isManual}
      onReturnToAutoOrientation={orientationState.resetToAuto}
      onMove={handleUserMove}
      interactive={canInteract}
      lastMove={snapshot.lastMove}
      checkSquare={snapshot.checkSquare}
      annotations={premoveAnnotations}
      showEvaluationBar={false}
      instruction={instruction}
      topBar={
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 rounded-xl"
            onClick={onExit}
            title="Back to bots"
            aria-label="Back to bots"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
          </Button>
          <span
            aria-hidden="true"
            className={cn(
              "hidden size-7 shrink-0 items-center justify-center rounded-lg text-[0.62rem] font-semibold ring-1 sm:flex",
              accent.avatar,
            )}
          >
            {bot.initials}
          </span>
          <p className="truncate text-sm font-semibold">{bot.name}</p>
          <Badge
            variant="outline"
            className="hidden shrink-0 text-[0.62rem] tabular-nums sm:inline-flex"
          >
            {bot.elo} Elo
          </Badge>
          <Badge
            variant="secondary"
            className="hidden shrink-0 text-[0.62rem] md:inline-flex"
          >
            You play {playerSideLabel}
          </Badge>
        </div>
      }
      controls={{
        onUndo: handleUndo,
        canUndo,
        onReset: onRestart,
        resetLabel: "Restart game",
      }}
      boardOverlay={boardOverlay}
      sidePanel={
        <div className="space-y-4">
          {engineAlert}
          {resultSummary}
          <div className="space-y-2 border-t border-border pt-3">
            {actionButtons}
          </div>
          <div className="border-t border-border pt-3">{premoveControls}</div>
          <div className="border-t border-border pt-3">{botPanel}</div>
          <div className="border-t border-border pt-3">{movesPanel}</div>
        </div>
      }
      sidePanelTitle="Game"
      panels={[
        {
          id: "moves",
          label: "Moves & material",
          description: "Move history and captured pieces",
          content: movesPanel,
        },
        {
          id: "game",
          label: "Game & actions",
          description: "Bot details, result, game actions, and premoves",
          content: (
            <div className="space-y-4">
              {engineAlert}
              {resultSummary}
              <div className="space-y-2 border-t border-border pt-3">
                {actionButtons}
              </div>
              <div className="border-t border-border pt-3">
                {premoveControls}
              </div>
              <div className="border-t border-border pt-3">{botPanel}</div>
            </div>
          ),
        },
      ]}
      menuTitle={`${bot.name} · ${bot.elo} Elo`}
    />
  );
}
