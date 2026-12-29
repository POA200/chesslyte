"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BoardControls } from "@/components/chess/board-controls";
import { ChessBoardView } from "@/components/chess/chess-board-view";
import { MoveHistory, type MoveHistoryEntry } from "@/components/chess/move-history";
import { STARTING_FEN } from "@/modules/chess/game";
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
  const [orientation, setOrientation] = useState<"white" | "black">("white");
  const [annotationsByLine, setAnnotationsByLine] = useState<
    Record<string, MoveAnnotation[]>
  >({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [annotationError, setAnnotationError] = useState<string | null>(null);

  const ecos = useMemo(
    () =>
      [...new Set(lines.map((line) => line.ecoCode).filter((value): value is string => Boolean(value)))].sort(),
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
      return [
        line.name,
        line.ecoCode ?? "",
        line.moves,
        line.family,
        line.openingName,
      ]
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
    () => (selectedLine ? buildPracticeFrames(selectedLine.moves, STARTING_FEN, "WHITE") : []),
    [selectedLine],
  );
  const annotations = useMemo(
    () => (selectedLine ? annotationsByLine[selectedLine.id] ?? [] : []),
    [annotationsByLine, selectedLine],
  );

  const handleSelect = (line: ReferenceVariationExplorerItem) => {
    setSelectedId(line.id);
    const built = buildPracticeFrames(line.moves, STARTING_FEN, "WHITE");
    setPly(built.length);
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
  };

  const currentFen =
    ply === 0 ? STARTING_FEN : frames[ply - 1]?.fenAfter ?? STARTING_FEN;
  const currentFrame = ply > 0 ? frames[ply - 1] ?? null : null;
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
        title:
          annotations.find((note) => note.ply === frame.ply)?.text ?? frame.san,
      })),
    [annotations, frames],
  );

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="min-w-0 space-y-4">
        <div className="mx-auto w-full max-w-[44rem]">
          <ChessBoardView
            fen={currentFen}
            orientation={orientation}
            interactive={false}
            lastMove={
              currentFrame
                ? { from: currentFrame.input.from, to: currentFrame.input.to }
                : null
            }
            boardTheme="forest"
            showAnimations
          />
        </div>
        <div className="mx-auto flex w-full max-w-[44rem] items-center gap-2">
          <BoardControls
            orientation={orientation}
            onFlip={() =>
              setOrientation((value) => (value === "white" ? "black" : "white"))
            }
            onReset={() => setPly(0)}
            onFirst={() => setPly(0)}
            onPrevious={() => setPly((value) => Math.max(0, value - 1))}
            onNext={() => setPly((value) => Math.min(frames.length, value + 1))}
            onLast={() => setPly(frames.length)}
            canGoPrevious={ply > 0}
            canGoNext={selectedLine !== null && ply < frames.length}
            className="flex-1"
          />
        </div>
        <Card size="sm" className="mx-auto w-full max-w-[44rem] shadow-none">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{selectedLine ? selectedLine.name : "Select a reference line"}</span>
              {selectedLine ? (
                <span className="font-mono text-xs text-muted-foreground">
                  {selectedLine.ecoCode} · {frames.length} plies
                </span>
              ) : null}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {selectedLine ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{SIDE_LABELS[selectedLine.side]}</Badge>
                  <Link
                    href={`/learn/openings/${selectedLine.openingSlug}`}
                    className="inline-flex items-center gap-1 text-xs text-primary underline-offset-4 hover:underline"
                  >
                    {selectedLine.openingName}
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </Link>
                  {loadingId === selectedLine.id ? (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                      Loading move notes…
                    </span>
                  ) : null}
                </div>
                {annotationError ? (
                  <p className="text-xs text-destructive" role="alert">
                    {annotationError}
                  </p>
                ) : null}
                {currentAnnotation ? (
                  <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm leading-relaxed">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Ply {currentAnnotation.ply} · {currentAnnotation.san}
                    </p>
                    <p>{currentAnnotation.text}</p>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Step through the moves to see the position label for each
                    move, or use the controls above to navigate the line.
                  </p>
                )}
                <MoveHistory
                  entries={historyEntries}
                  currentPly={ply}
                  onSelectPly={setPly}
                  scrollClassName="max-h-56"
                />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Search or filter the Lichess reference database on the right,
                then choose a line to inspect it on the board move by move.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <aside className="min-w-0 space-y-3">
        <Card size="sm" className="shadow-none">
          <CardHeader className="space-y-2">
            <CardTitle className="text-sm">Lichess reference database</CardTitle>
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
            <div className="grid grid-cols-3 gap-2">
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
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="scrollbar-thin max-h-[34rem] space-y-1 overflow-y-auto pr-1">
              {filtered.slice(0, limit).map((line) => (
                <button
                  key={line.id}
                  type="button"
                  onClick={() => handleSelect(line)}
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
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
