"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { MoveHistory, type MoveHistoryEntry } from "@/components/chess/move-history";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
import { useMovePlayback } from "@/hooks/use-move-playback";
import { useWorkspaceEvaluation } from "@/hooks/use-workspace-evaluation";
import { useAiContextPublisher } from "@/modules/ai-assistant/ui-context";
import type { BoardAnnotations } from "@/modules/chess/annotations";
import {
  createAnalysisTree,
  getPreferredChild,
  getVariationAlternatives,
  goNext,
  goPrevious,
  goToNode,
  goToPly,
  goToRoot,
  pathToNode,
  playMoveInTree,
  type AnalysisTree,
} from "@/modules/analysis/tree";
import { STARTING_FEN, type MoveInput } from "@/modules/chess/game";
import { boardSideFromColor } from "@/modules/chess/orientation";
import { splitSanLine } from "@/modules/openings/content-parse";
import {
  currentPathUcis,
  lineUcis,
  selectLineInTree,
} from "@/modules/openings/tree";
import type { MoveAnnotation } from "@/modules/openings/types";
import type { OpeningVariationView } from "@/modules/openings/view-types";
import { SaveLineToRepertoire, type RepertoireOption } from "./save-line-to-repertoire";

interface OpeningBoardExplorerProps {
  openingId: string;
  openingName: string;
  openingSlug: string;
  openingSide: "WHITE" | "BLACK";
  startFen?: string;
  mainLineMoves: string | null;
  curatedVariations: OpeningVariationView[];
  referenceVariations: OpeningVariationView[];
  repertoires: RepertoireOption[];
  leading?: ReactNode;
  headerActions?: ReactNode;
}

function findDefaultVariation(
  curated: OpeningVariationView[],
  reference: OpeningVariationView[],
  mainLineMoves: string | null,
): OpeningVariationView | null {
  return (
    curated.find((variation) => variation.isMainLine) ??
    curated[0] ??
    reference.find(
      (variation) =>
        mainLineMoves !== null && variation.moves.trim() === mainLineMoves.trim(),
    ) ??
    reference[0] ??
    null
  );
}

function variationPlyCount(variation: { moves: string }): number {
  return splitSanLine(variation.moves).length;
}

export function OpeningBoardExplorer({
  openingId,
  openingName,
  openingSide,
  startFen = STARTING_FEN,
  mainLineMoves,
  curatedVariations,
  referenceVariations,
  repertoires,
  leading,
  headerActions,
}: OpeningBoardExplorerProps) {
  const allVariations = useMemo(
    () => [...curatedVariations, ...referenceVariations],
    [curatedVariations, referenceVariations],
  );
  const initialLine = useMemo(
    () => findDefaultVariation(curatedVariations, referenceVariations, mainLineMoves),
    [curatedVariations, referenceVariations, mainLineMoves],
  );
  const initialTree = useMemo<AnalysisTree>(() => {
    const rootTree = createAnalysisTree(startFen);
    if (!initialLine) return rootTree;
    const selected = selectLineInTree(
      rootTree,
      splitSanLine(initialLine.moves),
      startFen,
    );
    return goToRoot(selected.tree);
  }, [initialLine, startFen]);
  const initialAnnotations = useMemo(() => {
    const map: Record<string, MoveAnnotation[]> = {};
    for (const variation of allVariations) {
      if (variation.annotations.length > 0) {
        map[variation.id] = variation.annotations;
      }
    }
    return map;
  }, [allVariations]);

  const [tree, setTree] = useState<AnalysisTree>(initialTree);
  const [activeLineId, setActiveLineId] = useState<string | null>(
    initialLine?.id ?? null,
  );
  const [annotationsByVariation, setAnnotationsByVariation] =
    useState<Record<string, MoveAnnotation[]>>(initialAnnotations);
  const [loadingAnnotationsId, setLoadingAnnotationsId] = useState<string | null>(
    null,
  );
  const [annotationError, setAnnotationError] = useState<string | null>(null);
  const orientationState = useBoardOrientation(
    boardSideFromColor(openingSide),
  );
  const [search, setSearch] = useState("");
  const [referenceLimit, setReferenceLimit] = useState(80);
  const [repertoireOptions, setRepertoireOptions] = useState<RepertoireOption[]>(
    repertoires,
  );

  const activeLine = useMemo(
    () => allVariations.find((variation) => variation.id === activeLineId) ?? null,
    [activeLineId, allVariations],
  );
  const activeLineUcis = useMemo(
    () => (activeLine ? lineUcis(activeLine.moves, startFen) : []),
    [activeLine, startFen],
  );
  const path = useMemo(() => pathToNode(tree, tree.currentId), [tree]);
  const currentNode = tree.nodes[tree.currentId] ?? tree.nodes[tree.rootId];
  const currentPly = path.length - 1;
  const currentPath = useMemo(() => currentPathUcis(tree), [tree]);
  const onActiveLine =
    Boolean(activeLine) &&
    currentPath.length <= activeLineUcis.length &&
    currentPath.every((uci, index) => uci === activeLineUcis[index]);

  const activeAnnotations = useMemo<MoveAnnotation[]>(() => {
    if (!activeLine) return [];
    return annotationsByVariation[activeLine.id] ?? activeLine.annotations ?? [];
  }, [activeLine, annotationsByVariation]);

  const currentAnnotation = useMemo(() => {
    if (!onActiveLine || currentPly < 1) return null;
    return activeAnnotations.find((note) => note.ply === currentPly) ?? null;
  }, [activeAnnotations, currentPly, onActiveLine]);

  const currentMoves = useMemo(
    () =>
      path
        .slice(1)
        .map((node) => node.move)
        .filter((move): move is NonNullable<typeof move> => Boolean(move)),
    [path],
  );

  const historyEntries = useMemo<MoveHistoryEntry[]>(() => {
    return path.slice(1).map((node, index) => {
      const move = node.move;
      const ply = index + 1;
      const note = onActiveLine
        ? activeAnnotations.find((annotation) => annotation.ply === ply)
        : undefined;
      return {
        ply,
        moveNumber: move?.moveNumber ?? Math.ceil(ply / 2),
        color: move?.color ?? "white",
        san: move?.san ?? "",
        title: note?.text ?? move?.san ?? "",
      };
    });
  }, [activeAnnotations, onActiveLine, path]);

  const alternatives = useMemo(
    () => getVariationAlternatives(tree, tree.currentId),
    [tree],
  );

  const filteredVariations = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const match = (variation: OpeningVariationView) => {
      if (!needle) return true;
      return [variation.name, variation.ecoCode ?? "", variation.moves]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    };
    return {
      curated: curatedVariations.filter(match),
      reference: referenceVariations.filter(match),
    };
  }, [curatedVariations, referenceVariations, search]);

  const totalPlies = useMemo(() => {
    let cursor = tree;
    let guard = 0;
    while (guard < 500) {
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
      setTree((previous) => goToPly(previous, ply));
    }, []),
  });

  const selectVariation = useCallback(
    (variation: OpeningVariationView) => {
      playback.pause();
      try {
        const selected = selectLineInTree(
          tree,
          splitSanLine(variation.moves),
          startFen,
        );
        setTree(goToRoot(selected.tree));
        setActiveLineId(variation.id);
        setAnnotationError(null);
        const alreadyLoaded =
          Boolean(annotationsByVariation[variation.id]) &&
          (annotationsByVariation[variation.id]?.length ?? 0) > 0;
        if (!alreadyLoaded && variation.annotations.length === 0) {
          setLoadingAnnotationsId(variation.id);
          void fetch(`/api/openings/variations/${variation.id}`)
            .then(async (response) => {
              if (!response.ok) throw new Error("Could not load move notes.");
              return (await response.json()) as { annotations?: MoveAnnotation[] };
            })
            .then((data) => {
              setAnnotationsByVariation((previous) => ({
                ...previous,
                [variation.id]: data.annotations ?? [],
              }));
            })
            .catch(() => {
              setAnnotationError("Could not load move notes for this line.");
            })
            .finally(() => {
              setLoadingAnnotationsId((current) =>
                current === variation.id ? null : current,
              );
            });
        }
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Could not load that variation.",
        );
      }
    },
    [annotationsByVariation, playback, startFen, tree],
  );

  const handleMove = (input: MoveInput): boolean => {
    const result = playMoveInTree(tree, input);
    if (!result.ok) {
      toast.error(result.error);
      return false;
    }
    setTree(result.tree);
    return true;
  };


  const goToPathPly = (ply: number) => {
    playback.pause();
    setTree((previous) => {
      const startPath = pathToNode(previous, previous.currentId);
      const node = startPath[ply];
      return node ? goToNode(previous, node.id) : previous;
    });
  };

  const currentFen = currentNode.fen;
  const evaluation = useWorkspaceEvaluation({ fen: currentFen });
  const currentMove = currentNode.move;
  const aiContext = useMemo(
    () => ({
      openingName,
      fen: currentFen,
      moves: currentMoves.map((move) => move.san),
      ...(currentMove?.san ? { selectedMove: currentMove.san } : {}),
    }),
    [currentFen, currentMove, currentMoves, openingName],
  );
  useAiContextPublisher(`opening-board:${openingId}`, aiContext);

  const annotations = useMemo<BoardAnnotations>(() => {
    if (!currentMove) return {};
    return {
      arrows: [
        {
          from: currentMove.from,
          to: currentMove.to,
          color: "#1f7a4d",
          opacity: currentAnnotation ? 0.8 : 0.35,
        },
      ],
    };
  }, [currentAnnotation, currentMove]);

  const currentMovesSan = currentMoves.map((move) => move.san);
  const saveSanMoves =
    currentPly === 0 && activeLine
      ? splitSanLine(activeLine.moves)
      : currentMovesSan;
  const saveMoves = saveSanMoves.join(" ");
  const savingFullActiveLine =
    Boolean(activeLine) &&
    saveMoves === splitSanLine(activeLine!.moves).join(" ");
  const saveVariationId = savingFullActiveLine && activeLine ? activeLine.id : null;
  const saveLineName =
    savingFullActiveLine && activeLine
      ? activeLine.name
      : activeLine
        ? `${activeLine.name} (custom)`
        : `${openingName} line`;

  const instruction = (
    <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm font-semibold">
          {activeLine ? activeLine.name : openingName}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          {activeLine?.ecoCode ? (
            <Badge variant="outline" className="font-mono text-[0.62rem]">
              {activeLine.ecoCode}
            </Badge>
          ) : null}
          <Badge variant="outline" className="text-[0.62rem]">
            {currentPly} / {activeLine ? variationPlyCount(activeLine) : totalPlies} plies
          </Badge>
        </div>
      </div>
      {currentAnnotation ? (
        <p className="line-clamp-2 text-xs leading-relaxed text-foreground/90">
          <span className="font-mono font-semibold">{currentAnnotation.san}</span>{" "}
          — {currentAnnotation.text}
        </p>
      ) : (
        <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
          {activeLine?.description ??
            "Play moves on the board to explore this opening. Select a variation from the Variations panel to load a verified line."}
        </p>
      )}
    </div>
  );

  const movesPanel = (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {activeLine ? (
          <Badge variant="outline" className="text-[0.62rem]">
            {variationPlyCount(activeLine)} plies
          </Badge>
        ) : null}
        {!onActiveLine && activeLine ? (
          <Badge variant="secondary" className="text-[0.62rem]">
            Custom continuation
          </Badge>
        ) : null}
      </div>
      <MoveHistory
        entries={historyEntries}
        currentPly={currentPly}
        onSelectPly={goToPathPly}
        emptyMessage="Start from the initial position or pick a variation to step through its moves."
        scrollClassName="max-h-[42vh]"
      />
      {currentAnnotation || !onActiveLine ? (
        <div className="rounded-lg border border-border bg-muted/30 p-2.5 text-xs leading-relaxed">
          {currentAnnotation ? (
            <>
              <p className="mb-1 font-semibold uppercase tracking-wide text-muted-foreground">
                Move {Math.ceil(currentPly / 2)}
                {currentPly % 2 === 1 ? "." : "..."} {currentAnnotation.san}
              </p>
              <p>{currentAnnotation.text}</p>
            </>
          ) : (
            <p className="text-muted-foreground">
              You have left the selected variation and are exploring a custom
              continuation. Every move is validated by the board.
            </p>
          )}
        </div>
      ) : null}
      {alternatives.previous.length > 0 || alternatives.next.length > 1 ? (
        <div className="space-y-2 border-t border-border pt-2.5">
          {alternatives.previous.length > 0 ? (
            <div className="space-y-1">
              <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-muted-foreground">
                Other branches here
              </p>
              <div className="flex flex-wrap gap-1.5">
                {alternatives.previous.map((branch) => (
                  <Button
                    key={branch.nodeId}
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() =>
                      setTree((previous) => goToNode(previous, branch.nodeId))
                    }
                  >
                    {branch.san}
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
                      onClick={() =>
                        setTree((previous) => goToNode(previous, branch.nodeId))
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
      {activeLine ? (
        <div className="space-y-1 border-t border-border pt-2.5 text-xs">
          <p className="font-semibold text-foreground">{activeLine.name}</p>
          {activeLine.description ? (
            <p className="leading-relaxed text-muted-foreground">
              {activeLine.description}
            </p>
          ) : null}
          {loadingAnnotationsId === activeLine.id ? (
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              Loading move notes…
            </p>
          ) : null}
          {annotationError ? (
            <p className="text-destructive" role="alert">
              {annotationError}
            </p>
          ) : null}
          {activeLine.sourceName ? (
            <p className="text-muted-foreground">
              Source:{" "}
              {activeLine.sourceUrl ? (
                <a
                  href={activeLine.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline hover:text-foreground"
                >
                  {activeLine.sourceName}
                </a>
              ) : (
                activeLine.sourceName
              )}
              {activeLine.sourceLicense ? ` · ${activeLine.sourceLicense}` : ""}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  const variationButton = (variation: OpeningVariationView) => {
    const active = variation.id === activeLineId;
    return (
      <button
        key={variation.id}
        type="button"
        onClick={() => selectVariation(variation)}
        className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          active
            ? "border-primary/40 bg-primary/10 text-foreground"
            : "border-transparent bg-muted/30 hover:border-border hover:bg-muted/60"
        }`}
      >
        <span className="flex items-start justify-between gap-2">
          <span className="line-clamp-2 text-xs font-medium leading-snug">
            {variation.name}
          </span>
          {variation.ecoCode ? (
            <span className="shrink-0 font-mono text-[0.62rem] text-muted-foreground">
              {variation.ecoCode}
            </span>
          ) : null}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.65rem] text-muted-foreground">
          <span>{variationPlyCount(variation)} plies</span>
          {variation.isMainLine ? (
            <Badge variant="secondary" className="h-4 px-1.5 py-0 text-[0.58rem]">
              Main line
            </Badge>
          ) : null}
          {variation.isCurated ? (
            <Badge variant="outline" className="h-4 px-1.5 py-0 text-[0.58rem]">
              Curated
            </Badge>
          ) : null}
        </span>
      </button>
    );
  };

  const variationsPanel = (
    <div className="space-y-3">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search variations and lines…"
          aria-label="Search variations"
          className="h-8 pl-8 text-xs"
        />
      </div>
      {curatedVariations.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-muted-foreground">
            Curated variations ({filteredVariations.curated.length})
          </p>
          <div className="space-y-1">
            {filteredVariations.curated.map(variationButton)}
          </div>
        </div>
      ) : null}
      {referenceVariations.length > 0 ? (
        <div className="space-y-1.5 border-t border-border pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-muted-foreground">
              Lichess reference lines
            </p>
            <Link
              href={`/learn/openings/explorer?q=${encodeURIComponent(search)}`}
              className="text-[0.68rem] font-medium text-primary hover:underline"
            >
              Search all
            </Link>
          </div>
          <div className="scrollbar-thin max-h-[40vh] space-y-1 overflow-y-auto pr-1">
            {filteredVariations.reference
              .slice(0, referenceLimit)
              .map(variationButton)}
          </div>
          {filteredVariations.reference.length > referenceLimit ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="w-full"
              onClick={() => setReferenceLimit((value) => value + 120)}
            >
              Show more reference lines
            </Button>
          ) : null}
        </div>
      ) : null}
      {activeLine?.isMainLine ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <CheckCircle2 className="size-3.5 text-primary" aria-hidden="true" />
          Main line is selected by default
        </p>
      ) : null}
    </div>
  );

  const savePanel = (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-muted-foreground">
        Save the selected line or your current board continuation to a personal
        repertoire for spaced-repetition practice.
      </p>
      <SaveLineToRepertoire
        openingId={openingId}
        openingName={openingName}
        openingSide={openingSide}
        variationId={saveVariationId}
        lineName={saveLineName}
        moves={saveMoves}
        startFen={startFen}
        repertoires={repertoireOptions}
        onRepertoireCreated={(repertoire) =>
          setRepertoireOptions((previous) => [...previous, repertoire])
        }
      />
    </div>
  );

  const panels = [
    {
      id: "moves",
      label: "Moves & annotation",
      description: "Current line, move list, and branch options",
      content: movesPanel,
    },
    {
      id: "variations",
      label: "Variations",
      description: "Curated and Lichess reference lines",
      content: variationsPanel,
    },
    {
      id: "save",
      label: "Save to repertoire",
      description: "Store this line for practice",
      content: savePanel,
    },
  ];

  return (
    <UniversalChessWorkspace
      fen={currentFen}
      orientation={orientationState.orientation}
      onFlip={orientationState.flip}
      isManualOrientation={orientationState.isManual}
      onReturnToAutoOrientation={orientationState.resetToAuto}
      onMove={handleMove}
      interactive
      lastMove={
        currentMove
          ? { from: currentMove.from, to: currentMove.to }
          : null
      }
      annotations={annotations}
      evaluation={evaluation}
      instruction={instruction}
      topBar={
        <div className="flex min-w-0 items-center gap-2">
          {leading}
          <p className="truncate text-sm font-semibold">{openingName}</p>
        </div>
      }
      topBarActions={headerActions}
      controls={{
        currentPly,
        totalPlies: Math.max(totalPlies, currentPly),
        onFirst: playback.first,
        onPrevious: playback.previous,
        onNext: playback.next,
        onLast: playback.last,
        canGoPrevious: currentPly > 0,
        canGoNext: Boolean(getPreferredChild(tree, tree.currentId)),
        playing: playback.playing,
        onPlayToggle: playback.toggle,
        playbackSpeed: playback.speed,
        onPlaybackSpeedChange: playback.setSpeed,
        onReset: () => {
          playback.pause();
          setTree((previous) => goToRoot(previous));
        },
        resetLabel: "Back to start",
        onUndo: () => {
          playback.pause();
          setTree((previous) => goPrevious(previous));
        },
        onRedo: () => {
          playback.pause();
          setTree((previous) => goNext(previous));
        },
        canUndo: Boolean(currentNode.parentId),
        canRedo: Boolean(getPreferredChild(tree, tree.currentId)),
      }}
      sidePanel={movesPanel}
      sidePanelTitle={
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">Opening explorer</span>
          <Badge variant="outline" className="rounded-full text-[0.62rem]">
            {openingSide === "WHITE" ? "White" : "Black"}
          </Badge>
        </div>
      }
      panels={panels}
      menuTitle={openingName}
    />
  );
}
