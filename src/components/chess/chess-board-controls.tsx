"use client";

import { useEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  FlipVertical2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  SkipBack,
  SkipForward,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  PLAYBACK_SPEED_OPTIONS,
  type PlaybackSpeed,
} from "@/hooks/use-move-playback";
import type { BoardSide } from "@/modules/chess/orientation";
import { cn } from "@/lib/utils";

export interface ChessBoardControlsProps {
  orientation?: BoardSide;
  isManualOrientation?: boolean;
  onFlip?: () => void;
  onReturnToAutoOrientation?: () => void;
  onFirst?: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onLast?: () => void;
  canGoPrevious?: boolean;
  canGoNext?: boolean;
  currentPly?: number;
  totalPlies?: number;
  playing?: boolean;
  onPlayToggle?: () => void;
  showPlay?: boolean;
  playbackSpeed?: PlaybackSpeed;
  onPlaybackSpeedChange?: (speed: PlaybackSpeed) => void;
  onReset?: () => void;
  resetLabel?: string;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onAnalyze?: () => void;
  analyzeLabel?: string;
  extra?: React.ReactNode;
  /** Enables global keyboard shortcuts (arrows, Home/End, Space). */
  enableKeyboardShortcuts?: boolean;
  className?: string;
}

interface IconActionProps {
  label: string;
  shortcut?: string;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
  children: React.ReactNode;
  variant?: "default" | "primary" | "ghost";
  className?: string;
}

function IconAction({
  label,
  shortcut,
  onClick,
  disabled = false,
  active = false,
  children,
  variant = "ghost",
  className,
}: IconActionProps) {
  if (!onClick) return null;
  const button = (
    <Button
      type="button"
      variant={variant === "primary" ? "default" : "ghost"}
      size="icon"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active || undefined}
      className={cn(
        "size-10 rounded-xl transition-all sm:size-11",
        variant === "primary" && "shadow-sm",
        active && "bg-primary/15 text-primary",
        className,
      )}
    >
      {children}
    </Button>
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut ? (
          <span className="ml-1.5 rounded border border-background/25 px-1 text-[0.62rem] opacity-80">
            {shortcut}
          </span>
        ) : null}
      </TooltipContent>
    </Tooltip>
  );
}

export function ChessBoardControls({
  orientation = "white",
  isManualOrientation = false,
  onFlip,
  onReturnToAutoOrientation,
  onFirst,
  onPrevious,
  onNext,
  onLast,
  canGoPrevious = true,
  canGoNext = true,
  currentPly,
  totalPlies,
  playing = false,
  onPlayToggle,
  showPlay = true,
  playbackSpeed = 1,
  onPlaybackSpeedChange,
  onReset,
  resetLabel = "Reset",
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
  onAnalyze,
  analyzeLabel = "Analyze",
  extra,
  enableKeyboardShortcuts = true,
  className,
}: ChessBoardControlsProps) {
  const hasNavigation = Boolean(onFirst || onPrevious || onNext || onLast);
  const hasHistory = Boolean(onUndo || onRedo || onReset);

  useEffect(() => {
    if (!enableKeyboardShortcuts) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const onInteractive = Boolean(
        target?.closest("button, a, [role='button'], [role='menuitem']"),
      );
      if (event.key === "ArrowLeft" && onPrevious && canGoPrevious) {
        event.preventDefault();
        onPrevious();
      } else if (event.key === "ArrowRight" && onNext && canGoNext) {
        event.preventDefault();
        onNext();
      } else if (event.key === "Home" && onFirst && canGoPrevious) {
        event.preventDefault();
        onFirst();
      } else if (event.key === "End" && onLast && canGoNext) {
        event.preventDefault();
        onLast();
      } else if (
        (event.key === " " || event.key.toLowerCase() === "p") &&
        onPlayToggle &&
        !onInteractive
      ) {
        event.preventDefault();
        onPlayToggle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    canGoNext,
    canGoPrevious,
    enableKeyboardShortcuts,
    onFirst,
    onLast,
    onNext,
    onPlayToggle,
    onPrevious,
  ]);

  const plyLabel =
    typeof currentPly === "number" && typeof totalPlies === "number"
      ? `${currentPly} / ${totalPlies}`
      : null;

  return (
    <div
      className={cn(
        "flex min-w-0 flex-wrap items-center justify-center gap-2",
        className,
      )}
      role="toolbar"
      aria-label="Chessboard controls"
    >
      {hasNavigation ? (
        <div className="flex items-center gap-1 rounded-2xl border border-border bg-card/95 p-1 shadow-sm backdrop-blur">
          <IconAction
            label="First move"
            shortcut="Home"
            onClick={onFirst}
            disabled={!canGoPrevious}
          >
            <SkipBack className="size-4.5" aria-hidden="true" />
          </IconAction>
          <IconAction
            label="Previous move"
            shortcut="←"
            onClick={onPrevious}
            disabled={!canGoPrevious}
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </IconAction>
          {showPlay ? (
            <IconAction
              label={playing ? "Pause" : "Play moves"}
              shortcut="Space"
              onClick={onPlayToggle}
              variant="primary"
              active={playing}
              disabled={!onPlayToggle || !totalPlies}
              className="mx-0.5 size-11 rounded-xl sm:size-12"
            >
              {playing ? (
                <Pause className="size-5 fill-current" aria-hidden="true" />
              ) : (
                <Play className="size-5 fill-current" aria-hidden="true" />
              )}
            </IconAction>
          ) : null}
          <IconAction
            label="Next move"
            shortcut="→"
            onClick={onNext}
            disabled={!canGoNext}
          >
            <ChevronRight className="size-5" aria-hidden="true" />
          </IconAction>
          <IconAction
            label="Last move"
            shortcut="End"
            onClick={onLast}
            disabled={!canGoNext}
          >
            <SkipForward className="size-4.5" aria-hidden="true" />
          </IconAction>
        </div>
      ) : null}

      {plyLabel ? (
        <span
          className="min-w-[3.5rem] text-center font-mono text-xs tabular-nums text-muted-foreground"
          aria-live="polite"
        >
          {plyLabel}
        </span>
      ) : null}

      {onPlaybackSpeedChange ? (
        <label className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-2 py-1 text-xs text-muted-foreground shadow-sm">
          <span className="sr-only">Playback speed</span>
          <select
            value={playbackSpeed}
            onChange={(event) =>
              onPlaybackSpeedChange(Number(event.target.value) as PlaybackSpeed)
            }
            className="h-8 rounded-lg bg-transparent px-1 font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Playback speed"
          >
            {PLAYBACK_SPEED_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {hasHistory || onFlip || onAnalyze || extra ? (
        <div className="flex items-center gap-1 rounded-2xl border border-border bg-card/95 p-1 shadow-sm backdrop-blur">
          {onUndo ? (
            <IconAction
              label="Undo move"
              onClick={onUndo}
              disabled={!canUndo}
            >
              <Undo2 className="size-4" aria-hidden="true" />
            </IconAction>
          ) : null}
          {onRedo ? (
            <IconAction
              label="Redo move"
              onClick={onRedo}
              disabled={!canRedo}
            >
              <Redo2 className="size-4" aria-hidden="true" />
            </IconAction>
          ) : null}
          {onReset ? (
            <IconAction label={resetLabel} onClick={onReset}>
              <RotateCcw className="size-4" aria-hidden="true" />
            </IconAction>
          ) : null}
          {onFlip ? (
            <IconAction
              label={
                orientation === "white"
                  ? "Flip board to Black's side"
                  : "Flip board to White's side"
              }
              onClick={onFlip}
              active={isManualOrientation}
            >
              <FlipVertical2 className="size-4" aria-hidden="true" />
            </IconAction>
          ) : null}
          {onFlip && isManualOrientation && onReturnToAutoOrientation ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onReturnToAutoOrientation}
              className="h-10 rounded-xl px-2.5 text-xs sm:h-11"
              title="Return to automatic board orientation"
            >
              Auto
            </Button>
          ) : null}
          {onAnalyze ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onAnalyze}
              className="h-10 rounded-xl sm:h-11"
            >
              {analyzeLabel}
            </Button>
          ) : null}
          {extra}
        </div>
      ) : null}
    </div>
  );
}
