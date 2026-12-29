"use client";

import { useState } from "react";
import {
  ChevronDown,
  ClipboardCheck,
  Loader2,
  Play,
  Square,
  TriangleAlert,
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
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  GameReview,
  MoveClassification,
  ReviewProgress,
  ReviewSettings,
} from "@/modules/analysis/review";
import type { EngineStatus } from "@/modules/engine/types";
import { cn } from "@/lib/utils";
import { CLASSIFICATION_META } from "./classification-meta";

const REVIEW_DEPTH_OPTIONS = [8, 10, 12, 14, 16, 18, 20];
const REVIEW_TIME_OPTIONS = [500, 800, 1000, 2000];
const CLASSIFICATION_ORDER: readonly MoveClassification[] = [
  "best",
  "good",
  "inaccuracy",
  "mistake",
  "blunder",
];

function ThresholdInput({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const [text, setText] = useState(String(value));
  const [previousValue, setPreviousValue] = useState(value);
  if (previousValue !== value) {
    setPreviousValue(value);
    setText(String(value));
  }

  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-[0.68rem] text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={0}
        step={10}
        value={text}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          if (next === "") return;
          const parsed = Number.parseInt(next, 10);
          if (Number.isFinite(parsed) && parsed >= 0) onChange(parsed);
        }}
        className="h-8 font-mono text-xs"
      />
    </div>
  );
}

function SummaryCard({
  side,
  summary,
}: {
  side: "White" | "Black";
  summary: GameReview["white"];
}) {
  return (
    <div className="space-y-2 rounded-lg border border-border p-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {side}
        </p>
        <p className="font-mono text-sm font-semibold tabular-nums">
          {summary.moveCount > 0 ? `${summary.accuracy.toFixed(1)}%` : "—"}
        </p>
      </div>
      <div className="flex flex-wrap gap-1">
        {CLASSIFICATION_ORDER.map((classification) =>
          summary.counts[classification] > 0 ? (
            <Badge
              key={classification}
              variant="outline"
              className={cn(
                "rounded-full px-1.5 py-0 text-[0.62rem] font-medium",
                CLASSIFICATION_META[classification].className,
              )}
            >
              {CLASSIFICATION_META[classification].shortLabel}:{" "}
              {summary.counts[classification]}
            </Badge>
          ) : null,
        )}
        {summary.missedOpportunities > 0 ? (
          <Badge
            variant="outline"
            className="rounded-full border-highlight/40 bg-highlight-soft px-1.5 py-0 text-[0.62rem] font-medium text-highlight-foreground dark:text-highlight"
          >
            Missed: {summary.missedOpportunities}
          </Badge>
        ) : null}
      </div>
      <p className="text-[0.68rem] text-muted-foreground">
        Avg. centipawn loss:{" "}
        <span className="font-mono tabular-nums">
          {summary.moveCount > 0 ? summary.averageCpLoss.toFixed(1) : "—"}
        </span>
      </p>
    </div>
  );
}

export interface GameReviewPanelProps {
  settings: ReviewSettings;
  onSettingsChange: (settings: ReviewSettings) => void;
  review: GameReview | null;
  reviewStale: boolean;
  isReviewing: boolean;
  progress: ReviewProgress | null;
  error: string | null;
  moveCount: number;
  engineStatus: EngineStatus;
  onStart: () => void;
  onCancel: () => void;
  onSelectPly: (ply: number) => void;
  className?: string;
}

export function GameReviewPanel({
  settings,
  onSettingsChange,
  review,
  reviewStale,
  isReviewing,
  progress,
  error,
  moveCount,
  engineStatus,
  onStart,
  onCancel,
  onSelectPly,
  className,
}: GameReviewPanelProps) {
  const updateSetting = <K extends keyof ReviewSettings>(
    key: K,
    value: ReviewSettings[K],
  ) => {
    onSettingsChange({ ...settings, [key]: value });
  };

  const progressPercent =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;

  const canStart =
    !isReviewing &&
    moveCount > 0 &&
    engineStatus !== "error";

  return (
    <Card size="sm" className={cn("shadow-none", className)}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardCheck className="size-4 text-primary" aria-hidden="true" />
          Game review
        </CardTitle>
        <CardDescription>
          Compare every move with real Stockfish evaluations to find best
          moves, inaccuracies, mistakes, blunders, and missed opportunities.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Collapsible className="group/review-settings">
          <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span>
              Review settings · depth {settings.depth} ·{" "}
              {settings.movetimeMs} ms · {settings.inaccuracyThresholdCp}/
              {settings.mistakeThresholdCp}/{settings.blunderThresholdCp} cp
            </span>
            <ChevronDown
              className="size-3.5 shrink-0 transition-transform group-data-[state=open]/review-settings:rotate-180"
              aria-hidden="true"
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
            <div className="mt-2 space-y-3 rounded-lg border border-border/70 p-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="review-depth" className="text-[0.68rem] text-muted-foreground">
                    Depth per position
                  </Label>
                  <Select
                    value={String(settings.depth)}
                    onValueChange={(value) =>
                      updateSetting("depth", Number(value))
                    }
                    disabled={isReviewing}
                  >
                    <SelectTrigger id="review-depth" size="sm" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {REVIEW_DEPTH_OPTIONS.map((depth) => (
                        <SelectItem key={depth} value={String(depth)}>
                          {depth} plies
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="review-time" className="text-[0.68rem] text-muted-foreground">
                    Time cap per position
                  </Label>
                  <Select
                    value={String(settings.movetimeMs)}
                    onValueChange={(value) =>
                      updateSetting("movetimeMs", Number(value))
                    }
                    disabled={isReviewing}
                  >
                    <SelectTrigger id="review-time" size="sm" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {REVIEW_TIME_OPTIONS.map((time) => (
                        <SelectItem key={time} value={String(time)}>
                          {time} ms
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <ThresholdInput
                  id="review-inaccuracy"
                  label="Inaccuracy ≥ cp"
                  value={settings.inaccuracyThresholdCp}
                  onChange={(value) =>
                    updateSetting("inaccuracyThresholdCp", value)
                  }
                />
                <ThresholdInput
                  id="review-mistake"
                  label="Mistake ≥ cp"
                  value={settings.mistakeThresholdCp}
                  onChange={(value) => updateSetting("mistakeThresholdCp", value)}
                />
                <ThresholdInput
                  id="review-blunder"
                  label="Blunder ≥ cp"
                  value={settings.blunderThresholdCp}
                  onChange={(value) => updateSetting("blunderThresholdCp", value)}
                />
              </div>
              <p className="text-[0.68rem] leading-relaxed text-muted-foreground">
                Centipawn-loss thresholds are applied in order from the mover&apos;s
                perspective. Review always uses full engine strength for reliable
                comparisons.
              </p>
            </div>
          </CollapsibleContent>
        </Collapsible>

        <div className="flex flex-wrap items-center gap-2">
          {isReviewing ? (
            <Button type="button" variant="outline" size="sm" onClick={onCancel}>
              <Square className="size-3.5 fill-current" aria-hidden="true" />
              Cancel review
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={onStart}
              disabled={!canStart}
            >
              <Play className="size-3.5" aria-hidden="true" />
              Review line ({moveCount} {moveCount === 1 ? "move" : "moves"})
            </Button>
          )}
          {moveCount === 0 ? (
            <p className="text-xs text-muted-foreground">
              Play or import moves to review a line.
            </p>
          ) : null}
          {engineStatus === "loading" ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Engine loading — review will wait for it.
            </p>
          ) : null}
        </div>

        {isReviewing ? (
          <div className="space-y-2" aria-live="polite">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {progress?.phase === "scoring"
                  ? "Comparing moves…"
                  : progress && progress.total > 0
                    ? `Analyzing position ${Math.min(progress.completed + 1, progress.total)} of ${progress.total}`
                    : "Starting review…"}
              </span>
              <span className="font-mono tabular-nums">{progressPercent}%</span>
            </div>
            <Progress value={progressPercent} className="h-1.5" />
          </div>
        ) : null}

        {error ? (
          <div
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"
            role="alert"
          >
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">{error}</p>
          </div>
        ) : null}

        {review ? (
          <div className="space-y-4">
            {reviewStale ? (
              <div className="flex items-start gap-2 rounded-lg border border-highlight/40 bg-highlight-soft p-2.5 text-xs text-highlight-foreground dark:text-highlight">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <p>
                  The line has changed since this review ran. Start a new review
                  to update the results.
                </p>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2">
              <div className="space-y-0.5">
                <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-muted-foreground">
                  Opening
                </p>
                <p className="text-sm font-medium">
                  {review.opening
                    ? `${review.opening.eco} · ${review.opening.name}`
                    : "Not in opening book"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-muted-foreground">
                  Overall accuracy
                </p>
                <p className="font-mono text-sm font-semibold tabular-nums">
                  {review.overallAccuracy.toFixed(1)}%
                </p>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <SummaryCard side="White" summary={review.white} />
              <SummaryCard side="Black" summary={review.black} />
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Move-by-move review
              </p>
              <div className="max-h-72 overflow-y-auto rounded-lg border border-border scrollbar-thin">
                <ul className="divide-y divide-border">
                  {review.moves.map((move) => (
                    <li key={move.ply}>
                      <button
                        type="button"
                        onClick={() => onSelectPly(move.ply)}
                        className="flex w-full items-start gap-2 px-2.5 py-2 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                      >
                        <span className="w-14 shrink-0 font-mono text-xs text-foreground">
                          {move.color === "white"
                            ? `${move.moveNumber}.`
                            : `${move.moveNumber}…`}{" "}
                          {move.san}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                          <Badge
                            variant="outline"
                            className={cn(
                              "rounded-full px-1.5 py-0 text-[0.62rem] font-medium",
                              CLASSIFICATION_META[move.classification].className,
                            )}
                          >
                            {CLASSIFICATION_META[move.classification].shortLabel}
                          </Badge>
                          {move.missedOpportunity ? (
                            <Badge
                              variant="outline"
                              className="rounded-full border-highlight/40 bg-highlight-soft px-1.5 py-0 text-[0.62rem] font-medium text-highlight-foreground dark:text-highlight"
                            >
                              Missed chance
                            </Badge>
                          ) : null}
                          {!move.isBestMove && move.bestMoveSan ? (
                            <span className="text-[0.68rem] text-muted-foreground">
                              Best: {move.bestMoveSan}
                            </span>
                          ) : null}
                        </span>
                        <span className="shrink-0 font-mono text-[0.68rem] tabular-nums text-muted-foreground">
                          {move.accuracy.toFixed(0)}%
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <Collapsible className="group/review-method">
              <CollapsibleTrigger className="flex w-full items-center justify-between gap-2 rounded-lg border border-border/70 px-3 py-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span>How accuracy is calculated</span>
                <ChevronDown
                  className="size-3.5 shrink-0 transition-transform group-data-[state=open]/review-method:rotate-180"
                  aria-hidden="true"
                />
              </CollapsibleTrigger>
              <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
                <p className="mt-2 rounded-lg bg-muted/50 p-3 text-[0.68rem] leading-relaxed text-muted-foreground">
                  {review.accuracyMethodDescription}
                </p>
              </CollapsibleContent>
            </Collapsible>
          </div>
        ) : (
          <p className="text-[0.68rem] leading-relaxed text-muted-foreground">
            Accuracy is computed from engine evaluation changes with a documented
            win-probability formula, not a black-box percentage. Expand the
            method note after a review to see exactly how it is derived.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
