"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  CalendarClock,
  ChevronRight,
  Dumbbell,
  Lightbulb,
  Loader2,
  RotateCcw,
  Target,
  Trophy,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { BoardControls } from "@/components/chess/board-controls";
import { ChessBoardView } from "@/components/chess/chess-board-view";
import { MoveHistory, type MoveHistoryEntry } from "@/components/chess/move-history";
import { recordPracticeResultAction } from "@/server/actions/openings";
import type { MoveInput } from "@/modules/chess/game";
import { masteryLabel, PRACTICE_METHOD_DESCRIPTION } from "@/modules/openings/practice";
import {
  advanceAutoFrames,
  buildPracticeFrames,
  describeAttemptSan,
  moveInputsEqual,
} from "@/modules/openings/session";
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

function pickInitialKey(items: PracticeLineOption[], preferredId?: string | null): string | null {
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

function PracticeBoard({
  item,
  trainedSide,
  progress,
  onRecord,
  onRestart,
  onNextLine,
  hasNextLine,
}: {
  item: PracticeLineOption;
  trainedSide: "WHITE" | "BLACK";
  progress: SerializedPracticeProgress | null;
  onRecord: (correct: boolean) => Promise<boolean>;
  onRestart: () => void;
  onNextLine: () => void;
  hasNextLine: boolean;
}) {
  const frames = useMemo(
    () => buildPracticeFrames(item.moves, item.startFen, trainedSide),
    [item.moves, item.startFen, trainedSide],
  );
  const [ply, setPly] = useState(() =>
    advanceAutoFrames(frames, 0, trainedSide),
  );
  const [orientation, setOrientation] = useState<"white" | "black">(
    trainedSide === "BLACK" ? "black" : "white",
  );
  const [wrongCount, setWrongCount] = useState(0);
  const [hintUsed, setHintUsed] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "error" | "success" | "info";
    text: string;
  } | null>(null);
  const [resultState, setResultState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [savedCorrect, setSavedCorrect] = useState<boolean | null>(null);
  const recordedRef = useRef(false);

  const totalPlies = frames.length;
  const completed = totalPlies === 0 || ply >= totalPlies;
  const currentFen = ply === 0 ? item.startFen : frames[ply - 1]?.fenAfter ?? item.startFen;
  const currentFrame = completed ? null : frames[ply] ?? null;
  const isUserTurn = Boolean(currentFrame?.isUserMove);
  const lastMoveFrame = ply > 0 ? frames[ply - 1] ?? null : null;

  const historyEntries = useMemo<MoveHistoryEntry[]>(
    () =>
      frames.slice(0, ply).map((frame) => ({
        ply: frame.ply,
        moveNumber: frame.moveNumber,
        color: frame.color,
        san: frame.san,
      })),
    [frames, ply],
  );

  const handleRecord = async (correct: boolean) => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    setSavedCorrect(correct);
    setResultState("saving");
    const ok = await onRecord(correct);
    if (ok) {
      setResultState("saved");
    } else {
      recordedRef.current = false;
      setResultState("error");
    }
  };

  const handleMove = (input: MoveInput): boolean => {
    if (!currentFrame || !isUserTurn || resultState === "saving") return false;
    if (!moveInputsEqual(input, currentFrame.input)) {
      const attemptedSan = describeAttemptSan(currentFen, input);
      setWrongCount((count) => count + 1);
      setFeedback({
        kind: "error",
        text: `“${attemptedSan}” is not the move in this line. Try again${
          hintVisible ? "" : " or use a hint"
        }.`,
      });
      return false;
    }
    const usedHelp = hintUsed || hintVisible;
    const clean = wrongCount === 0 && !usedHelp;
    const reviewReason = usedHelp
      ? "help was used"
      : "an earlier attempt was incorrect";
    const nextPly = advanceAutoFrames(frames, ply + 1, trainedSide);
    setPly(nextPly);
    setHintVisible(false);
    if (nextPly >= totalPlies) {
      setFeedback({
        kind: "success",
        text: clean
          ? "Line complete — well played!"
          : "Line complete — marked for review so you see it again sooner.",
      });
      void handleRecord(clean);
    } else if (clean) {
      setFeedback({ kind: "info", text: "Correct move. Keep going." });
    } else {
      setFeedback({
        kind: "info",
        text: `Correct move. Keep going — this rep will be marked for review because ${reviewReason}.`,
      });
    }
    return true;
  };

  const handleShowSolution = () => {
    if (completed) return;
    setHintUsed(true);
    setHintVisible(false);
    setPly(totalPlies);
    setFeedback({
      kind: "info",
      text: "Solution revealed. This rep is recorded as not correct so it returns sooner in your reviews.",
    });
    void handleRecord(false);
  };

  const mastery = progress?.mastery ?? 0;
  const sideLabel = SIDE_LABELS[trainedSide];

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="min-w-0 space-y-4">
        <div className="mx-auto w-full max-w-[40rem]">
          <ChessBoardView
            fen={currentFen}
            orientation={orientation}
            onMove={handleMove}
            interactive={!completed && isUserTurn && resultState !== "saving"}
            lastMove={
              lastMoveFrame
                ? {
                    from: lastMoveFrame.input.from,
                    to: lastMoveFrame.input.to,
                  }
                : null
            }
            arrows={
              hintVisible && currentFrame
                ? [
                    {
                      startSquare: currentFrame.input.from,
                      endSquare: currentFrame.input.to,
                      color: "#1f7a4d",
                    },
                  ]
                : undefined
            }
            boardTheme="forest"
            showAnimations
          />
        </div>
        <div className="mx-auto flex w-full max-w-[40rem] flex-wrap items-center gap-2">
          <BoardControls
            orientation={orientation}
            onFlip={() =>
              setOrientation((value) => (value === "white" ? "black" : "white"))
            }
            onReset={onRestart}
            className="flex-1"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRestart}
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Restart line
          </Button>
        </div>
        <div className="mx-auto w-full max-w-[40rem] rounded-xl border border-border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Moves played
          </p>
          <MoveHistory
            entries={historyEntries}
            currentPly={ply}
            emptyMessage="Your moves and the opponent's replies will appear here."
            scrollClassName="max-h-40"
          />
        </div>
      </div>

      <aside className="min-w-0 space-y-4">
        <Card size="sm" className="shadow-none">
          <CardHeader className="space-y-1">
            <CardTitle className="text-sm">Training {item.name}</CardTitle>
            <CardDescription className="text-xs">{item.sourceLabel}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{sideLabel} to play</Badge>
              <Badge variant="secondary">{totalPlies} plies</Badge>
            </div>
            {completed ? (
              <div className="space-y-2">
                <p className="flex items-center gap-2 font-medium">
                  {feedback?.kind === "error" ? (
                    <XCircle className="size-4 text-destructive" aria-hidden="true" />
                  ) : (
                    <Trophy className="size-4 text-primary" aria-hidden="true" />
                  )}
                  {feedback?.text ?? "Line complete"}
                </p>
                {resultState === "saving" ? (
                  <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    Saving mastery result…
                  </p>
                ) : resultState === "saved" ? (
                  <p className="text-xs text-muted-foreground">
                    Result saved{savedCorrect === false ? " for review" : ""}.{" "}
                    {progress
                      ? `Mastery ${progress.mastery}/5 · ${masteryLabel(progress.mastery)}`
                      : ""}
                  </p>
                ) : resultState === "error" ? (
                  <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive">
                    <p>Could not save the result. Please try again.</p>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => {
                        if (savedCorrect !== null) void handleRecord(savedCorrect);
                      }}
                    >
                      Retry saving
                    </Button>
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button type="button" size="sm" onClick={onRestart}>
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    Practice again
                  </Button>
                  {hasNextLine ? (
                    <Button type="button" size="sm" variant="outline" onClick={onNextLine}>
                      Next line
                      <ChevronRight className="size-3.5" aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : (
              <>
                <p className="font-medium">
                  {isUserTurn
                    ? `Find the move for ${sideLabel} (move ${currentFrame?.moveNumber}).`
                    : "Opponent is moving…"}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Play the correct move on the board. The opponent follows the
                  line automatically; incorrect legal moves are rejected with
                  feedback and do not advance the position.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!isUserTurn || completed}
                    onClick={() => {
                      if (!currentFrame) return;
                      setHintUsed(true);
                      setHintVisible(true);
                      setFeedback({
                        kind: "info",
                        text: `Hint: move the piece on ${currentFrame.input.from} to ${currentFrame.input.to} (${currentFrame.san}).`,
                      });
                    }}
                  >
                    <Lightbulb className="size-3.5" aria-hidden="true" />
                    Hint
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={handleShowSolution}
                  >
                    Show solution
                  </Button>
                </div>
              </>
            )}
            {feedback && !completed ? (
              <p
                role={feedback.kind === "error" ? "alert" : "status"}
                className={
                  feedback.kind === "error"
                    ? "rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-xs text-destructive"
                    : "rounded-lg border border-border bg-muted/40 px-2.5 py-2 text-xs text-muted-foreground"
                }
              >
                {feedback.text}
              </p>
            ) : null}
            <div className="space-y-1 border-t border-border pt-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Mastery {mastery}/5 · {masteryLabel(mastery)}</span>
                <span>{progress?.attempts ?? 0} attempts</span>
              </div>
              <Progress value={mastery * 20} className="h-1.5" aria-label="Line mastery" />
              <p className="text-[0.68rem] text-muted-foreground">
                {progress?.nextReviewAt
                  ? `Next review ${new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(progress.nextReviewAt))}`
                  : "New line — due for review now"}
                {wrongCount > 0 ? ` · ${wrongCount} incorrect ${wrongCount === 1 ? "try" : "tries"}` : ""}
              </p>
            </div>
            {item.openingSlug ? (
              <Button asChild variant="link" size="sm" className="h-auto p-0 text-xs">
                <Link href={`/learn/openings/${item.openingSlug}`}>
                  <BookOpen className="size-3" aria-hidden="true" />
                  Open {item.openingSlug.replace(/-/g, " ")} guide
                </Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </aside>
    </div>
  );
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
      : repertoires[0]?.id ?? null;
  const validInitialOpening =
    initialOpeningSlug && curatedOpenings.some((o) => o.slug === initialOpeningSlug)
      ? initialOpeningSlug
      : curatedOpenings[0]?.slug ?? null;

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
  const [round, setRound] = useState(1);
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
    source === "repertoire" ? activeRepertoire?.side ?? "WHITE" : selectedSide;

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
      return repertoire ? pickInitialKey(repertoireItems(repertoire), initialLineId) : null;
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

  const selectItem = (key: string) => {
    setSelectedItemKey(key);
    setRound((value) => value + 1);
  };

  const handleNextLine = () => {
    const currentIndex = items.findIndex((item) => item.key === selectedItemKey);
    const after = currentIndex >= 0 ? items[currentIndex + 1] : undefined;
    const nextDue = items.find(
      (item) => item.key !== selectedItemKey && isDue(item.progress),
    );
    const next = nextDue ?? after ?? items.find((item) => item.key !== selectedItemKey);
    if (next) selectItem(next.key);
  };

  const handleNextDue = () => {
    const nextDue = items.find((item) => isDue(item.progress));
    if (nextDue) selectItem(nextDue.key);
  };

  const handleSourceChange = (next: "repertoire" | "library") => {
    setSource(next);
    if (next === "library") {
      const opening = activeOpening ?? curatedOpenings[0] ?? null;
      setSelectedOpeningSlug(opening?.slug ?? null);
      setSelectedSide(opening?.side ?? "WHITE");
      setSelectedItemKey(opening ? pickInitialKey(opening.variations, null) : null);
    } else {
      const repertoire = activeRepertoire ?? repertoires[0] ?? null;
      setSelectedRepertoireId(repertoire?.id ?? null);
      setSelectedItemKey(repertoire ? pickInitialKey(repertoireItems(repertoire), null) : null);
    }
    setRound((value) => value + 1);
  };

  const handleRepertoireChange = (id: string) => {
    setSelectedRepertoireId(id);
    const repertoire = repertoires.find((r) => r.id === id);
    setSelectedItemKey(repertoire ? pickInitialKey(repertoireItems(repertoire), null) : null);
    setRound((value) => value + 1);
  };

  const handleOpeningChange = (slug: string) => {
    setSelectedOpeningSlug(slug);
    const opening = curatedOpenings.find((o) => o.slug === slug);
    setSelectedSide(opening?.side ?? "WHITE");
    setSelectedItemKey(opening ? pickInitialKey(opening.variations, null) : null);
    setRound((value) => value + 1);
  };

  const handleRecordResult = async (correct: boolean): Promise<boolean> => {
    if (!selectedItem) return false;
    const result = await recordPracticeResultAction({
      targetKey: selectedItem.targetKey,
      correct,
    });
    if (!result.ok) {
      toast.error(result.error);
      return false;
    }
    const savedProgress = result.data?.progress;
    if (!savedProgress) {
      toast.error("Could not save the practice result.");
      return false;
    }
    setProgressMap((previous) => ({
      ...previous,
      [selectedItem.targetKey]: savedProgress,
    }));
    toast.success(correct ? "Saved — mastery increased" : "Saved — scheduled for review");
    return true;
  };

  const noRepertoires = source === "repertoire" && repertoires.length === 0;
  const emptyRepertoire =
    source === "repertoire" && activeRepertoire && activeRepertoire.items.length === 0;

  return (
    <div className="space-y-5">
      <Card className="shadow-none">
        <CardHeader>
          <CardTitle className="text-base">Practice setup</CardTitle>
          <CardDescription>
            Choose a repertoire or a curated opening, pick the side to train,
            and find the moves on the board. Mastery and spaced-repetition dates
            are saved to your account.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={source === "repertoire" ? "default" : "outline"}
              onClick={() => handleSourceChange("repertoire")}
            >
              My repertoires
            </Button>
            <Button
              type="button"
              size="sm"
              variant={source === "library" ? "default" : "outline"}
              onClick={() => handleSourceChange("library")}
            >
              Curated openings
            </Button>
          </div>

          {source === "repertoire" ? (
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <div className="space-y-1.5">
                <label htmlFor="practice-repertoire" className="text-xs font-medium text-muted-foreground">
                  Repertoire
                </label>
                <Select
                  value={selectedRepertoireId ?? ""}
                  onValueChange={handleRepertoireChange}
                  disabled={repertoires.length === 0}
                >
                  <SelectTrigger id="practice-repertoire" className="w-full">
                    <SelectValue placeholder="No repertoire yet" />
                  </SelectTrigger>
                  <SelectContent>
                    {repertoires.map((repertoire) => (
                      <SelectItem key={repertoire.id} value={repertoire.id}>
                        {repertoire.name} · {SIDE_LABELS[repertoire.side]} ·{" "}
                        {repertoire.itemCount} {repertoire.itemCount === 1 ? "line" : "lines"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2 pb-1">
                <Badge variant="outline">
                  Training {activeRepertoire ? SIDE_LABELS[activeRepertoire.side] : "—"}
                </Badge>
                <Button asChild variant="outline" size="sm">
                  <Link href="/learn/openings/repertoire">
                    Manage repertoires
                  </Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <div className="space-y-1.5">
                <label htmlFor="practice-opening" className="text-xs font-medium text-muted-foreground">
                  Opening
                </label>
                <Select
                  value={selectedOpeningSlug ?? ""}
                  onValueChange={handleOpeningChange}
                  disabled={curatedOpenings.length === 0}
                >
                  <SelectTrigger id="practice-opening" className="w-full">
                    <SelectValue placeholder="No openings" />
                  </SelectTrigger>
                  <SelectContent>
                    {curatedOpenings.map((opening) => (
                      <SelectItem key={opening.id} value={opening.slug}>
                        {opening.name} ({opening.variations.length} curated{" "}
                        {opening.variations.length === 1 ? "line" : "lines"})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Train as</p>
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={selectedSide === "WHITE" ? "default" : "outline"}
                    onClick={() => {
                      setSelectedSide("WHITE");
                      setRound((value) => value + 1);
                    }}
                  >
                    White
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={selectedSide === "BLACK" ? "default" : "outline"}
                    onClick={() => {
                      setSelectedSide("BLACK");
                      setRound((value) => value + 1);
                    }}
                  >
                    Black
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <details className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
        <summary className="cursor-pointer font-medium text-foreground">
          How mastery and spaced repetition work
        </summary>
        <p className="mt-2 max-w-4xl leading-relaxed">{PRACTICE_METHOD_DESCRIPTION}</p>
      </details>

      {noRepertoires ? (
        <Card className="shadow-none">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <BookOpen className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">No personal repertoire yet</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Build a repertoire from curated openings or paste your own lines,
              then come back to train it with spaced repetition. You can also
              train curated openings immediately with the “Curated openings” tab.
            </p>
            <Button asChild size="sm">
              <Link href="/learn/openings/repertoire">Build my repertoire</Link>
            </Button>
          </CardContent>
        </Card>
      ) : emptyRepertoire ? (
        <Card className="shadow-none">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <Dumbbell className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">This repertoire has no lines yet</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Add lines from an opening page or paste your own PGN in the
              repertoire manager.
            </p>
            <Button asChild size="sm">
              <Link href="/learn/openings/repertoire">Add lines</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_23rem]">
          <div className="min-w-0">
            {selectedItem ? (
              <Card className="shadow-none">
                <CardContent className="pt-5">
                  <PracticeBoard
                    key={`${selectedItem.key}:${trainedSide}:${round}`}
                    item={selectedItem}
                    trainedSide={trainedSide}
                    progress={selectedItem.progress}
                    onRecord={handleRecordResult}
                    onRestart={() => setRound((value) => value + 1)}
                    onNextLine={handleNextLine}
                    hasNextLine={items.length > 1}
                  />
                </CardContent>
              </Card>
            ) : (
              <Card className="shadow-none">
                <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
                  <Target className="size-6 text-muted-foreground" aria-hidden="true" />
                  <p className="font-medium">Choose a line to practice</p>
                  <p className="max-w-md text-sm text-muted-foreground">
                    {source === "repertoire"
                      ? "Pick a line from your repertoire on the right, or start with the next due review."
                      : "Pick a curated variation on the right to start training."}
                  </p>
                </CardContent>
              </Card>
            )}
          </div>

          <aside className="min-w-0">
            <Card className="shadow-none">
              <CardHeader className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {source === "repertoire" ? "Repertoire lines" : "Curated lines"}
                  </CardTitle>
                  <Badge variant="secondary">{items.length}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant={dueOnly ? "default" : "outline"}
                    onClick={() => setDueOnly((value) => !value)}
                  >
                    Due only ({dueCount})
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={handleNextDue}
                    disabled={dueCount === 0}
                  >
                    <CalendarClock className="size-3" aria-hidden="true" />
                    Next due
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {visibleItems.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                    {dueOnly
                      ? "All lines are caught up for now. Turn off “Due only” to practise anyway."
                      : "No lines available."}
                  </p>
                ) : (
                  <div className="scrollbar-thin max-h-[32rem] space-y-1.5 overflow-y-auto pr-1">
                    {visibleItems.map((item) => {
                      const active = item.key === selectedItemKey;
                      const due = isDue(item.progress);
                      const mastery = item.progress?.mastery ?? 0;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => selectItem(item.key)}
                          className={`w-full rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            active
                              ? "border-primary/50 bg-primary/10"
                              : "border-border bg-card hover:bg-muted/50"
                          }`}
                        >
                          <span className="flex items-start justify-between gap-2">
                            <span className="text-sm font-medium leading-snug">
                              {item.name}
                            </span>
                            <ChevronRight
                              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                          </span>
                          <span className="mt-2 flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="text-[0.62rem]">
                              {masteryLabel(mastery)} · {mastery}/5
                            </Badge>
                            {due ? (
                              <Badge
                                variant="outline"
                                className="border-highlight/40 bg-highlight-soft text-[0.62rem] text-highlight-foreground dark:text-highlight"
                              >
                                Due
                              </Badge>
                            ) : item.progress?.nextReviewAt ? (
                              <span className="text-[0.65rem] text-muted-foreground">
                                Next{" "}
                                {new Intl.DateTimeFormat("en-US", {
                                  month: "short",
                                  day: "numeric",
                                }).format(new Date(item.progress.nextReviewAt))}
                              </span>
                            ) : null}
                            {item.progress && item.progress.attempts > 0 ? (
                              <span className="text-[0.65rem] text-muted-foreground">
                                {item.progress.attempts} attempts
                              </span>
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
}
