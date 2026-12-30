"use client";

import type { PlaybackSpeed } from "@/hooks/use-move-playback";
import type { BoardSide } from "@/modules/chess/orientation";
import { ChessBoardControls } from "./chess-board-controls";

export interface BoardControlsProps {
  orientation?: BoardSide;
  isManualOrientation?: boolean;
  onFlip?: () => void;
  onReturnToAutoOrientation?: () => void;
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
  playing?: boolean;
  onPlayToggle?: () => void;
  playbackSpeed?: PlaybackSpeed;
  onPlaybackSpeedChange?: (speed: PlaybackSpeed) => void;
  onAnalyze?: () => void;
  analyzeLabel?: string;
  className?: string;
}

/**
 * Legacy alias kept for existing callers. New work should use
 * `<ChessBoardControls />` or `UniversalChessWorkspace` directly.
 */
export function BoardControls({
  orientation = "white",
  isManualOrientation,
  onFlip,
  onReturnToAutoOrientation,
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
  playing,
  onPlayToggle,
  playbackSpeed,
  onPlaybackSpeedChange,
  onAnalyze,
  analyzeLabel,
  className,
}: BoardControlsProps) {
  return (
    <ChessBoardControls
      orientation={orientation}
      isManualOrientation={isManualOrientation}
      onFlip={onFlip}
      onReturnToAutoOrientation={onReturnToAutoOrientation}
      onReset={onReset}
      onUndo={onUndo}
      onRedo={onRedo}
      canUndo={canUndo}
      canRedo={canRedo}
      onFirst={onFirst}
      onPrevious={onPrevious}
      onNext={onNext}
      onLast={onLast}
      canGoPrevious={canGoPrevious}
      canGoNext={canGoNext}
      playing={playing}
      onPlayToggle={onPlayToggle}
      showPlay={Boolean(onPlayToggle)}
      playbackSpeed={playbackSpeed}
      onPlaybackSpeedChange={onPlaybackSpeedChange}
      onAnalyze={onAnalyze}
      analyzeLabel={analyzeLabel}
      className={className}
    />
  );
}
