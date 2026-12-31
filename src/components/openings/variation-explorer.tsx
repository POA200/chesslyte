"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Loader2, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UniversalChessWorkspace } from "@/components/chess/universal-chess-workspace";
import { MoveHistory, type MoveHistoryEntry } from "@/components/chess/move-history";
import { useBoardOrientation } from "@/hooks/use-board-orientation";
import { useMovePlayback } from "@/hooks/use-move-playback";
import { useWorkspaceEvaluation } from "@/hooks/use-workspace-evaluation";
import { useAiContextPublisher } from "@/modules/ai-assistant/ui-context";
import type { BoardAnnotations } from "@/modules/chess/annotations";
import { STARTING_FEN } from "@/modules/chess/game";
import { boardSideFromColor } from "@/modules/chess/orientation";
import { splitSanLine } from "@/modules/openings/content-parse";
import { buildPracticeFrames } from "@/modules/openings/session";
import type { MoveAnnotation } from "@/modules/openings/types";
import { SIDE_LABELS } from "@/modules/openings/types";
import type { ReferenceVariationExplorerItem } from "@/modules/openings/view-types";

const ALL = "all";
const RENDER_LIMIT = 120;

export function VariationExplorer({
  lines,
  initialQuery = "",
}: {
  lines: ReferenceVariationExplorerItem[];
  initialQuery?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [eco, setEco] = useState(ALL);
  const [family, setFamily] = useState(ALL);
  const [side, setSide] = useState(ALL);
  const [limit, setLimit] = useState(RENDER_LIMIT);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ply, setPly] = useState(0);
  const [annotationsByLine, setAnnotationsByLine] = useState<
    Record<string, MoveAnnotation[]>
  >({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [annotationError, setAnnotationError] = useState<string | null>(null);

  const ecos = useMemo(
    () =>
      [
        ...new Set(
          lines
            .map((line) => line.ecoCode)
            .filter((value): value is string => Boolean(value)),
        ),
      ].sort(),
    [lines],
  );
  const families = useMemo(
    () => [...new Set(lines.map((line) => line.family))].sort((a, b) => a.localeCompare(b)),
    [lines],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return lines.filter((line) => {
      if (eco !== ALL && line.ecoCode !== eco) return false;
      if (family !== ALL && line.family !== family) return false;
      if (side !== ALL && line.side !== side) return false;
      if (!needle) return true;
      return [line.name, line.ecoCode ?? "", line.moves, line.family, line.openingName]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [eco, family, lines, query, side]);

  const selectedLine = useMemo(
    () => lines.find((line) => line.id === selectedId) ?? null,
    [lines, selectedId],
  );
  const frames = useMemo(
    () =>
      selectedLine
        ? buildPracticeFrames(selectedLine.moves, STARTING_FEN, "WHITE")
        : [],
    [selectedLine],
  );
  const annotations = useMemo(
    () => (selectedLine ? (annotationsByLine[selectedLine.id] ?? []) : []),
    [annotationsByLine, selectedLine],
  );

  const orientationState = useBoardOrientation(
    selectedLine ? boardSideFromColor(selectedLine.side) : "white",
  );

  const selectLine = useCallback(
    (line: ReferenceVariationExplorerItem) => {
      setSelectedId(line.id);
      setPly(0);
      setAnnotationError(null);
      if (annotationsByLine[line.id]) return;
      setLoadingId(line.id);
      void fetch(`/api/openings/variations/${line.id}`)
        .then(async (response) => {
          if (!response.ok) throw new Error("Could not load move notes.");
          return (await response.json()) as { annotations?: MoveAnnotation[] };
        })
        .then((data) => {
          setAnnotationsByLine((previous) => ({
            ...previous,
            [line.id]: data.annotations ?? [],
          }));
        })
        .catch(() => setAnnotationError("Could not load move notes for this line."))
        .finally(() =>
          setLoadingId((current) => (current === line.id ? null : current)),
        );
    },
    [annotationsByLine],
  );

  const totalPlies = frames.length;
  const playback = useMovePlayback({
    currentPly: ply,
    totalPlies,
    onGoToPly: useCallback((next: number) => setPly(next), []),
    disabled: !selectedLine,
    resetKey: selectedId ?? "none",
  });

  const currentFen =
    ply === 0 ? STARTING_FEN : (frames[ply - 1]?.fenAfter ?? STARTING_FEN);
  const currentFrame = ply > 0 ? (frames[ply - 1] ?? null) : null;
  const aiContext = useMemo(
    () => ({
      ...(selectedLine ? { openingName: selectedLine.openingName } : {}),
      fen: currentFen,
      moves: frames.slice(0, ply).map((frame) => frame.san),
      ...(currentFrame?.san ? { selectedMove: currentFrame.san } : {}),
    }),
    [currentFen, currentFrame, frames, ply, selectedLine],
  );
  useAiContextPublisher("variation-explorer", aiContext);
  const currentAnnotation = useMemo(() => {
    if (ply < 1) return null;
    return annotations.find((note) => note.ply === ply) ?? null;
  }, [annotations, ply]);
  const historyEntries = useMemo<MoveHistoryEntry[]>(
    () =>
      frames.map((frame) => ({
        ply: frame.ply,
        moveNumber: frame.moveNumber,
        color: frame.color,
        san: frame.san,
        title: annotations.find((note) => note.ply === frame.ply)?.text ?? frame.san,
      })),
    [annotations, frames],
  );

  const evaluation = useWorkspaceEvaluation({ fen: currentFen });
  const annotationsForBoard = useMemo<BoardAnnotations>(() => {
    if (!currentFrame) return {};
    return {
      arrows: [
        {
          from: currentFrame.input.from,
          to: currentFrame.input.to,
          color: "#1f7a4d",
        },
      ],
    };
  }, [currentFrame]);

  const movesPanel = (
    <div className="space-y-3">
      {selectedLine ? (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">{SIDE_LABELS[selectedLine.side]}</Badge>
            <Badge variant="outline" className="font-mono">
              {selectedLine.ecoCode}
            </Badge>
            <Badge variant="outline">{totalPlies} plies</Badge>
          </div>
          <Link
            href={`/learn/openings/${selectedLine.openingSlug}`}
            className="inline-flex items-center gap-1 text-xs text-primary underline-offset-4 hover:underline"
          >
            {selectedLine.openingName}
            <ExternalLink className="size-3" aria-hidden="true" />
          </Link>
          {loadingId === selectedLine.id ? (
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
          <MoveHistory
            entries={historyEntries}
            currentPly={ply}
            onSelectPly={(next) => {
              playback.pause();
              setPly(next);
            }}
            emptyMessage="Step through the line to inspect its moves."
            scrollClassName="max-h-[42vh]"
          />
          {currentAnnotation ? (
            <div className="rounded-lg border border-border bg-muted/30 p-2.5 text-xs leading-relaxed">
              <p className="mb-1 text-[0.65rem] font-semibold uppercase tracking-wide text-muted-foreground">
                Ply {currentAnnotation.ply} · {currentAnnotation.san}
              </p>
              <p>{currentAnnotation.text}</p>
            </div>
          ) : null}
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          Open the Reference lines panel, search, and select a line to inspect
          it move by move.
        </p>
      )}
    </div>
  );

  const linesPanel = (
    <div className="space-y-3">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setLimit(RENDER_LIMIT);
          }}
          placeholder="Search name, moves, ECO…"
          aria-label="Search reference lines"
          className="h-8 pl-8 text-xs"
        />
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <Select
          value={eco}
          onValueChange={(value) => {
            setEco(value);
            setLimit(RENDER_LIMIT);
          }}
        >
          <SelectTrigger className="h-8 text-xs" aria-label="Filter by ECO">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All ECO</SelectItem>
            {ecos.map((code) => (
              <SelectItem key={code} value={code}>
                {code}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={side}
          onValueChange={(value) => {
            setSide(value);
            setLimit(RENDER_LIMIT);
          }}
        >
          <SelectTrigger className="h-8 text-xs" aria-label="Filter by side">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Both</SelectItem>
            <SelectItem value="WHITE">White</SelectItem>
            <SelectItem value="BLACK">Black</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={family}
          onValueChange={(value) => {
            setFamily(value);
            setLimit(RENDER_LIMIT);
          }}
        >
          <SelectTrigger className="h-8 text-xs" aria-label="Filter by family">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All families</SelectItem>
            {families.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-[0.68rem] text-muted-foreground">
        {filtered.length} matching lines · every line validated with chess.js
      </p>
      <div className="scrollbar-thin max-h-[50vh] space-y-1 overflow-y-auto pr-1">
        {filtered.slice(0, limit).map((line) => (
          <button
            key={line.id}
            type="button"
            onClick={() => selectLine(line)}
            className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              line.id === selectedId
                ? "border-primary/40 bg-primary/10"
                : "border-transparent bg-muted/30 hover:border-border hover:bg-muted/60"
            }`}
          >
            <span className="flex items-start justify-between gap-2">
              <span className="line-clamp-2 text-xs font-medium leading-snug">
                {line.name}
              </span>
              {line.ecoCode ? (
                <span className="shrink-0 font-mono text-[0.62rem] text-muted-foreground">
                  {line.ecoCode}
                </span>
              ) : null}
            </span>
            <span className="mt-1 block truncate font-mono text-[0.65rem] text-muted-foreground">
              {splitSanLine(line.moves).slice(0, 8).join(" ")}
              {splitSanLine(line.moves).length > 8 ? " …" : ""}
            </span>
          </button>
        ))}
      </div>
      {filtered.length > limit ? (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="w-full"
          onClick={() => setLimit((value) => value + RENDER_LIMIT)}
        >
          Show more lines ({filtered.length - limit} remaining)
        </Button>
      ) : null}
      {filtered.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
          No lines match those filters. Try clearing the search or filters.
        </p>
      ) : null}
    </div>
  );

  const instruction = (
    <div className="flex h-full flex-col justify-center gap-1 overflow-hidden rounded-xl border border-border bg-card px-3 py-2 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-sm font-semibold">
          {selectedLine ? selectedLine.name : "Reference variation explorer"}
        </p>
        {selectedLine ? (
          <Badge variant="outline" className="shrink-0 text-[0.62rem]">
            {ply} / {totalPlies} plies
          </Badge>
        ) : null}
      </div>
      <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
        {currentAnnotation
          ? currentAnnotation.text
          : selectedLine
            ? `Step through ${selectedLine.openingName} with the controls below.`
            : "Open the Reference lines panel to search and select a verified line."}
      </p>
    </div>
  );

  return (
    <UniversalChessWorkspace
      fen={currentFen}
      orientation={orientationState.orientation}
      onFlip={orientationState.flip}
      isManualOrientation={orientationState.isManual}
      onReturnToAutoOrientation={orientationState.resetToAuto}
      interactive={false}
      lastMove={
        currentFrame
          ? { from: currentFrame.input.from, to: currentFrame.input.to }
          : null
      }
      annotations={annotationsForBoard}
      evaluation={evaluation}
      instruction={instruction}
      topBar={
        <div className="flex min-w-0 items-center gap-2">
          <Button
            asChild
            variant="ghost"
            size="icon-sm"
            className="shrink-0 rounded-xl"
            title="Back to opening library"
          >
            <Link href="/learn/openings" aria-label="Back to opening library">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
          </Button>
          <p className="truncate text-sm font-semibold">Variation explorer</p>
        </div>
      }
      controls={{
        currentPly: ply,
        totalPlies,
        onFirst: playback.first,
        onPrevious: playback.previous,
        onNext: playback.next,
        onLast: playback.last,
        canGoPrevious: ply > 0,
        canGoNext: Boolean(selectedLine) && ply < totalPlies,
        playing: playback.playing,
        onPlayToggle: playback.toggle,
        playbackSpeed: playback.speed,
        onPlaybackSpeedChange: playback.setSpeed,
        onReset: () => {
          playback.pause();
          setPly(0);
        },
        resetLabel: "Back to start",
      }}
      sidePanel={movesPanel}
      sidePanelTitle="Line moves"
      panels={[
        {
          id: "lines",
          label: "Reference lines",
          description: "Search and filter the Lichess opening database",
          content: linesPanel,
        },
        {
          id: "moves",
          label: "Moves & annotation",
          description: "Move list and position notes",
          content: movesPanel,
        },
      ]}
      menuTitle="Variation explorer"
    />
  );
}
