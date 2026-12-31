"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  ChevronRight,
  Dumbbell,
  Loader2,
  RotateCcw,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LearningSessionEngine } from "@/components/learning/learning-session-engine";
import { recordPracticeResultAction } from "@/server/actions/openings";
import { buildOpeningVariationSession } from "@/modules/learning/builders";
import { masteryLabel, PRACTICE_METHOD_DESCRIPTION } from "@/modules/openings/practice";
import { SIDE_LABELS } from "@/modules/openings/types";
import type {
  CuratedPracticeOpening,
  PracticeLineOption,
  RepertoireView,
  SerializedPracticeProgress,
} from "@/modules/openings/view-types";

interface OpeningPracticeProps {
  repertoires: RepertoireView[];
  curatedOpenings: CuratedPracticeOpening[];
  initialRepertoireId?: string | null;
  initialOpeningSlug?: string | null;
  initialSide?: "WHITE" | "BLACK" | null;
  initialLineId?: string | null;
}

function isDue(progress: SerializedPracticeProgress | null): boolean {
  if (!progress?.nextReviewAt) return true;
  return new Date(progress.nextReviewAt).getTime() <= Date.now();
}

function repertoireItems(repertoire: RepertoireView): PracticeLineOption[] {
  return repertoire.items.map((item) => ({
    key: `repertoire:${item.id}`,
    targetKey: `repertoire:${item.id}`,
    name: item.name,
    moves: item.moves,
    startFen: item.startFen,
    sourceLabel: repertoire.name,
    openingId: item.openingId,
    openingSlug: item.openingSlug,
    variationId: item.variationId,
    repertoireItemId: item.id,
    progress: item.progress,
  }));
}

function pickInitialKey(
  items: PracticeLineOption[],
  preferredId?: string | null,
): string | null {
  if (preferredId) {
    const preferred = items.find(
      (item) =>
        item.repertoireItemId === preferredId ||
        item.variationId === preferredId ||
        item.key.endsWith(preferredId),
    );
    if (preferred) return preferred.key;
  }
  return (items.find((item) => isDue(item.progress)) ?? items[0])?.key ?? null;
}

export function OpeningPractice({
  repertoires,
  curatedOpenings,
  initialRepertoireId,
  initialOpeningSlug,
  initialSide,
  initialLineId,
}: OpeningPracticeProps) {
  const [progressMap, setProgressMap] = useState<
    Record<string, SerializedPracticeProgress | null>
  >(() => {
    const map: Record<string, SerializedPracticeProgress | null> = {};
    for (const repertoire of repertoires) {
      for (const item of repertoire.items) {
        map[`repertoire:${item.id}`] = item.progress;
      }
    }
    for (const opening of curatedOpenings) {
      for (const variation of opening.variations) {
        map[variation.targetKey] = variation.progress;
      }
    }
    return map;
  });

  const validInitialRepertoire =
    initialRepertoireId && repertoires.some((r) => r.id === initialRepertoireId)
      ? initialRepertoireId
      : (repertoires[0]?.id ?? null);
  const validInitialOpening =
    initialOpeningSlug &&
    curatedOpenings.some((o) => o.slug === initialOpeningSlug)
      ? initialOpeningSlug
      : (curatedOpenings[0]?.slug ?? null);

  const [source, setSource] = useState<"repertoire" | "library">(
    initialRepertoireId
      ? "repertoire"
      : initialOpeningSlug
        ? "library"
        : repertoires.length > 0
          ? "repertoire"
          : "library",
  );
  const [selectedRepertoireId, setSelectedRepertoireId] = useState<string | null>(
    validInitialRepertoire,
  );
  const [selectedOpeningSlug, setSelectedOpeningSlug] = useState<string | null>(
    validInitialOpening,
  );
  const [selectedSide, setSelectedSide] = useState<"WHITE" | "BLACK">(
    initialSide ??
      curatedOpenings.find((o) => o.slug === validInitialOpening)?.side ??
      "WHITE",
  );
  const [dueOnly, setDueOnly] = useState(false);

  const activeRepertoire = useMemo(
    () => repertoires.find((r) => r.id === selectedRepertoireId) ?? null,
    [repertoires, selectedRepertoireId],
  );
  const activeOpening = useMemo(
    () => curatedOpenings.find((o) => o.slug === selectedOpeningSlug) ?? null,
    [curatedOpenings, selectedOpeningSlug],
  );
  const trainedSide: "WHITE" | "BLACK" =
    source === "repertoire" ? (activeRepertoire?.side ?? "WHITE") : selectedSide;

  const baseItems = useMemo<PracticeLineOption[]>(() => {
    if (source === "repertoire") {
      return activeRepertoire ? repertoireItems(activeRepertoire) : [];
    }
    return activeOpening?.variations ?? [];
  }, [activeOpening, activeRepertoire, source]);

  const items = useMemo<PracticeLineOption[]>(
    () =>
      baseItems.map((item) => ({
        ...item,
        progress:
          progressMap[item.targetKey] !== undefined
            ? progressMap[item.targetKey]
            : item.progress,
      })),
    [baseItems, progressMap],
  );

  const [selectedItemKey, setSelectedItemKey] = useState<string | null>(() => {
    if (source === "repertoire") {
      const repertoire = repertoires.find((r) => r.id === validInitialRepertoire);
      return repertoire
        ? pickInitialKey(repertoireItems(repertoire), initialLineId)
        : null;
    }
    const opening = curatedOpenings.find((o) => o.slug === validInitialOpening);
    return opening ? pickInitialKey(opening.variations, initialLineId ?? null) : null;
  });

  const selectedItem = useMemo(
    () => items.find((item) => item.key === selectedItemKey) ?? null,
    [items, selectedItemKey],
  );

  const visibleItems = useMemo(
    () => (dueOnly ? items.filter((item) => isDue(item.progress)) : items),
    [dueOnly, items],
  );
  const dueCount = useMemo(
    () => items.filter((item) => isDue(item.progress)).length,
    [items],
  );

  const selectItem = useCallback((key: string) => {
    setSelectedItemKey(key);
  }, []);

  const handleNextLine = useCallback(() => {
    const currentIndex = items.findIndex((item) => item.key === selectedItemKey);
    const after = currentIndex >= 0 ? items[currentIndex + 1] : undefined;
    const nextDue = items.find(
      (item) => item.key !== selectedItemKey && isDue(item.progress),
    );
    const next =
      nextDue ?? after ?? items.find((item) => item.key !== selectedItemKey);
    if (next) setSelectedItemKey(next.key);
  }, [items, selectedItemKey]);

  const handleNextDue = useCallback(() => {
    const nextDue = items.find((item) => isDue(item.progress));
    if (nextDue) setSelectedItemKey(nextDue.key);
  }, [items]);

  const handleSourceChange = (next: "repertoire" | "library") => {
    setSource(next);
    if (next === "library") {
      const opening = activeOpening ?? curatedOpenings[0] ?? null;
      setSelectedOpeningSlug(opening?.slug ?? null);
      setSelectedSide(opening?.side ?? "WHITE");
      setSelectedItemKey(
        opening ? pickInitialKey(opening.variations, null) : null,
      );
    } else {
      const repertoire = activeRepertoire ?? repertoires[0] ?? null;
      setSelectedRepertoireId(repertoire?.id ?? null);
      setSelectedItemKey(
        repertoire ? pickInitialKey(repertoireItems(repertoire), null) : null,
      );
    }
  };

  const handleRepertoireChange = (id: string) => {
    setSelectedRepertoireId(id);
    const repertoire = repertoires.find((r) => r.id === id);
    setSelectedItemKey(
      repertoire ? pickInitialKey(repertoireItems(repertoire), null) : null,
    );
  };

  const handleOpeningChange = (slug: string) => {
    setSelectedOpeningSlug(slug);
    const opening = curatedOpenings.find((o) => o.slug === slug);
    setSelectedSide(opening?.side ?? "WHITE");
    setSelectedItemKey(
      opening ? pickInitialKey(opening.variations, null) : null,
    );
  };

  const definition = useMemo(() => {
    if (!selectedItem) return null;
    const openingName = selectedItem.openingSlug
      ? curatedOpenings.find((opening) => opening.slug === selectedItem.openingSlug)?.name
      : undefined;
    return buildOpeningVariationSession({
      lessonKey: `opening-practice:${selectedItem.targetKey}:${trainedSide}`,
      openingSlug: selectedItem.openingSlug ?? undefined,
      title: selectedItem.name,
      subtitle: selectedItem.sourceLabel,
      description: `Train ${SIDE_LABELS[trainedSide]}'s moves in this line.`,
      userSide: trainedSide === "BLACK" ? "black" : "white",
      moves: selectedItem.moves,
      startFen: selectedItem.startFen,
      metadata: {
        source: selectedItem.sourceLabel,
        ...(openingName ? { opening: openingName } : {}),
      },
    });
  }, [curatedOpenings, selectedItem, trainedSide]);

  const handleComplete = useCallback(
    async (snapshot: {
      mode: string;
      completed: boolean;
      mistakes: number;
      hintsUsed: number;
    }) => {
      if (!selectedItem || !snapshot.completed || snapshot.mode !== "practice") {
        return;
      }
      const clean = snapshot.mistakes === 0 && snapshot.hintsUsed === 0;
      const result = await recordPracticeResultAction({
        targetKey: selectedItem.targetKey,
        correct: clean,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const savedProgress = result.data?.progress;
      if (!savedProgress) return;
      setProgressMap((previous) => ({
        ...previous,
        [selectedItem.targetKey]: savedProgress,
      }));
      toast.success(
        clean
          ? "Saved — mastery increased"
          : "Saved — scheduled for review",
      );
    },
    [selectedItem],
  );

  const setupPanel = (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        <Button
          type="button"
          size="xs"
          variant={source === "repertoire" ? "default" : "outline"}
          onClick={() => handleSourceChange("repertoire")}
        >
          My repertoires
        </Button>
        <Button
          type="button"
          size="xs"
          variant={source === "library" ? "default" : "outline"}
          onClick={() => handleSourceChange("library")}
        >
          Curated openings
        </Button>
      </div>

      {source === "repertoire" ? (
        <div className="space-y-2">
          <label
            htmlFor="practice-repertoire"
            className="text-xs font-medium text-muted-foreground"
          >
            Repertoire
          </label>
          <Select
            value={selectedRepertoireId ?? ""}
            onValueChange={handleRepertoireChange}
            disabled={repertoires.length === 0}
          >
            <SelectTrigger id="practice-repertoire" className="h-9 w-full text-xs">
              <SelectValue placeholder="No repertoire yet" />
            </SelectTrigger>
            <SelectContent>
              {repertoires.map((repertoire) => (
                <SelectItem key={repertoire.id} value={repertoire.id}>
                  {repertoire.name} · {SIDE_LABELS[repertoire.side]} ·{" "}
                  {repertoire.itemCount} lines
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center justify-between gap-2">
            <Badge variant="outline" className="text-[0.65rem]">
              Training {activeRepertoire ? SIDE_LABELS[activeRepertoire.side] : "—"}
            </Badge>
            <Button asChild variant="outline" size="xs">
              <Link href="/learn/openings/repertoire">Manage</Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <label
            htmlFor="practice-opening"
            className="text-xs font-medium text-muted-foreground"
          >
            Opening
          </label>
          <Select
            value={selectedOpeningSlug ?? ""}
            onValueChange={handleOpeningChange}
            disabled={curatedOpenings.length === 0}
          >
            <SelectTrigger id="practice-opening" className="h-9 w-full text-xs">
              <SelectValue placeholder="No openings" />
            </SelectTrigger>
            <SelectContent>
              {curatedOpenings.map((opening) => (
                <SelectItem key={opening.id} value={opening.slug}>
                  {opening.name} ({opening.variations.length} lines)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Train as</span>
            <Button
              type="button"
              size="xs"
              variant={selectedSide === "WHITE" ? "default" : "outline"}
              onClick={() => setSelectedSide("WHITE")}
            >
              White
            </Button>
            <Button
              type="button"
              size="xs"
              variant={selectedSide === "BLACK" ? "default" : "outline"}
              onClick={() => setSelectedSide("BLACK")}
            >
              Black
            </Button>
          </div>
        </div>
      )}

      {selectedItem?.progress ? (
        <div className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-2.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Mastery {selectedItem.progress.mastery}/5 ·{" "}
              {masteryLabel(selectedItem.progress.mastery)}
            </span>
            <span>{selectedItem.progress.attempts} attempts</span>
          </div>
          <Progress
            value={selectedItem.progress.mastery * 20}
            className="h-1.5"
            aria-label="Line mastery"
          />
          <p className="text-[0.65rem] text-muted-foreground">
            {selectedItem.progress.nextReviewAt
              ? `Next review ${new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(selectedItem.progress.nextReviewAt))}`
              : "New line — due for review now"}
          </p>
        </div>
      ) : null}

      <div className="space-y-1.5 border-t border-border pt-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {source === "repertoire" ? "Repertoire lines" : "Curated lines"} ({items.length})
          </p>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="xs"
              variant={dueOnly ? "default" : "outline"}
              onClick={() => setDueOnly((value) => !value)}
            >
              Due ({dueCount})
            </Button>
            <Button
              type="button"
              size="icon-xs"
              variant="outline"
              onClick={handleNextDue}
              disabled={dueCount === 0}
              title="Next due line"
              aria-label="Next due line"
            >
              <CalendarClock className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
        {visibleItems.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
            {dueOnly
              ? "All lines are caught up for now. Turn off Due only to practise anyway."
              : "No lines available."}
          </p>
        ) : (
          <div className="scrollbar-thin max-h-64 space-y-1 overflow-y-auto pr-1">
            {visibleItems.map((item) => {
              const active = item.key === selectedItemKey;
              const due = isDue(item.progress);
              const mastery = item.progress?.mastery ?? 0;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => selectItem(item.key)}
                  className={`w-full rounded-lg border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    active
                      ? "border-primary/50 bg-primary/10"
                      : "border-border bg-card hover:bg-muted/50"
                  }`}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium leading-snug">
                      {item.name}
                    </span>
                    <ChevronRight
                      className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="text-[0.6rem]">
                      {masteryLabel(mastery)} · {mastery}/5
                    </Badge>
                    {due ? (
                      <Badge
                        variant="outline"
                        className="border-highlight/40 bg-highlight-soft text-[0.6rem] text-highlight-foreground dark:text-highlight"
                      >
                        Due
                      </Badge>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {selectedItem?.openingSlug ? (
        <Button asChild variant="link" size="sm" className="h-auto p-0 text-xs">
          <Link href={`/learn/openings/${selectedItem.openingSlug}`}>
            <BookOpen className="size-3" aria-hidden="true" />
            Open {selectedItem.openingSlug.replace(/-/g, " ")} guide
          </Link>
        </Button>
      ) : null}
    </div>
  );

  const fallback = (() => {
    if (source === "repertoire" && repertoires.length === 0) {
      return {
        title: "No personal repertoire yet",
        description:
          "Build a repertoire from curated openings or paste your own lines, then train it with spaced repetition. You can also train curated openings immediately.",
        action: (
          <Button asChild size="sm">
            <Link href="/learn/openings/repertoire">Build my repertoire</Link>
          </Button>
        ),
      };
    }
    if (source === "repertoire" && activeRepertoire && activeRepertoire.items.length === 0) {
      return {
        title: "This repertoire has no lines yet",
        description:
          "Add lines from an opening page or paste your own PGN in the repertoire manager.",
        action: (
          <Button asChild size="sm">
            <Link href="/learn/openings/repertoire">Add lines</Link>
          </Button>
        ),
      };
    }
    if (!selectedItem || !definition) {
      return {
        title: "Choose a line to practice",
        description:
          "Pick a line from the list to start training, or create a repertoire first.",
        action: (
          <Button asChild size="sm">
            <Link href="/learn/openings/repertoire">Open repertoire</Link>
          </Button>
        ),
      };
    }
    return null;
  })();

  if (fallback) {
    return (
      <div className="flex h-[calc(100dvh-4rem)] items-center justify-center p-4">
        <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
          {source === "repertoire" ? (
            <BookOpen className="size-6 text-muted-foreground" aria-hidden="true" />
          ) : (
            <Target className="size-6 text-muted-foreground" aria-hidden="true" />
          )}
          <p className="font-medium">{fallback.title}</p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {fallback.description}
          </p>
          <div className="flex flex-wrap justify-center gap-2">{fallback.action}</div>
        </div>
      </div>
    );
  }

  const leading = (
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
  );

  const headerActions = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="h-9 rounded-xl"
      onClick={handleNextLine}
      title="Next line"
    >
      <RotateCcw className="hidden size-3.5 sm:block" aria-hidden="true" />
      <span className="hidden sm:inline">Next line</span>
    </Button>
  );

  return (
    <LearningSessionEngine
      key={`${selectedItem!.key}:${trainedSide}`}
      definition={definition!}
      initialMode="practice"
      leading={leading}
      headerActions={headerActions}
      sidePanelExtra={setupPanel}
      extraPanels={[
        {
          id: "practice-setup",
          label: "Setup & lines",
          description: "Choose a repertoire, opening, side, and line",
          icon: <Dumbbell className="size-4" aria-hidden="true" />,
          content: setupPanel,
        },
        {
          id: "practice-method",
          label: "How mastery works",
          description: "Spaced repetition and mastery levels",
          icon: <BookOpen className="size-4" aria-hidden="true" />,
          content: (
            <div className="space-y-3 text-xs leading-relaxed text-muted-foreground">
              <p>{PRACTICE_METHOD_DESCRIPTION}</p>
              <p>
                Practice mode checks that you reproduce every move for{" "}
                {SIDE_LABELS[trainedSide]}. Wrong moves snap back so you can
                retry; completion with no mistakes or hints increases mastery.
              </p>
              <Button asChild size="sm" variant="outline">
                <Link href="/learn/openings/repertoire">
                  <Loader2 className="hidden" aria-hidden="true" />
                  Manage repertoires
                </Link>
              </Button>
            </div>
          ),
        },
      ]}
      onComplete={handleComplete}
    />
  );
}
