"use client";

import { useCallback, useMemo, useState } from "react";
import {
  oppositeBoardSide,
  type BoardSide,
  type OrientationMode,
} from "@/modules/chess/orientation";

export interface UseBoardOrientationResult {
  orientation: BoardSide;
  autoSide: BoardSide;
  mode: OrientationMode;
  isManual: boolean;
  flip: () => void;
  resetToAuto: () => void;
  setManual: (side: BoardSide) => void;
}

/**
 * Keeps the board oriented toward the side the learner plays unless the user
 * explicitly flips the board. Manual flips persist until reset to automatic.
 */
export function useBoardOrientation(
  autoSide: BoardSide,
): UseBoardOrientationResult {
  const [manualSide, setManualSide] = useState<BoardSide | null>(null);

  const flip = useCallback(() => {
    setManualSide((previous) => oppositeBoardSide(previous ?? autoSide));
  }, [autoSide]);

  const resetToAuto = useCallback(() => {
    setManualSide(null);
  }, []);

  const setManual = useCallback((side: BoardSide) => {
    setManualSide(side);
  }, []);

  return useMemo(
    () => ({
      orientation: manualSide ?? autoSide,
      autoSide,
      mode: manualSide ? ("manual" as OrientationMode) : ("auto" as OrientationMode),
      isManual: manualSide !== null,
      flip,
      resetToAuto,
      setManual,
    }),
    [autoSide, flip, manualSide, resetToAuto, setManual],
  );
}
