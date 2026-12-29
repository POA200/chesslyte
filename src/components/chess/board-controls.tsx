"use client";

import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  FlipVertical2,
  Redo2,
  RotateCcw,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface BoardControlsProps {
  orientation?: "white" | "black";
  onFlip?: () => void;
  onReset?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onFirst?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onLast?: () => void;
  canGoPrevious?: boolean;
  canGoNext?: boolean;
  onAnalyze?: () => void;
  analyzeLabel?: string;
  className?: string;
}

export function BoardControls({
  orientation = "white",
  onFlip,
  onReset,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
  onFirst,
  onPrevious,
  onNext,
  onLast,
  canGoPrevious = false,
  canGoNext = false,
  onAnalyze,
  analyzeLabel = "Analyze",
  className,
}: BoardControlsProps) {
  const hasNavigation = Boolean(onFirst || onPrevious || onNext || onLast);
  const hasHistory = Boolean(onUndo || onRedo || onReset);

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1.5",
        className,
      )}
      role="toolbar"
      aria-label="Board controls"
    >
      {hasNavigation ? (
        <div className="flex items-center gap-0.5 rounded-lg border border-border bg-card p-0.5">
          {onFirst ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onFirst}
              disabled={!canGoPrevious}
              aria-label="Go to starting position"
              title="Starting position"
            >
              <ChevronFirst className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
          {onPrevious ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onPrevious}
              disabled={!canGoPrevious}
              aria-label="Step backward"
              title="Step backward"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
          {onNext ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onNext}
              disabled={!canGoNext}
              aria-label="Step forward"
              title="Step forward"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
          {onLast ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onLast}
              disabled={!canGoNext}
              aria-label="Go to end of line"
              title="End of line"
            >
              <ChevronLast className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      ) : null}

      {hasHistory ? (
        <div className="flex items-center gap-0.5 rounded-lg border border-border bg-card p-0.5">
          {onUndo ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Undo move"
              title="Undo move"
            >
              <Undo2 className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
          {onRedo ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="Redo move"
              title="Redo move"
            >
              <Redo2 className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
          {onReset ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onReset}
              aria-label="Reset board"
              title="Reset board"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      ) : null}

      {onFlip ? (
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          onClick={onFlip}
          aria-label={
            orientation === "white"
              ? "Flip board to view from Black's side"
              : "Flip board to view from White's side"
          }
          title="Flip board"
        >
          <FlipVertical2 className="size-4" aria-hidden="true" />
        </Button>
      ) : null}

      {onAnalyze ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onAnalyze}
          className="ml-auto"
        >
          {analyzeLabel}
        </Button>
      ) : null}
    </div>
  );
}
