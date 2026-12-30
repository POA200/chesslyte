"use client";

import { FlipVertical2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BoardSide } from "@/modules/chess/orientation";
import { cn } from "@/lib/utils";

export interface BoardOrientationControllerProps {
  orientation: BoardSide;
  isManual: boolean;
  onFlip: () => void;
  onReturnToAuto: () => void;
  className?: string;
}

export function BoardOrientationController({
  orientation,
  isManual,
  onFlip,
  onReturnToAuto,
  className,
}: BoardOrientationControllerProps) {
  return (
    <div className={cn("inline-flex items-center gap-1", className)}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onFlip}
        className="h-9 rounded-xl"
        title={
          orientation === "white"
            ? "Flip board to Black's side"
            : "Flip board to White's side"
        }
      >
        <FlipVertical2 className="size-4" aria-hidden="true" />
        Flip
      </Button>
      {isManual ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onReturnToAuto}
          className="h-9 rounded-xl"
          title="Return to automatic orientation"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Auto
        </Button>
      ) : null}
    </div>
  );
}
