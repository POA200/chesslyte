"use client";

import { useLayoutEffect, useState, type RefObject } from "react";

export interface UseBoardSizeOptions {
  /** Height reserved for the evaluation bar and its gap (in px). */
  reservedHeight?: number;
  minSize?: number;
}

/**
 * Measures the available square board area and returns a pixel size that fits
 * both the width and height without causing page scrolling.
 */
export function useBoardSize(
  containerRef: RefObject<HTMLElement | null>,
  options: UseBoardSizeOptions = {},
): number {
  const reservedHeight = options.reservedHeight ?? 0;
  const minSize = options.minSize ?? 96;
  const [size, setSize] = useState(0);

  useLayoutEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      const availableHeight = Math.max(0, rect.height - reservedHeight);
      const raw = Math.min(rect.width, availableHeight);
      const next = Math.max(minSize, Math.floor(raw));
      setSize((previous) => (previous === next ? previous : next));
    };
    measure();
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(measure)
        : null;
    observer?.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [containerRef, minSize, reservedHeight]);

  return size;
}
