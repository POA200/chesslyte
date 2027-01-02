"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Download,
  FileCode2,
  FileUp,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { MoveHistory, type MoveHistoryEntry } from "@/components/chess/move-history";
import { PositionIo, type LoadResult } from "@/components/chess/position-io";
import { useUserPreferences } from "@/components/providers/user-preferences-provider";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
import { useMovePlayback } from "@/hooks/use-move-playback";
import { usePositionAnalysis } from "@/hooks/use-position-analysis";
import { useStockfish } from "@/hooks/use-stockfish";
import {
  getCapturedMaterial,
  getStatusForFen,
  parseUciMove,
  pvToSan,
  type GameMoveRecord,
  type MoveInput,
} from "@/modules/chess/game";
import type { BoardAnnotations } from "@/modules/chess/annotations";
import { AnalysisControls, type AnalysisSettings } from "./analysis-controls";
import { EnginePanel } from "./engine-panel";
import { GameReviewPanel } from "./game-review-panel";
import { PositionInfoPanel } from "./position-info-panel";
import { PGNImportDialog } from "./pgn-import-dialog";
import { PGNExportDialog } from "./pgn-export-dialog";
import {
  ClassificationIcon,
  CLASSIFICATION_META,
  CLASSIFICATION_ORDER,
  MISSED_OPPORTUNITY_META,
} from "./classification-meta";
import {
  DEFAULT_REVIEW_SETTINGS,
  ReviewCancelledError,
  identifyOpening,
  normalizeReviewSettings,
  reviewGameMoves,
  type GameReview,
  type ReviewProgress,
  type ReviewSettings,
} from "@/modules/analysis";
import {
  buildPgnFromTree,
  createAnalysisTree,
  getPreferredChild,
  getVariationAlternatives,
  goNext,
  goToNode,
  goToPly,
  loadFenIntoTree,
  loadPgnIntoTree,
  pathToNode,
  playMoveInTree,
  resetAnalysisTree,
  type AnalysisTree,
} from "@/modules/analysis/tree";
import {
  buildReviewCacheKey,
  readCachedReview,
  writeCachedReview,
} from "@/modules/analysis/cache";
import { parsePgnGame, type ParsedPgnGame } from "@/modules/analysis/pgn";
import { toWhitePerspective } from "@/modules/engine/evaluation";
import type { EngineScore } from "@/modules/engine/types";
import { useAiContextPublisher } from "@/modules/ai-assistant/ui-context";
import { VoiceCoachControl } from "@/components/voice/voice-coach-control";
import { useVoiceNarration } from "@/components/voice/use-voice-narration";
import {
  buildReviewSummaryNarration,
  buildReviewedMoveNarration,
} from "@/modules/voice-coach/narration";
import { recordGameAnalysisAction } from "@/server/actions/progress";
import { cn } from "@/lib/utils";

const DESKTOP_ANALYSIS_SETTINGS: AnalysisSettings = {
  depth: 16,
  movetimeMs: 1500,
  multiPV: 3,
  skillLevel: 20,
};

const MOBILE_ANALYSIS_SETTINGS: AnalysisSettings = {
  depth: 10,
  movetimeMs: 800,
  multiPV: 2,
  skillLevel: 20,
};

type ReviewStatus =
  | "idle"
  | "analyzing"
  | "complete"
  | "cached"
  | "cancelled"
  | "error";

interface ReviewTarget {
  initialFen: string;
  movesUci: string[];
  nodeIds: string[];
}

interface GameMeta {
  headers: Record<string, string>;
  parsed: ParsedPgnGame | null;
}

export function AnalysisWorkspace() {
  const preferences = useUserPreferences();
  const [tree, setTree] = useState<AnalysisTree>(() => createAnalysisTree());
  const [treeGeneration, setTreeGeneration] = useState(0);
  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [settings, setSettings] = useState<AnalysisSettings>(() => ({
    ...DESKTOP_ANALYSIS_SETTINGS,
    skillLevel: preferences.defaultEngineStrength,
  }));
  const [reviewSettings, setReviewSettings] = useState<ReviewSettings>({
    ...DEFAULT_REVIEW_SETTINGS,
  });
  const [showBestArrows, setShowBestArrows] = useState(true);
  const [selectedLineState, setSelectedLineState] = useState<{
    line: number;
    fen: string;
  }>({ line: 1, fen: "" });
  const [gameMeta, setGameMeta] = useState<GameMeta | null>(null);

  const [review, setReview] = useState<GameReview | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget | null>(null);
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewProgress, setReviewProgress] = useState<ReviewProgress | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>("idle");
  const reviewAbortRef = useRef<AbortController | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const orientationState = useBoardOrientation(
    preferences.boardOrientation === "BLACK" ? "black" : "white",
  );
  const stockfish = useStockfish({ autoInit: true });

  const path = useMemo(() => pathToNode(tree, tree.currentId), [tree]);
  const currentNode = tree.nodes[tree.currentId] ?? tree.nodes[tree.rootId];
  const currentFen = currentNode.fen;
  const currentPly = path.length - 1;
  const currentMoves = useMemo(
    () =>
      path
        .slice(1)
        .map((node) => node.move)
        .filter((move): move is GameMoveRecord => move !== null),
    [path],
  );
  const currentStatus = useMemo(() => getStatusForFen(currentFen), [currentFen]);
  const captured = useMemo(() => getCapturedMaterial(currentMoves), [currentMoves]);
  const opening = useMemo(
    () => identifyOpening(currentMoves.map((move) => move.san)),
    [currentMoves],
  );
  const currentPgn = useMemo(() => buildPgnFromTree(tree), [tree]);
  const alternatives = useMemo(
    () => getVariationAlternatives(tree, tree.currentId),
    [tree],
  );
  const isVariationLine = useMemo(
    () =>
      path.slice(1).some((node) => {
        if (!node.parentId) return false;
        const parent = tree.nodes[node.parentId];
        return Boolean(parent && parent.children[0] !== node.id);
      }),
    [path, tree.nodes],
  );
  const canGoPrevious = currentPly > 0;
  const canGoNext = Boolean(getPreferredChild(tree, tree.currentId));

  const reviewStale = useMemo(() => {
    if (!review || !reviewTarget) return false;
    if (reviewTarget.initialFen !== tree.startFen) return true;
    const currentUci = currentMoves.map((move) => move.uci);
    const prefixMatches =
      currentUci.length <= reviewTarget.movesUci.length &&
      currentUci.every((uci, index) => uci === reviewTarget.movesUci[index]);
    if (!prefixMatches) return true;
    const normalized = normalizeReviewSettings(reviewSettings);
    const reviewed = normalizeReviewSettings(review.settings);
    return (
      normalized.depth !== reviewed.depth ||
      normalized.movetimeMs !== reviewed.movetimeMs ||
      normalized.inaccuracyThresholdCp !== reviewed.inaccuracyThresholdCp ||
      normalized.mistakeThresholdCp !== reviewed.mistakeThresholdCp ||
      normalized.blunderThresholdCp !== reviewed.blunderThresholdCp ||
      normalized.winningThresholdCp !== reviewed.winningThresholdCp
    );
  }, [currentMoves, review, reviewSettings, reviewTarget, tree.startFen]);

  const terminalOutcome: "white" | "black" | "draw" | null =
    currentStatus.isGameOver
      ? currentStatus.isCheckmate
        ? currentStatus.winner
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

  const positionAnalysis = usePositionAnalysis({
    fen: currentFen,
    autoAnalyze:
      autoAnalyze &&
      !isReviewing &&
      !currentStatus.isGameOver &&
      !(review && !reviewStale && currentPly <= review.moves.length && (currentPly === 0 || review.moves[currentPly - 1])),
    engineStatus: stockfish.status,
    analyze: stockfish.analyze,
    settings,
  });

  const activeSnapshot =
    positionAnalysis.snapshot?.fen === currentFen
      ? positionAnalysis.snapshot
      : null;
  const activeResult =
    positionAnalysis.result?.fen === currentFen
      ? positionAnalysis.result
      : null;

  const liveEvaluationScore = useMemo<EngineScore | null>(() => {
    if (!activeSnapshot) return null;
    const line =
      activeSnapshot.lines.find((item) => item.multipv === 1) ??
      activeSnapshot.lines[0];
    if (!line) return null;
    return toWhitePerspective(line.score, activeSnapshot.sideToMove);
  }, [activeSnapshot]);

  const reviewedMove =
    review && !reviewStale && currentPly > 0 && currentPly <= review.moves.length
      ? review.moves[currentPly - 1]
      : null;

  const [summaryArmed, setSummaryArmed] = useState<{
    review: GameReview;
    ply: number;
    revision: number;
  } | null>(null);
  const summaryRevisionRef = useRef(0);
  const currentPlyRef = useRef(currentPly);

  useEffect(() => {
    currentPlyRef.current = currentPly;
  }, [currentPly]);

  const summaryActive =
    summaryArmed !== null &&
    summaryArmed.review === review &&
    summaryArmed.ply === currentPly &&
    !reviewStale;

  const analysisNarration = useMemo(() => {
    if (summaryActive && summaryArmed) {
      return {
        key: `summary:${summaryArmed.revision}`,
        ...buildReviewSummaryNarration(summaryArmed.review),
      };
    }
    if (reviewedMove) {
      return {
        key: `move:${reviewedMove.ply}:${reviewedMove.san}:${reviewedMove.classification}:${
          reviewedMove.isBestMove ? "best" : "other"
        }:${Math.round(reviewedMove.accuracy)}`,
        ...buildReviewedMoveNarration(reviewedMove),
      };
    }
    return null;
  }, [reviewedMove, summaryActive, summaryArmed]);
  const voice = useVoiceNarration(analysisNarration?.text ?? null, {
    key: analysisNarration?.key,
    context: analysisNarration?.context ?? "reviewing",
  });
  const voiceBusy = voice.isSpeaking;
  const stopVoice = voice.stop;

  const reviewEvaluation = useMemo<EngineScore | null>(() => {
    if (!review || reviewStale) return null;
    if (currentPly === 0) return review.moves[0]?.before.score ?? null;
    if (currentPly <= review.moves.length) {
      return review.moves[currentPly - 1]?.after.score ?? null;
    }
    return null;
  }, [currentPly, review, reviewStale]);

  const evaluationScore = reviewEvaluation ?? liveEvaluationScore;

  const liveBestMoveUci = useMemo(() => {
    if (activeResult?.bestMove) return activeResult.bestMove;
    return (
      activeSnapshot?.lines.find((line) => line.multipv === 1)?.pv[0] ??
      activeSnapshot?.lines[0]?.pv[0] ??
      null
    );
  }, [activeResult, activeSnapshot]);

  const reviewBestMoveUci =
    review && !reviewStale && currentPly < review.moves.length
      ? (review.moves[currentPly]?.bestMove ?? null)
      : null;
  const bestMoveUci = reviewBestMoveUci ?? (isReviewing ? null : liveBestMoveUci);

  const selectedLine =
    selectedLineState.fen === currentFen ? selectedLineState.line : 1;
  const handleSelectLine = useCallback(
    (multipv: number) => setSelectedLineState({ line: multipv, fen: currentFen }),
    [currentFen],
  );

  const aiContext = useMemo(() => {
    const snapshot = activeSnapshot;
    const selectedLineData =
      snapshot?.lines.find((item) => item.multipv === selectedLine) ??
      snapshot?.lines[0];
    const engine =
      snapshot && selectedLineData
        ? {
            source: "stockfish" as const,
            fen: currentFen,
            depth: snapshot.depth,
            score: selectedLineData.score,
            bestMove: bestMoveUci,
            pv: selectedLineData.pv.slice(0, 12),
            pvSan: pvToSan(currentFen, selectedLineData.pv).slice(0, 12),
            lines: snapshot.lines.slice(0, 3).map((line) => ({
              multipv: line.multipv,
              depth: line.depth,
              score: line.score,
              pv: line.pv.slice(0, 12),
              pvSan: pvToSan(currentFen, line.pv).slice(0, 12),
            })),
          }
        : undefined;
    return {
      fen: currentFen,
      pgn: currentPgn,
      moves: currentMoves.map((move) => move.san),
      ...(currentNode.move?.san ? { selectedMove: currentNode.move.san } : {}),
      ...(opening?.name ? { openingName: opening.name } : {}),
      ...(engine ? { engine } : {}),
    };
  }, [
    activeSnapshot,
    bestMoveUci,
    currentNode.move,
    currentFen,
    currentMoves,
    currentPgn,
    opening,
    selectedLine,
  ]);
  useAiContextPublisher("analysis", aiContext);

  const reviewMovesByPly = useMemo(() => {
    const map = new Map<number, GameReview["moves"][number]>();
    if (review && !reviewStale) {
      for (const move of review.moves) map.set(move.ply, move);
    }
    return map;
  }, [review, reviewStale]);

  const historyEntries = useMemo<MoveHistoryEntry[]>(() => {
    const entries: MoveHistoryEntry[] = [];
    path.slice(1).forEach((node, index) => {
      const move = node.move;
      if (!move) return;
      const ply = index + 1;
      const reviewed = reviewMovesByPly.get(ply);
      entries.push({
        ply,
        moveNumber: move.moveNumber,
        color: move.color,
        san: move.san,
        annotation: reviewed ? (
          <ClassificationIcon classification={reviewed.classification} />
        ) : undefined,
        title: reviewed
          ? `${CLASSIFICATION_META[reviewed.classification].label} · ${reviewed.accuracy.toFixed(0)}% accuracy${
              reviewed.missedOpportunity ? " · missed opportunity" : ""
            }`
          : move.san,
      });
    });
    return entries;
  }, [path, reviewMovesByPly]);

  const totalPlies = useMemo(() => {
    let cursor = tree;
    let guard = 0;
    while (guard < 600) {
      const next = getPreferredChild(cursor, cursor.currentId);
      if (!next) break;
      cursor = goNext(cursor);
      guard += 1;
    }
    return pathToNode(cursor, cursor.currentId).length - 1;
  }, [tree]);

  const playback = useMovePlayback({
    currentPly,
    totalPlies: Math.max(totalPlies, currentPly),
    onGoToPly: useCallback((ply: number) => {
      setSummaryArmed(null);
      setTree((previous) => goToPly(previous, ply));
    }, []),
    hold: voiceBusy,
    resetKey: treeGeneration,
  });
  const pausePlayback = playback.pause;

  useEffect(() => {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const narrow = window.innerWidth < 768;
    const lowCores = (navigator.hardwareConcurrency ?? 8) <= 4;
    if (coarse || narrow || lowCores) {
      queueMicrotask(() => {
        setSettings(MOBILE_ANALYSIS_SETTINGS);
        setReviewSettings({ ...DEFAULT_REVIEW_SETTINGS, depth: 10 });
      });
    }
  }, []);

  useEffect(
    () => () => {
      reviewAbortRef.current?.abort();
    },
    [],
  );

  const applyMove = useCallback(
    (input: MoveInput): boolean => {
      pausePlayback();
      setSummaryArmed(null);
      const result = playMoveInTree(tree, input);
      if (!result.ok) {
        toast.error(result.error);
        return false;
      }
      setTree(result.tree);
      return true;
    },
    [pausePlayback, tree],
  );

  const handlePlayUci = useCallback(
    (uci: string) => {
      const parsed = parseUciMove(uci);
      if (!parsed) {
        toast.error("The engine returned an invalid move.");
        return;
      }
      applyMove(parsed);
    },
    [applyMove],
  );

  const handleSelectReviewPly = useCallback(
    (ply: number) => {
      pausePlayback();
      setSummaryArmed(null);
      setTree((previous) => {
        const nodeId = reviewTarget?.nodeIds[ply - 1];
        const reviewed = review?.moves[ply - 1];
        const node = nodeId ? previous.nodes[nodeId] : undefined;
        if (nodeId && node && reviewed && node.move?.uci === reviewed.uci) {
          return goToNode(previous, nodeId);
        }
        return goToPly(previous, ply);
      });
    },
    [pausePlayback, review, reviewTarget],
  );

  const startReview = useCallback(
    async (
      input: { initialFen: string; moves: MoveInput[]; nodeIds: string[] },
      options: { force?: boolean } = {},
    ) => {
      if (input.moves.length === 0) return;
      reviewAbortRef.current?.abort();
      stopVoice();
      positionAnalysis.stopAnalysis();
      const normalizedSettings = normalizeReviewSettings(reviewSettings);
      setReviewSettings(normalizedSettings);
      const cacheKey = buildReviewCacheKey({
        initialFen: input.initialFen,
        moves: input.moves,
        settings: normalizedSettings,
      });
      setReviewTarget({
        initialFen: input.initialFen,
        movesUci: input.moves.map(
          (move) => `${move.from}${move.to}${move.promotion ?? ""}`,
        ),
        nodeIds: input.nodeIds,
      });
      setReviewError(null);
      setReviewProgress(null);
      setSummaryArmed(null);
      if (!options.force) {
        const cached = readCachedReview(cacheKey);
        if (cached) {
          setReview(cached);
          setIsReviewing(false);
          setReviewStatus("cached");
          summaryRevisionRef.current += 1;
          setSummaryArmed({
            review: cached,
            ply: currentPlyRef.current,
            revision: summaryRevisionRef.current,
          });
          toast.success("Loaded cached game analysis");
          return;
        }
      }
      setReview(null);
      setIsReviewing(true);
      setReviewStatus("analyzing");
      const controller = new AbortController();
      reviewAbortRef.current = controller;
      try {
        const result = await reviewGameMoves({
          initialFen: input.initialFen,
          moves: input.moves,
          settings: normalizedSettings,
          analyze: (fen, optionsArg, signal) =>
            stockfish.analyze(fen, {
              depth: optionsArg.depth,
              movetimeMs: optionsArg.movetimeMs,
              multiPV: 1,
              skillLevel: preferences.defaultEngineStrength,
              signal,
            }),
          signal: controller.signal,
          onProgress: (progress) => {
            if (!controller.signal.aborted) setReviewProgress(progress);
          },
          onReviewUpdate: (partial) => {
            if (!controller.signal.aborted) setReview(partial);
          },
        });
        if (controller.signal.aborted) return;
        setReview(result);
        setReviewStatus("complete");
        summaryRevisionRef.current += 1;
        setSummaryArmed({
          review: result,
          ply: currentPlyRef.current,
          revision: summaryRevisionRef.current,
        });
        writeCachedReview(cacheKey, result);
        toast.success("Game analysis complete");
      } catch (error) {
        if (
          error instanceof ReviewCancelledError ||
          controller.signal.aborted
        ) {
          setReviewStatus("cancelled");
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : "Could not complete the game analysis.";
        setReviewError(message);
        setReviewStatus("error");
      } finally {
        if (reviewAbortRef.current === controller) {
          reviewAbortRef.current = null;
        }
        setIsReviewing(false);
        setReviewProgress(null);
      }
    },
    [
      positionAnalysis,
      preferences.defaultEngineStrength,
      reviewSettings,
      stockfish,
      stopVoice,
    ],
  );

  const handleImportPgn = useCallback(
    (rawPgn: string): LoadResult => {
      if (!rawPgn.trim()) return { ok: false, error: "Paste a PGN to import." };
      let parsed: ParsedPgnGame;
      try {
        parsed = parsePgnGame(rawPgn);
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error ? error.message : "Could not read that PGN.",
        };
      }
      pausePlayback();
      let nextTree: AnalysisTree;
      try {
        nextTree = loadPgnIntoTree(rawPgn);
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error ? error.message : "Could not load that PGN.",
        };
      }
      setTree(nextTree);
      setTreeGeneration((value) => value + 1);
      setGameMeta({ headers: nextTree.headers, parsed });
      const nodeIds = pathToNode(nextTree, nextTree.currentId)
        .slice(1)
        .map((node) => node.id);
      void startReview(
        {
          initialFen: parsed.initialFen,
          moves: parsed.moves,
          nodeIds,
        },
        { force: false },
      );
      void recordGameAnalysisAction().catch(() => undefined);
      return { ok: true };
    },
    [pausePlayback, startReview],
  );

  const handleLoadFen = useCallback(
    (fen: string): LoadResult => {
      if (!fen) return { ok: false, error: "Enter a FEN to load." };
      try {
        const nextTree = loadFenIntoTree(fen);
        reviewAbortRef.current?.abort();
        stockfish.stop();
        pausePlayback();
        stopVoice();
        setTree(nextTree);
        setTreeGeneration((value) => value + 1);
        setReview(null);
        setSummaryArmed(null);
        setReviewTarget(null);
        setReviewStatus("idle");
        setReviewError(null);
        setReviewProgress(null);
        setIsReviewing(false);
        setGameMeta({ headers: nextTree.headers, parsed: null });
        return { ok: true };
      } catch (error) {
        return {
          ok: false,
          error:
            error instanceof Error ? error.message : "Could not load that FEN.",
        };
      }
    },
    [pausePlayback, stockfish, stopVoice],
  );

  const handleReset = useCallback(() => {
    reviewAbortRef.current?.abort();
    stockfish.stop();
    pausePlayback();
    stopVoice();
    setTree(resetAnalysisTree());
    setTreeGeneration((value) => value + 1);
    setReview(null);
    setSummaryArmed(null);
    setReviewTarget(null);
    setReviewStatus("idle");
    setReviewError(null);
    setReviewProgress(null);
    setIsReviewing(false);
    setGameMeta(null);
    toast.success("Board reset to the starting position");
  }, [pausePlayback, stockfish, stopVoice]);

  const handleCancelReview = useCallback(() => {
    reviewAbortRef.current?.abort();
    stockfish.stop();
    stopVoice();
    setReviewStatus("cancelled");
    setIsReviewing(false);
    setReviewProgress(null);
  }, [stockfish, stopVoice]);

  const handleStartReviewManual = useCallback(() => {
    if (currentMoves.length === 0) return;
    const moves: MoveInput[] = currentMoves.map((move) => ({
      from: move.from,
      to: move.to,
      promotion: move.promotion ?? undefined,
    }));
    void startReview(
      {
        initialFen: tree.startFen,
        moves,
        nodeIds: path.slice(1).map((node) => node.id),
      },
      { force: true },
    );
  }, [currentMoves, path, startReview, tree.startFen]);

  const annotations = useMemo<BoardAnnotations>(() => {
    const result: BoardAnnotations = {};
    const arrows: NonNullable<BoardAnnotations["arrows"]> = [];
    if (currentNode.move) {
      arrows.push({
        from: currentNode.move.from,
        to: currentNode.move.to,
        color: "#1f7a4d",
        opacity: 0.45,
      });
    }
    if (showBestArrows && bestMoveUci && !currentStatus.isGameOver) {
      const parsed = parseUciMove(bestMoveUci);
      if (parsed) {
        const sameAsPlayed =
          currentNode.move &&
          parsed.from === currentNode.move.from &&
          parsed.to === currentNode.move.to;
        if (!sameAsPlayed) {
          arrows.push({
            from: parsed.from,
            to: parsed.to,
            color: "#2563eb",
            opacity: 0.88,
          });
        }
      }
    }
    if (arrows.length > 0) result.arrows = arrows;
    if (reviewedMove && currentNode.move) {
      const meta = CLASSIFICATION_META[reviewedMove.classification];
      result.badges = [
        {
          square: currentNode.move.to,
          label: meta.label,
          symbol: meta.symbol,
          icon: meta.boardIcon,
          tone: meta.tone,
          position: "top-right",
        },
      ];
      if (reviewedMove.missedOpportunity) {
        result.badges.push({
          square: currentNode.move.to,
          label: MISSED_OPPORTUNITY_META.label,
          icon: "alert",
          tone: MISSED_OPPORTUNITY_META.tone,
          position: "top-left",
        });
      }
    }
    return result;
  }, [
    bestMoveUci,
    currentNode.move,
    currentStatus.isGameOver,
    reviewedMove,
    showBestArrows,
  ]);

  const progressPercent =
    reviewProgress && reviewProgress.total > 0
      ? Math.min(100, Math.round((reviewProgress.completed / reviewProgress.total) * 100))
      : 0;

  const statusSummary = isReviewing
    ? reviewProgress?.phase === "scoring"
      ? "Scoring moves…"
      : reviewProgress && reviewProgress.total > 0
        ? `Analysing position ${Math.min(reviewProgress.completed + 1, reviewProgress.total)} of ${reviewProgress.total}`
        : "Starting engine analysis…"
    : reviewStatus === "cached"
      ? "Analysis complete (loaded from cache)"
      : reviewStatus === "complete"
        ? "Analysis complete"
        : reviewStatus === "cancelled"
          ? "Analysis cancelled"
          : reviewStatus === "error"
            ? reviewError ?? "Analysis failed"
            : "Import a PGN to start automatic analysis";

  const instruction = (
    <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {currentNode.move ? (
            <>
              <Badge variant="secondary" className="shrink-0 font-mono text-[0.65rem]">
                {currentNode.move.moveNumber}
                {currentNode.move.color === "white" ? "." : "..."}{" "}
                {currentNode.move.san}
              </Badge>
              {reviewedMove ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "shrink-0 gap-1 rounded-full text-[0.62rem]",
                    CLASSIFICATION_META[reviewedMove.classification].className,
                  )}
                >
                  <ClassificationIcon classification={reviewedMove.classification} />
                  {CLASSIFICATION_META[reviewedMove.classification].label}
                </Badge>
              ) : null}
            </>
          ) : (
            <Badge variant="secondary" className="shrink-0 text-[0.65rem]">
              Starting position
            </Badge>
          )}
          {isVariationLine ? (
            <Badge variant="outline" className="shrink-0 text-[0.62rem]">
              Variation
            </Badge>
          ) : null}
        </div>
        {isReviewing ? (
          <span className="flex shrink-0 items-center gap-1 text-[0.65rem] text-muted-foreground">
            <Loader2 className="size-3 animate-spin" aria-hidden="true" />
            {progressPercent}%
          </span>
        ) : null}
      </div>
      <p
        role={reviewError || reviewStatus === "error" ? "alert" : "status"}
        className="line-clamp-2 text-xs leading-relaxed text-foreground/90"
      >
        {reviewedMove
          ? `${reviewedMove.accuracy.toFixed(0)}% accuracy · ${
              reviewedMove.isBookMove
                ? "Verified opening book move"
                : `Centipawn loss ${reviewedMove.cpLoss}`
            }${reviewedMove.bestMoveSan && !reviewedMove.isBestMove ? ` · Best: ${reviewedMove.bestMoveSan}` : ""}${
              reviewedMove.missedOpportunity ? " · Missed winning opportunity" : ""
            }`
          : currentNode.move
            ? `${currentStatus.label}. Use the controls below to navigate the game.`
            : statusSummary}
      </p>
    </div>
  );

  const summaryPanel = review ? (
    <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-foreground">
            {review.opening
              ? `${review.opening.eco} · ${review.opening.name}`
              : "Not in opening book"}
          </p>
          <p className="text-muted-foreground">
            Overall accuracy {review.overallAccuracy.toFixed(1)}%
          </p>
        </div>
        {reviewStale ? (
          <Badge variant="outline" className="text-[0.6rem]">
            Stale
          </Badge>
        ) : reviewStatus === "cached" ? (
          <Badge variant="outline" className="text-[0.6rem]">
            Cached
          </Badge>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {(["white", "black"] as const).map((side) => {
          const summary = review[side];
          return (
            <div key={side} className="rounded-md border border-border bg-card p-2">
              <p className="flex items-center justify-between gap-2 font-medium capitalize">
                {side}
                <span className="font-mono tabular-nums">
                  {summary.moveCount > 0 ? `${summary.accuracy.toFixed(1)}%` : "—"}
                </span>
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {CLASSIFICATION_ORDER.map((classification) =>
                  summary.counts[classification] > 0 ? (
                    <span
                      key={classification}
                      className={cn(
                        "inline-flex items-center gap-0.5 rounded-full border px-1 text-[0.6rem]",
                        CLASSIFICATION_META[classification].className,
                      )}
                      title={CLASSIFICATION_META[classification].label}
                    >
                      <ClassificationIcon classification={classification} />
                      {summary.counts[classification]}
                    </span>
                  ) : null,
                )}
                {summary.missedOpportunities > 0 ? (
                  <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-1 text-[0.6rem] text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="size-3" aria-hidden="true" />
                    {summary.missedOpportunities}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-[0.65rem] text-muted-foreground">
                Avg cp loss {summary.moveCount > 0 ? summary.averageCpLoss.toFixed(1) : "—"}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  ) : null;

  const reviewSidePanel = (
    <div className="space-y-3">
      <div className="space-y-1.5 rounded-lg border border-border bg-card p-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium">
            {isReviewing ? (
              <Loader2 className="size-3.5 animate-spin text-primary" aria-hidden="true" />
            ) : reviewStatus === "complete" || reviewStatus === "cached" ? (
              <CheckCircle2 className="size-3.5 text-success" aria-hidden="true" />
            ) : reviewStatus === "error" ? (
              <AlertTriangle className="size-3.5 text-destructive" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-3.5 text-muted-foreground" aria-hidden="true" />
            )}
            {statusSummary}
          </span>
          {!isReviewing && currentMoves.length > 0 ? (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={handleStartReviewManual}
              title="Re-run analysis for the current line"
            >
              <RefreshCw className="size-3" aria-hidden="true" />
              Re-analyse
            </Button>
          ) : isReviewing ? (
            <Button type="button" size="xs" variant="outline" onClick={handleCancelReview}>
              Stop
            </Button>
          ) : null}
        </div>
        {isReviewing ? (
          <Progress value={progressPercent} className="h-1.5" aria-label="Analysis progress" />
        ) : null}
        {reviewError && !isReviewing ? (
          <p role="alert" className="text-destructive">
            {reviewError}
          </p>
        ) : null}
        {reviewStale ? (
          <p className="text-[0.68rem] text-highlight-foreground dark:text-highlight">
            The line or review settings changed since this analysis ran. Re-run
            the review to update the results.
          </p>
        ) : null}
        {gameMeta?.parsed ? (
          <p className="text-[0.68rem] text-muted-foreground">
            {gameMeta.parsed.white ?? "White"} vs {gameMeta.parsed.black ?? "Black"}
            {gameMeta.parsed.result ? ` · ${gameMeta.parsed.result}` : ""}
            {gameMeta.parsed.event ? ` · ${gameMeta.parsed.event}` : ""}
          </p>
        ) : null}
      </div>

      {summaryPanel}

      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 py-2 text-xs">
        <label htmlFor="best-arrow-toggle-side" className="flex items-center gap-1.5">
          <Crosshair className="size-3.5 text-primary" aria-hidden="true" />
          Best-move arrows
        </label>
        <Switch
          id="best-arrow-toggle-side"
          checked={showBestArrows}
          onCheckedChange={setShowBestArrows}
        />
      </div>

      <MoveHistory
        entries={historyEntries}
        currentPly={currentPly > 0 ? currentPly : null}
        onSelectPly={handleSelectReviewPly}
        emptyMessage="Play a move on the board or import a PGN to begin."
        scrollClassName="max-h-[42vh]"
      />

      {alternatives.previous.length > 0 || alternatives.next.length > 1 ? (
        <div className="space-y-2 border-t border-border pt-2.5">
          {alternatives.previous.length > 0 ? (
            <div className="space-y-1">
              <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-muted-foreground">
                Other variations here
              </p>
              <div className="flex flex-wrap gap-1.5">
                {alternatives.previous.map((branch) => (
                  <Button
                    key={branch.nodeId}
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      pausePlayback();
                      setTree((previous) => goToNode(previous, branch.nodeId));
                    }}
                  >
                    {branch.san}
                    {branch.isMainline ? (
                      <span className="text-[0.6rem] uppercase text-muted-foreground">
                        main
                      </span>
                    ) : null}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}
          {alternatives.next.length > 1 ? (
            <div className="space-y-1">
              <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-muted-foreground">
                Continue with
              </p>
              <div className="flex flex-wrap gap-1.5">
                {alternatives.next.map((branch) => {
                  const selected =
                    currentNode.lastSelectedChildId === branch.nodeId ||
                    (!currentNode.lastSelectedChildId &&
                      currentNode.children[0] === branch.nodeId);
                  return (
                    <Button
                      key={branch.nodeId}
                      type="button"
                      variant={selected ? "default" : "outline"}
                      size="xs"
                      onClick={() => {
                        pausePlayback();
                        setTree((previous) => goToNode(previous, branch.nodeId));
                      }}
                    >
                      {branch.san}
                    </Button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  const engineError = stockfish.error ?? positionAnalysis.error;

  const enginePanelContent = (
    <div className="space-y-3">
      <EnginePanel
        status={stockfish.status}
        info={stockfish.info}
        error={engineError}
        snapshot={isReviewing ? null : activeSnapshot}
        isAnalyzing={positionAnalysis.isAnalyzing || isReviewing}
        fen={currentFen}
        bestMoveUci={isReviewing ? null : bestMoveUci}
        selectedLine={selectedLine}
        onSelectLine={handleSelectLine}
        onPlayMove={handlePlayUci}
        onRetry={() => {
          void stockfish.retry();
        }}
        onStop={positionAnalysis.stopAnalysis}
        disabled={isReviewing}
        gameOverLabel={terminalOutcome ? currentStatus.label : null}
      />
      <AnalysisControls
        settings={settings}
        onSettingsChange={setSettings}
        autoAnalyze={autoAnalyze}
        onAutoAnalyzeChange={setAutoAnalyze}
        isAnalyzing={positionAnalysis.isAnalyzing}
        onStop={positionAnalysis.stopAnalysis}
        onAnalyzeNow={positionAnalysis.analyzeNow}
        disabled={isReviewing}
      />
    </div>
  );

  const pgnPanelContent = (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" size="sm" onClick={() => setImportOpen(true)}>
          <FileUp className="size-3.5" aria-hidden="true" />
          Import PGN
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setExportOpen(true)}
        >
          <Download className="size-3.5" aria-hidden="true" />
          Export PGN
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleStartReviewManual}
          disabled={currentMoves.length === 0 || isReviewing}
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Analyse line
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleReset}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          Clear PGN
        </Button>
      </div>
      {gameMeta?.parsed ? (
        <div className="space-y-1 rounded-lg border border-border bg-muted/20 p-2.5 text-xs">
          <p className="font-semibold text-foreground">
            {gameMeta.parsed.white ?? "White"} vs {gameMeta.parsed.black ?? "Black"}
          </p>
          <p className="text-muted-foreground">
            {gameMeta.parsed.moveCount} plies
            {gameMeta.parsed.result ? ` · Result ${gameMeta.parsed.result}` : ""}
            {gameMeta.parsed.date ? ` · ${gameMeta.parsed.date}` : ""}
          </p>
          {gameMeta.parsed.event ? (
            <p className="text-muted-foreground">{gameMeta.parsed.event}</p>
          ) : null}
        </div>
      ) : null}
      <PositionIo
        fen={currentFen}
        pgn={currentPgn}
        onLoadFen={handleLoadFen}
        onLoadPgn={handleImportPgn}
        trigger={
          <Button type="button" variant="outline" size="sm" className="w-full">
            <FileCode2 className="size-3.5" aria-hidden="true" />
            FEN / PGN import &amp; export
          </Button>
        }
      />
      <p className="text-xs leading-relaxed text-muted-foreground">
        Importing a valid PGN automatically starts the full Stockfish game
        review. Completed reviews are cached locally for the same game and
        settings.
      </p>
    </div>
  );

  const positionPanelContent = (
    <PositionInfoPanel
      fen={currentFen}
      status={currentStatus}
      opening={opening}
      captured={captured}
      lineLength={currentMoves.length}
    />
  );

  const reviewDetailsPanel = (
    <GameReviewPanel
      settings={reviewSettings}
      onSettingsChange={setReviewSettings}
      review={review}
      reviewStale={reviewStale}
      isReviewing={isReviewing}
      progress={reviewProgress}
      error={reviewError}
      moveCount={currentMoves.length}
      engineStatus={stockfish.status}
      onStart={handleStartReviewManual}
      onCancel={handleCancelReview}
      onSelectPly={handleSelectReviewPly}
    />
  );

  const panels = [
    {
      id: "moves",
      label: "Moves & review",
      description: "Move list, game summary, and analysis status",
      content: reviewSidePanel,
    },
    {
      id: "engine",
      label: "Engine & live analysis",
      description: "Stockfish lines, evaluation, and live settings",
      content: enginePanelContent,
    },
    {
      id: "review",
      label: "Game review",
      description: "Review thresholds, progress, and detailed summary",
      content: reviewDetailsPanel,
    },
    {
      id: "pgn",
      label: "PGN & game",
      description: "Import, paste, copy, export, or clear PGN",
      content: pgnPanelContent,
    },
    {
      id: "position",
      label: "Position info",
      description: "FEN, castling, opening, and captured material",
      content: positionPanelContent,
    },
  ];

  return (
    <>
      <UniversalChessWorkspace
        fen={currentFen}
        orientation={orientationState.orientation}
        onFlip={orientationState.flip}
        isManualOrientation={orientationState.isManual}
        onReturnToAutoOrientation={orientationState.resetToAuto}
        onMove={applyMove}
        interactive
        lastMove={
          currentNode.move
            ? { from: currentNode.move.from, to: currentNode.move.to }
            : null
        }
        annotations={annotations}
        evaluation={{
          score: evaluationScore,
          isAnalyzing:
            isReviewing ||
            (!reviewEvaluation && positionAnalysis.isAnalyzing) ||
            stockfish.status === "loading",
          engineLoading: stockfish.status === "loading",
          engineUnavailable: stockfish.status === "error",
          terminalLabel,
          terminalOutcome,
        }}
        instruction={instruction}
        topBar={
          <div className="flex min-w-0 items-center gap-2">
            <p className="truncate text-sm font-semibold">Analysis</p>
            {reviewStatus === "complete" || reviewStatus === "cached" ? (
              <Badge variant="outline" className="hidden shrink-0 text-[0.62rem] sm:inline-flex">
                Reviewed
              </Badge>
            ) : isReviewing ? (
              <Badge variant="outline" className="hidden shrink-0 text-[0.62rem] sm:inline-flex">
                Analysing {progressPercent}%
              </Badge>
            ) : null}
          </div>
        }
        topBarActions={
          <>
            <VoiceCoachControl
              narrationText={analysisNarration?.text ?? null}
              context="reviewing"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-xl px-2.5"
              onClick={() => setImportOpen(true)}
              title="Import PGN"
              aria-label="Import PGN"
            >
              <FileUp className="size-4" aria-hidden="true" />
              <span className="hidden lg:inline">Import</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-xl px-2.5"
              onClick={() => setExportOpen(true)}
              title="Export PGN"
              aria-label="Export PGN"
            >
              <Download className="size-4" aria-hidden="true" />
              <span className="hidden lg:inline">Export</span>
            </Button>
            <Button
              type="button"
              variant={showBestArrows ? "secondary" : "outline"}
              size="sm"
              className="h-9 rounded-xl px-2.5"
              onClick={() => setShowBestArrows((value) => !value)}
              aria-pressed={showBestArrows}
              aria-label="Toggle best-move arrows"
              title="Toggle best-move arrows"
            >
              <Crosshair className="size-4" aria-hidden="true" />
              <span className="hidden lg:inline">Arrows</span>
            </Button>
          </>
        }
        controls={{
          currentPly,
          totalPlies: Math.max(totalPlies, currentPly),
          onFirst: playback.first,
          onPrevious: playback.previous,
          onNext: playback.next,
          onLast: playback.last,
          canGoPrevious,
          canGoNext,
          playing: playback.playing,
          onPlayToggle: playback.toggle,
          playbackSpeed: playback.speed,
          onPlaybackSpeedChange: playback.setSpeed,
          onReset: handleReset,
          resetLabel: "Reset board",
        }}
        sidePanel={reviewSidePanel}
        sidePanelTitle={
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">Moves &amp; review</span>
            {currentMoves.length > 0 ? (
              <Badge variant="outline" className="rounded-full text-[0.62rem]">
                {currentMoves.length} {currentMoves.length === 1 ? "move" : "moves"}
              </Badge>
            ) : null}
          </div>
        }
        panels={panels}
        menuTitle="Analysis menu"
      />

      <PGNImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImport={handleImportPgn}
      />
      <PGNExportDialog
        open={exportOpen}
        onOpenChange={setExportOpen}
        pgn={currentPgn}
        onClear={handleReset}
      />
    </>
  );
}
