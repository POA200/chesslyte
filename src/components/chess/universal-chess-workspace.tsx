"use client";

import { useId, useRef, type ReactNode } from "react";
import type { BoardAnnotations } from "@/modules/chess/annotations";
import type { BoardSide } from "@/modules/chess/orientation";
import type { MoveInput } from "@/modules/chess/game";
import type { Square } from "@/modules/chess/types";
import type { EngineScore } from "@/modules/engine/types";
import type { PlaybackSpeed } from "@/hooks/use-move-playback";
import { useBoardSize } from "@/hooks/use-board-size";
import { cn } from "@/lib/utils";
import { ChessBoardControls } from "./chess-board-controls";
import { ChessBoardView } from "./chess-board-view";
import {
  ChessContextMenu,
  type ChessWorkspacePanel,
} from "./chess-context-menu";
import type { BoardThemeName } from "./board-theme";
import { EvaluationBar } from "./evaluation-bar";
import { useAiContextPublisher } from "@/modules/ai-assistant/ui-context";

export interface WorkspaceEvaluation {
  score: EngineScore | null;
  isAnalyzing?: boolean;
  engineLoading?: boolean;
  engineUnavailable?: boolean;
  unavailableLabel?: string;
  terminalLabel?: string | null;
  terminalOutcome?: "white" | "black" | "draw" | null;
}

export interface WorkspaceControlsConfig {
  currentPly?: number;
  totalPlies?: number;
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
  onReset?: () => void;
  resetLabel?: string;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  extra?: ReactNode;
}

export interface UniversalChessWorkspaceProps {
  fen: string;
  orientation: BoardSide;
  onFlip?: () => void;
  isManualOrientation?: boolean;
  onReturnToAutoOrientation?: () => void;
  onMove?: (input: MoveInput) => boolean | void;
  interactive?: boolean;
  lastMove?: { from: Square; to: Square } | null;
  checkSquare?: Square | null;
  annotations?: BoardAnnotations | null;
  boardTheme?: BoardThemeName;
  showCoordinates?: boolean;
  showAnimations?: boolean;
  evaluation?: WorkspaceEvaluation;
  showEvaluationBar?: boolean;
  /** Instructional card region above the evaluation bar (never covers board). */
  instruction?: ReactNode;
  /** Compact top bar content rendered above the board area. */
  topBar?: ReactNode;
  /** Fixed bottom control configuration. */
  controls?: WorkspaceControlsConfig;
  /** Desktop side panel (hidden on narrow screens). */
  sidePanel?: ReactNode;
  sidePanelTitle?: ReactNode;
  /** Contextual drawer panels opened from the workspace menu. */
  panels?: ChessWorkspacePanel[];
  menuTriggerLabel?: string;
  menuTitle?: string;
  /** Additional actions rendered in the top bar next to the menu. */
  topBarActions?: ReactNode;
  /** Optional overlay rendered over the board (e.g. result banner). */
  boardOverlay?: ReactNode;
  /** Disable publishing this board position to the AI assistant context. */
  disableAiContext?: boolean;
  className?: string;
}

export function UniversalChessWorkspace({
  fen,
  orientation,
  onFlip,
  isManualOrientation = false,
  onReturnToAutoOrientation,
  onMove,
  interactive = true,
  lastMove = null,
  checkSquare,
  annotations,
  boardTheme = "forest",
  showCoordinates = true,
  showAnimations = true,
  evaluation,
  showEvaluationBar = true,
  instruction,
  topBar,
  controls,
  sidePanel,
  sidePanelTitle,
  panels = [],
  menuTriggerLabel,
  menuTitle = "Workspace menu",
  topBarActions,
  boardOverlay,
  disableAiContext = false,
  className,
}: UniversalChessWorkspaceProps) {
  const measureRef = useRef<HTMLDivElement | null>(null);
  const aiContextOwner = useId();
  useAiContextPublisher(
    `workspace:${aiContextOwner}`,
    disableAiContext ? null : { fen },
  );
  // h-6 (24px) + mb-1 (4px)
  const reservedEvaluationHeight = showEvaluationBar ? 28 : 0;
  const measuredSize = useBoardSize(measureRef, {
    reservedHeight: reservedEvaluationHeight,
  });
  const boardSize = measuredSize > 0 ? measuredSize : null;

  const controlProps = controls ?? {};
  const hasControls =
    Boolean(controlProps.onFirst) ||
    Boolean(controlProps.onPrevious) ||
    Boolean(controlProps.onNext) ||
    Boolean(controlProps.onLast) ||
    Boolean(onFlip) ||
    Boolean(controlProps.onReset) ||
    Boolean(controlProps.extra);

  return (
    <div
      data-full-bleed="true"
      className={cn(
        "flex h-[calc(100dvh-4rem)] min-h-[24rem] w-full flex-col overflow-hidden bg-background",
        className,
      )}
    >
      {topBar || panels.length > 0 || topBarActions ? (
        <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-card/60 px-3">
          <div className="min-w-0 flex-1">{topBar}</div>
          <div className="flex shrink-0 items-center gap-1.5">
            {topBarActions}
            {panels.length > 0 ? (
              <ChessContextMenu
                panels={panels}
                title={menuTitle}
                triggerLabel={menuTriggerLabel}
              />
            ) : null}
          </div>
        </header>
      ) : null}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {instruction ? (
            <div className="shrink-0 px-2 pt-2">
              <div
                className="mx-auto h-[6.75rem] max-h-[30vh] overflow-hidden sm:h-[7.25rem]"
                style={{
                  width: boardSize ? `${boardSize}px` : "100%",
                }}
              >
                {instruction}
              </div>
            </div>
          ) : null}

          <div className="flex min-h-0 flex-1 px-2 py-2">
            <div
              ref={measureRef}
              className="flex h-full min-h-0 w-full min-w-0 items-center justify-center"
            >
              <div
                className={cn(
                  "flex flex-col",
                  boardSize === null && "w-[min(100%,70dvh)]",
                )}
                style={boardSize ? { width: `${boardSize}px` } : undefined}
              >
                {showEvaluationBar ? (
                  <EvaluationBar
                    score={evaluation?.score ?? null}
                    isAnalyzing={evaluation?.isAnalyzing}
                    engineLoading={evaluation?.engineLoading}
                    engineUnavailable={evaluation?.engineUnavailable}
                    unavailableLabel={evaluation?.unavailableLabel}
                    terminalLabel={evaluation?.terminalLabel}
                    terminalOutcome={evaluation?.terminalOutcome}
                    className="mb-1"
                  />
                ) : null}
                <div
                  className="relative aspect-square w-full"
                  style={
                    boardSize
                      ? { width: `${boardSize}px`, height: `${boardSize}px` }
                      : undefined
                  }
                >
                  <ChessBoardView
                    fen={fen}
                    orientation={orientation}
                    onMove={onMove}
                    interactive={interactive}
                    lastMove={lastMove}
                    checkSquare={checkSquare}
                    annotations={annotations}
                    boardTheme={boardTheme}
                    showCoordinates={showCoordinates}
                    showAnimations={showAnimations}
                    className="h-full w-full"
                  />
                  {boardOverlay}
                </div>
              </div>
            </div>
          </div>

          {hasControls ? (
            <div className="shrink-0 px-2 pb-2 sm:pb-3">
              <ChessBoardControls
                orientation={orientation}
                isManualOrientation={isManualOrientation}
                onFlip={onFlip}
                onReturnToAutoOrientation={onReturnToAutoOrientation}
                onFirst={controlProps.onFirst}
                onPrevious={controlProps.onPrevious}
                onNext={controlProps.onNext}
                onLast={controlProps.onLast}
                canGoPrevious={controlProps.canGoPrevious}
                canGoNext={controlProps.canGoNext}
                currentPly={controlProps.currentPly}
                totalPlies={controlProps.totalPlies}
                playing={controlProps.playing}
                onPlayToggle={controlProps.onPlayToggle}
                playbackSpeed={controlProps.playbackSpeed}
                onPlaybackSpeedChange={controlProps.onPlaybackSpeedChange}
                onReset={controlProps.onReset}
                resetLabel={controlProps.resetLabel}
                onUndo={controlProps.onUndo}
                onRedo={controlProps.onRedo}
                canUndo={controlProps.canUndo}
                canRedo={controlProps.canRedo}
                extra={controlProps.extra}
                className="mx-auto"
              />
            </div>
          ) : null}
        </div>

        {sidePanel ? (
          <aside className="hidden w-[21rem] shrink-0 flex-col overflow-hidden border-l border-border bg-card/30 xl:flex">
            {sidePanelTitle ? (
              <div className="shrink-0 border-b border-border px-4 py-3">
                {sidePanelTitle}
              </div>
            ) : null}
            <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-3">
              {sidePanel}
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
