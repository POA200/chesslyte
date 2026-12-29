"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface MoveHistoryEntry {
  ply: number;
  moveNumber: number;
  color: "white" | "black";
  san: string;
  annotation?: ReactNode;
  title?: string;
}

export interface MoveHistoryProps {
  entries: readonly MoveHistoryEntry[];
  currentPly?: number | null;
  onSelectPly?: (ply: number) => void;
  emptyMessage?: string;
  className?: string;
  scrollClassName?: string;
}

interface Row {
  moveNumber: number;
  white?: MoveHistoryEntry;
  black?: MoveHistoryEntry;
}

function groupRows(entries: readonly MoveHistoryEntry[]): Row[] {
  const rows = new Map<number, Row>();
  for (const entry of entries) {
    const row = rows.get(entry.moveNumber) ?? { moveNumber: entry.moveNumber };
    if (entry.color === "white") {
      row.white = entry;
    } else {
      row.black = entry;
    }
    rows.set(entry.moveNumber, row);
  }
  return [...rows.values()].sort((a, b) => a.moveNumber - b.moveNumber);
}

export function MoveHistory({
  entries,
  currentPly = null,
  onSelectPly,
  emptyMessage = "No moves yet.",
  className,
  scrollClassName,
}: MoveHistoryProps) {
  const rows = useMemo(() => groupRows(entries), [entries]);
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const node = activeRef.current;
    if (node && typeof node.scrollIntoView === "function") {
      node.scrollIntoView({ block: "nearest" });
    }
  }, [currentPly]);

  if (entries.length === 0) {
    return (
      <p className={cn("py-2 text-sm text-muted-foreground", className)}>
        {emptyMessage}
      </p>
    );
  }

  const renderMove = (move: MoveHistoryEntry | undefined) => {
    if (!move) {
      return <span className="px-1.5 text-muted-foreground/60">…</span>;
    }
    const isCurrent = currentPly === move.ply;
    const content = (
      <>
        <span>{move.san}</span>
        {move.annotation ? (
          <span className="ml-1 inline-flex items-center">{move.annotation}</span>
        ) : null}
      </>
    );
    if (!onSelectPly) {
      return (
        <span
          className={cn(
            "inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[0.8rem]",
            isCurrent
              ? "bg-primary/15 font-semibold text-primary"
              : "text-foreground",
          )}
          aria-current={isCurrent ? "true" : undefined}
        >
          {content}
        </span>
      );
    }
    return (
      <button
        ref={isCurrent ? activeRef : undefined}
        type="button"
        onClick={() => onSelectPly(move.ply)}
        aria-current={isCurrent ? "true" : undefined}
        title={move.title}
        className={cn(
          "inline-flex items-center rounded px-1.5 py-0.5 text-left font-mono text-[0.8rem] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isCurrent
            ? "bg-primary/15 font-semibold text-primary"
            : "text-foreground hover:bg-muted",
        )}
      >
        {content}
      </button>
    );
  };

  return (
    <div
      className={cn(
        "max-h-64 overflow-y-auto overflow-x-hidden pr-1 scrollbar-thin",
        scrollClassName,
        className,
      )}
    >
      <div
        className="grid grid-cols-[2.25rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-1 gap-y-0.5 text-sm"
        aria-label="Move history"
      >
        {rows.map((row) => (
          <div key={row.moveNumber} className="contents">
            <span className="pr-1 text-right font-mono text-xs tabular-nums text-muted-foreground">
              {row.moveNumber}.
            </span>
            <div className="min-w-0">{renderMove(row.white)}</div>
            <div className="min-w-0">{renderMove(row.black)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
