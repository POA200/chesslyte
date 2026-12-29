"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { BoardControls } from "@/components/chess/board-controls";
import { ChessBoardView } from "@/components/chess/chess-board-view";
import { MoveHistory, type MoveHistoryEntry } from "@/components/chess/move-history";
import {
  createAnalysisTree,
  getPreferredChild,
  getVariationAlternatives,
  goNext,
  goPrevious,
  goToEnd,
  goToNode,
  goToRoot,
  pathToNode,
  playMoveInTree,
  type AnalysisTree,
} from "@/modules/analysis/tree";
import { STARTING_FEN, type MoveInput } from "@/modules/chess/game";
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
  const [orientation, setOrientation] = useState<"white" | "black">("white");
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
    return (
      annotationsByVariation[activeLine.id] ?? activeLine.annotations ?? []
    );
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
      return [
        variation.name,
        variation.ecoCode ?? "",
        variation.moves,
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    };
    return {
      curated: curatedVariations.filter(match),
      reference: referenceVariations.filter(match),
    };
  }, [curatedVariations, referenceVariations, search]);

  const handleSelectVariation = (variation: OpeningVariationView) => {
    try {
      const selected = selectLineInTree(
        tree,
        splitSanLine(variation.moves),
        startFen,
      );
      setTree(selected.tree);
      setActiveLineId(variation.id);
      setAnnotationError(null);
      const alreadyLoaded =
        Boolean(annotationsByVariation[variation.id]) &&
        annotationsByVariation[variation.id].length > 0;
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
  };

  const handleMove = (input: MoveInput): boolean => {
    const result = playMoveInTree(tree, input);
    if (!result.ok) {
      toast.error(result.error);
      return false;
    }
    setTree(result.tree);
    return true;
  };

  const currentMovesSan = currentMoves.map((move) => move.san);
  const saveSanMoves =
    currentPly === 0 && activeLine
      ? splitSanLine(activeLine.moves)
      : currentMovesSan;
  const saveMoves = saveSanMoves.join(" ");
  const savingFullActiveLine =
    Boolean(activeLine) &&
    activeLine !== null &&
    saveMoves === splitSanLine(activeLine.moves).join(" ");
  const saveVariationId = savingFullActiveLine && activeLine ? activeLine.id : null;
  const saveLineName = savingFullActiveLine && activeLine
    ? activeLine.name
    : activeLine
      ? `${activeLine.name} (custom)`
      : `${openingName} line`;

  const renderVariationButton = (variation: OpeningVariationView) => {
    const active = variation.id === activeLineId;
    return (
      <button
        key={variation.id}
        type="button"
        onClick={() => handleSelectVariation(variation)}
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

  const currentMove = currentNode.move;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_23rem]">
      <div className="min-w-0 space-y-4">
        <div className="mx-auto w-full max-w-[44rem]">
          <ChessBoardView
            fen={currentNode.fen}
            orientation={orientation}
            onMove={handleMove}
            interactive
            lastMove={
              currentMove
                ? { from: currentMove.from, to: currentMove.to }
                : null
            }
            showCoordinates
            showAnimations
            boardTheme="forest"
          />
        </div>
        <div className="mx-auto flex w-full max-w-[44rem] flex-wrap items-center gap-2">
          <BoardControls
            orientation={orientation}
            onFlip={() =>
              setOrientation((value) => (value === "white" ? "black" : "white"))
            }
            onReset={() => setTree((previous) => goToRoot(previous))}
            onFirst={() => setTree((previous) => goToRoot(previous))}
            onLast={() => setTree((previous) => goToEnd(previous))}
            canGoPrevious={Boolean(currentNode.parentId)}
            canGoNext={Boolean(getPreferredChild(tree, tree.currentId))}
            onUndo={() => setTree((previous) => goPrevious(previous))}
            onRedo={() => setTree((previous) => goNext(previous))}
            canUndo={Boolean(currentNode.parentId)}
            canRedo={Boolean(getPreferredChild(tree, tree.currentId))}
            className="flex-1"
          />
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

        <Card size="sm" className="mx-auto w-full max-w-[44rem] shadow-none">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                Moves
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
              </CardTitle>
              <span className="text-xs text-muted-foreground">
                {currentPly} {currentPly === 1 ? "ply" : "plies"} deep
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <MoveHistory
              entries={historyEntries}
              currentPly={currentPly}
              onSelectPly={(ply) => {
                setTree((previous) => {
                  const startPath = pathToNode(previous, previous.currentId);
                  const node = startPath[ply];
                  return node ? goToNode(previous, node.id) : previous;
                });
              }}
              emptyMessage="Start from the initial position. Pick a variation on the right or play a move on the board to explore a branch."
              scrollClassName="max-h-56"
            />
            {currentAnnotation || !onActiveLine ? (
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm leading-relaxed">
                {currentAnnotation ? (
                  <>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Move {Math.ceil(currentPly / 2)}
                      {currentPly % 2 === 1 ? "." : "..."} {currentAnnotation.san}
                    </p>
                    <p className="text-foreground">{currentAnnotation.text}</p>
                  </>
                ) : (
                  <p className="text-muted-foreground">
                    You have left the selected variation and are exploring a
                    custom continuation. The board validates every move; select a
                    variation again to return to the curated line.
                  </p>
                )}
              </div>
            ) : null}
            {alternatives.previous.length > 0 || alternatives.next.length > 1 ? (
              <div className="space-y-2.5 border-t border-border pt-3">
                {alternatives.previous.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-muted-foreground">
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
                  <div className="space-y-1.5">
                    <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-muted-foreground">
                      Continue with
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {alternatives.next.map((branch) => (
                        <Button
                          key={branch.nodeId}
                          type="button"
                          variant={
                            currentNode.lastSelectedChildId === branch.nodeId ||
                            (!currentNode.lastSelectedChildId &&
                              currentNode.children[0] === branch.nodeId)
                              ? "default"
                              : "outline"
                          }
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
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <aside className="min-w-0 space-y-4">
        <Card size="sm" className="shadow-none">
          <CardHeader className="space-y-2">
            <CardTitle className="text-sm">Variation explorer</CardTitle>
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
          </CardHeader>
          <CardContent className="space-y-4">
            {curatedVariations.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-muted-foreground">
                  Curated variations ({filteredVariations.curated.length})
                </p>
                <div className="space-y-1">
                  {filteredVariations.curated.map(renderVariationButton)}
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
                <p className="text-[0.68rem] text-muted-foreground">
                  {filteredVariations.reference.length} matching line
                  {filteredVariations.reference.length === 1 ? "" : "s"}
                </p>
                <div className="scrollbar-thin max-h-[26rem] space-y-1 overflow-y-auto pr-1">
                  {filteredVariations.reference
                    .slice(0, referenceLimit)
                    .map(renderVariationButton)}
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

            {activeLine ? (
              <div className="space-y-1.5 border-t border-border pt-3">
                <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-muted-foreground">
                  Selected line
                </p>
                <p className="text-sm font-medium">{activeLine.name}</p>
                {activeLine.description ? (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {activeLine.description}
                  </p>
                ) : null}
                {loadingAnnotationsId === activeLine.id ? (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                    Loading move notes…
                  </p>
                ) : null}
                {annotationError ? (
                  <p className="text-xs text-destructive" role="alert">
                    {annotationError}
                  </p>
                ) : null}
                {activeLine.sourceName ? (
                  <p className="text-[0.68rem] text-muted-foreground">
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
          </CardContent>
        </Card>

        {activeLine?.isMainLine ? (
          <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
            <CheckCircle2 className="size-3.5 text-primary" aria-hidden="true" />
            Main line is selected by default
          </p>
        ) : null}
      </aside>
    </div>
  );
}
