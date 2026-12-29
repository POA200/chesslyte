"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { FileCode2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BoardControls } from "@/components/chess/board-controls";
import { BOARD_THEMES } from "@/components/chess/board-theme";
import { ChessBoardView } from "@/components/chess/chess-board-view";
import { MoveHistory, type MoveHistoryEntry } from "@/components/chess/move-history";
import { PositionIo, type LoadResult } from "@/components/chess/position-io";
import { usePositionAnalysis } from "@/hooks/use-position-analysis";
import { useStockfish } from "@/hooks/use-stockfish";
import {
  getCapturedMaterial,
  getStatusForFen,
  parseUciMove,
  type GameMoveRecord,
  type MoveInput,
} from "@/modules/chess/game";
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
  goPrevious,
  goToEnd,
  goToNode,
  goToPly,
  goToRoot,
  loadFenIntoTree,
  loadPgnIntoTree,
  pathToNode,
  playMoveInTree,
  resetAnalysisTree,
  type AnalysisTree,
} from "@/modules/analysis/tree";
import { toWhitePerspective } from "@/modules/engine/evaluation";
import type { EngineScore } from "@/modules/engine/types";
import { AnalysisControls, type AnalysisSettings } from "./analysis-controls";
import { EnginePanel } from "./engine-panel";
import { EvaluationBar } from "./evaluation-bar";
import { GameReviewPanel } from "./game-review-panel";
import { PositionInfoPanel } from "./position-info-panel";
import { ClassificationDot } from "./classification-meta";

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

export function AnalysisWorkspace() {
  const [tree, setTree] = useState<AnalysisTree>(() => createAnalysisTree());
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const [autoAnalyze, setAutoAnalyze] = useState(true);
  const [settings, setSettings] = useState<AnalysisSettings>(
    DESKTOP_ANALYSIS_SETTINGS,
  );
  const [reviewSettings, setReviewSettings] = useState<ReviewSettings>(
    DEFAULT_REVIEW_SETTINGS,
  );
  const [selectedLineState, setSelectedLineState] = useState<{
    line: number;
    fen: string;
  }>({ line: 1, fen: "" });

  const [review, setReview] = useState<GameReview | null>(null);
  const [reviewPathNodeIds, setReviewPathNodeIds] = useState<string[]>([]);
  const [isReviewing, setIsReviewing] = useState(false);
  const [reviewProgress, setReviewProgress] = useState<ReviewProgress | null>(
    null,
  );
  const [reviewError, setReviewError] = useState<string | null>(null);
  const reviewAbortRef = useRef<AbortController | null>(null);

  const stockfish = useStockfish({ autoInit: true });

  const currentNode = tree.nodes[tree.currentId] ?? tree.nodes[tree.rootId];
  const currentFen = currentNode.fen;
  const selectedLine =
    selectedLineState.fen === currentFen ? selectedLineState.line : 1;
  const handleSelectLine = useCallback(
    (multipv: number) => {
      setSelectedLineState({ line: multipv, fen: currentFen });
    },
    [currentFen],
  );
  const path = useMemo(
    () => pathToNode(tree, tree.currentId),
    [tree],
  );
  const currentMoves = useMemo(
    () =>
      path
        .slice(1)
        .map((node) => node.move)
        .filter((move): move is GameMoveRecord => move !== null),
    [path],
  );
  const currentStatus = useMemo(() => getStatusForFen(currentFen), [currentFen]);
  const captured = useMemo(
    () => getCapturedMaterial(currentMoves),
    [currentMoves],
  );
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
  const canGoPrevious = Boolean(currentNode.parentId);
  const canGoNext = Boolean(getPreferredChild(tree, tree.currentId));

  const reviewStale = useMemo(() => {
    if (!review) return false;
    if (review.initialFen !== tree.startFen) return true;
    const reviewedUci = review.moves.map((move) => move.uci);
    const currentUci = currentMoves.map((move) => move.uci);
    // Navigating backward/forward within the reviewed line keeps results valid;
    // extending or branching away from it marks them stale.
    return !(
      currentUci.length <= reviewedUci.length &&
      currentUci.every((uci, index) => uci === reviewedUci[index])
    );
  }, [currentMoves, review, tree.startFen]);

  const terminalOutcome: "white" | "black" | "draw" | null = currentStatus.isGameOver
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
    autoAnalyze: autoAnalyze && !isReviewing && !currentStatus.isGameOver,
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

  const arrows = useMemo(() => {
    if (!activeSnapshot || activeSnapshot.fen !== currentFen) return undefined;
    const lines = activeSnapshot.lines;
    if (lines.length === 0) return undefined;
    const line =
      lines.find((item) => item.multipv === selectedLine) ?? lines[0];
    const uci = line?.pv[0];
    if (!uci) return undefined;
    const parsed = parseUciMove(uci);
    if (!parsed) return undefined;
    return [
      {
        startSquare: parsed.from,
        endSquare: parsed.to,
        color: BOARD_THEMES.forest.arrow,
      },
    ];
  }, [activeSnapshot, currentFen, selectedLine]);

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
      const reviewed = reviewMovesByPly.get(index + 1);
      entries.push({
        ply: index + 1,
        moveNumber: move.moveNumber,
        color: move.color,
        san: move.san,
        annotation: reviewed ? (
          <ClassificationDot classification={reviewed.classification} />
        ) : undefined,
        title: reviewed
          ? `${reviewed.classification} · ${reviewed.accuracy.toFixed(0)}% accuracy${
              reviewed.missedOpportunity ? " · missed opportunity" : ""
            }`
          : move.san,
      });
    });
    return entries;
  }, [path, reviewMovesByPly]);

  useEffect(() => {
    let defaulted = false;
    const maybeDefault = () => {
      if (defaulted) return;
      defaulted = true;
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      const narrow = window.innerWidth < 768;
      const lowCores = (navigator.hardwareConcurrency ?? 8) <= 4;
      if (coarse || narrow || lowCores) {
        setSettings(MOBILE_ANALYSIS_SETTINGS);
        setReviewSettings({
          ...DEFAULT_REVIEW_SETTINGS,
          depth: 10,
        });
      }
    };
    maybeDefault();
  }, []);

  useEffect(
    () => () => {
      reviewAbortRef.current?.abort();
    },
    [],
  );

  const applyMove = useCallback(
    (input: MoveInput): boolean => {
      const result = playMoveInTree(tree, input);
      if (!result.ok) {
        toast.error(result.error);
        return false;
      }
      setTree(result.tree);
      return true;
    },
    [tree],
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

  const handleSelectPathPly = useCallback(
    (ply: number) => {
      setTree((previous) => {
        const node = pathToNode(previous, previous.currentId)[ply];
        return node ? goToNode(previous, node.id) : previous;
      });
    },
    [],
  );

  const handleLoadFen = useCallback((fen: string): LoadResult => {
    if (!fen) return { ok: false, error: "Enter a FEN to load." };
    try {
      setTree(loadFenIntoTree(fen));
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof Error ? error.message : "Could not load that FEN.",
      };
    }
  }, []);

  const handleLoadPgn = useCallback((pgn: string): LoadResult => {
    if (!pgn) return { ok: false, error: "Paste a PGN to import." };
    try {
      setTree(loadPgnIntoTree(pgn));
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof Error ? error.message : "Could not load that PGN.",
      };
    }
  }, []);

  const handleReset = () => {
    setTree(resetAnalysisTree());
    toast.success("Board reset to the starting position");
  };

  const handleStartReview = async () => {
    if (isReviewing || currentMoves.length === 0) return;
    const movesForReview: MoveInput[] = currentMoves.map((move) => ({
      from: move.from,
      to: move.to,
      promotion: move.promotion ?? undefined,
    }));
    const nodeIds = path.slice(1).map((node) => node.id);
    const initialFen = tree.startFen;
    const normalizedSettings = normalizeReviewSettings(reviewSettings);
    setReviewSettings(normalizedSettings);

    const controller = new AbortController();
    reviewAbortRef.current = controller;
    setReviewError(null);
    setReviewProgress(null);
    setIsReviewing(true);
    setReview(null);
    setReviewPathNodeIds([]);
    positionAnalysis.stopAnalysis();

    try {
      const result = await reviewGameMoves({
        initialFen,
        moves: movesForReview,
        settings: normalizedSettings,
        analyze: (fen, options, signal) =>
          stockfish.analyze(fen, {
            depth: options.depth,
            movetimeMs: options.movetimeMs,
            multiPV: 1,
            skillLevel: 20,
            signal,
          }),
        signal: controller.signal,
        onProgress: (progress) => {
          if (!controller.signal.aborted) setReviewProgress(progress);
        },
      });
      if (controller.signal.aborted) return;
      setReview(result);
      setReviewPathNodeIds(nodeIds);
      toast.success("Game review complete");
    } catch (error) {
      if (
        error instanceof ReviewCancelledError ||
        controller.signal.aborted
      ) {
        return;
      }
      setReviewError(
        error instanceof Error
          ? error.message
          : "Could not complete the game review.",
      );
    } finally {
      if (reviewAbortRef.current === controller) {
        reviewAbortRef.current = null;
      }
      setIsReviewing(false);
      setReviewProgress(null);
    }
  };

  const handleCancelReview = () => {
    reviewAbortRef.current?.abort();
    stockfish.stop();
  };

  const handleSelectReviewPly = (ply: number) => {
    setTree((previous) => {
      const nodeId = reviewPathNodeIds[ply - 1];
      const reviewedMove = review?.moves[ply - 1];
      const node = nodeId ? previous.nodes[nodeId] : undefined;
      if (
        nodeId &&
        node &&
        reviewedMove &&
        node.move?.uci === reviewedMove.uci
      ) {
        return goToNode(previous, nodeId);
      }
      return goToPly(previous, ply);
    });
  };

  const engineError = stockfish.error ?? positionAnalysis.error;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-5">
        <div className="flex items-stretch gap-3 sm:gap-4">
          <EvaluationBar
            score={isReviewing ? null : evaluationScore}
            orientation={orientation}
            isAnalyzing={positionAnalysis.isAnalyzing}
            terminalLabel={isReviewing ? null : terminalLabel}
            terminalOutcome={isReviewing ? null : terminalOutcome}
            className="py-0.5"
          />
          <div className="mx-auto min-w-0 flex-1 max-w-[44rem]">
            <ChessBoardView
              fen={currentFen}
              orientation={orientation}
              onMove={applyMove}
              lastMove={
                currentNode.move
                  ? {
                      from: currentNode.move.from,
                      to: currentNode.move.to,
                    }
                  : null
              }
              checkSquare={currentStatus.isCheck ? undefined : null}
              arrows={isReviewing ? undefined : arrows}
              boardTheme="forest"
              showAnimations
            />
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-[44rem] flex-wrap items-center gap-2">
          <BoardControls
            orientation={orientation}
            onFlip={() =>
              setOrientation((value) =>
                value === "white" ? "black" : "white",
              )
            }
            onReset={handleReset}
            onFirst={() => setTree((previous) => goToRoot(previous))}
            onPrevious={() => setTree((previous) => goPrevious(previous))}
            onNext={() => setTree((previous) => goNext(previous))}
            onLast={() => setTree((previous) => goToEnd(previous))}
            canGoPrevious={canGoPrevious}
            canGoNext={canGoNext}
            className="flex-1"
          />
          <PositionIo
            fen={currentFen}
            pgn={currentPgn}
            onLoadFen={handleLoadFen}
            onLoadPgn={handleLoadPgn}
            trigger={
              <Button type="button" variant="outline" size="sm">
                <FileCode2 className="size-3.5" aria-hidden="true" />
                FEN / PGN
              </Button>
            }
          />
        </div>

        <Card size="sm" className="mx-auto w-full max-w-[44rem] shadow-none">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                Moves
                {isVariationLine ? (
                  <Badge
                    variant="outline"
                    className="rounded-full border-highlight/40 bg-highlight-soft px-1.5 py-0 text-[0.62rem] font-medium text-highlight-foreground dark:text-highlight"
                  >
                    Variation
                  </Badge>
                ) : null}
              </CardTitle>
              <span className="text-xs text-muted-foreground">
                {currentMoves.length}{" "}
                {currentMoves.length === 1 ? "move" : "moves"} in line
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <MoveHistory
              entries={historyEntries}
              currentPly={path.length - 1}
              onSelectPly={handleSelectPathPly}
              emptyMessage="Play a move on the board or import a FEN / PGN to begin."
              scrollClassName="max-h-60"
            />

            {alternatives.previous.length > 0 ||
            alternatives.next.length > 1 ? (
              <div className="space-y-2.5 border-t border-border pt-3">
                {alternatives.previous.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-muted-foreground">
                      Other variations at this move
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {alternatives.previous.map((branch) => (
                        <Button
                          key={branch.nodeId}
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() =>
                            setTree((previous) =>
                              goToNode(previous, branch.nodeId),
                            )
                          }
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
                  <div className="space-y-1.5">
                    <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-muted-foreground">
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
                            onClick={() =>
                              setTree((previous) =>
                                goToNode(previous, branch.nodeId),
                              )
                            }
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
          </CardContent>
        </Card>
      </div>

      <div className="min-w-0 space-y-5">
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
          onStart={() => {
            void handleStartReview();
          }}
          onCancel={handleCancelReview}
          onSelectPly={handleSelectReviewPly}
        />

        <PositionInfoPanel
          fen={currentFen}
          status={currentStatus}
          opening={opening}
          captured={captured}
          lineLength={currentMoves.length}
        />
      </div>
    </div>
  );
}
