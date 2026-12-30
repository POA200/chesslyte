"use client";

import {
  AlertTriangle,
  BookOpen,
  Check,
  CircleDot,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { MoveClassification } from "@/modules/analysis/review";
import type { AnnotationTone } from "@/modules/chess/annotations";
import { cn } from "@/lib/utils";

export type ClassificationBoardIcon =
  | "sparkles"
  | "star"
  | "check"
  | "book"
  | "alert"
  | "x"
  | "dots";

export interface ClassificationMeta {
  label: string;
  shortLabel: string;
  /** Short symbol used on the board and in compact lists. */
  symbol: string;
  boardIcon?: ClassificationBoardIcon;
  tone: AnnotationTone;
  className: string;
  dotClassName: string;
}

export const CLASSIFICATION_ORDER: readonly MoveClassification[] = [
  "brilliant",
  "great",
  "best",
  "excellent",
  "good",
  "book",
  "inaccuracy",
  "mistake",
  "blunder",
] as const;

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    label: "Brilliant",
    shortLabel: "Brilliant",
    symbol: "!!",
    tone: "brilliant",
    className: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    dotClassName: "bg-emerald-500",
  },
  great: {
    label: "Great move",
    shortLabel: "Great",
    symbol: "!",
    tone: "great",
    className: "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300",
    dotClassName: "bg-blue-500",
  },
  best: {
    label: "Best move",
    shortLabel: "Best",
    symbol: "★",
    boardIcon: "star",
    tone: "best",
    className: "border-success/30 bg-success-soft text-success",
    dotClassName: "bg-success",
  },
  excellent: {
    label: "Excellent",
    shortLabel: "Excellent",
    symbol: "✓",
    boardIcon: "check",
    tone: "excellent",
    className: "border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300",
    dotClassName: "bg-teal-500",
  },
  good: {
    label: "Good",
    shortLabel: "Good",
    symbol: "•",
    boardIcon: "dots",
    tone: "good",
    className: "border-border bg-muted text-muted-foreground",
    dotClassName: "bg-muted-foreground/60",
  },
  book: {
    label: "Book move",
    shortLabel: "Book",
    symbol: "📖",
    boardIcon: "book",
    tone: "book",
    className: "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
    dotClassName: "bg-amber-500",
  },
  inaccuracy: {
    label: "Inaccuracy",
    shortLabel: "Inacc.",
    symbol: "?!",
    tone: "inaccuracy",
    className:
      "border-highlight/35 bg-highlight-soft text-highlight-foreground dark:text-highlight",
    dotClassName: "bg-highlight",
  },
  mistake: {
    label: "Mistake",
    shortLabel: "Mistake",
    symbol: "?",
    tone: "mistake",
    className:
      "border-orange-400/35 bg-orange-500/10 text-orange-700 dark:text-orange-300",
    dotClassName: "bg-orange-500",
  },
  blunder: {
    label: "Blunder",
    shortLabel: "Blunder",
    symbol: "??",
    tone: "blunder",
    className: "border-destructive/30 bg-destructive/10 text-destructive",
    dotClassName: "bg-destructive",
  },
};

export const MISSED_OPPORTUNITY_META = {
  label: "Missed win",
  shortLabel: "Missed",
  tone: "missed" as AnnotationTone,
  className:
    "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
};

function ClassificationGlyph({
  meta,
  className,
}: {
  meta: ClassificationMeta;
  className?: string;
}) {
  switch (meta.boardIcon) {
    case "star":
      return <Star className={cn("size-3 fill-current", className)} aria-hidden="true" />;
    case "check":
      return <Check className={cn("size-3", className)} aria-hidden="true" />;
    case "book":
      return <BookOpen className={cn("size-3", className)} aria-hidden="true" />;
    case "alert":
      return <AlertTriangle className={cn("size-3", className)} aria-hidden="true" />;
    case "x":
      return <X className={cn("size-3", className)} aria-hidden="true" />;
    case "dots":
      return <CircleDot className={cn("size-3", className)} aria-hidden="true" />;
    case "sparkles":
      return <Sparkles className={cn("size-3", className)} aria-hidden="true" />;
    default:
      return (
        <span aria-hidden="true" className="font-bold leading-none">
          {meta.symbol}
        </span>
      );
  }
}

export function ClassificationBadge({
  classification,
  className,
}: {
  classification: MoveClassification;
  className?: string;
}) {
  const meta = CLASSIFICATION_META[classification];
  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-full px-1.5 py-0 text-[0.62rem] font-medium",
        meta.className,
        className,
      )}
      title={meta.label}
    >
      <ClassificationGlyph meta={meta} />
      {meta.shortLabel}
    </Badge>
  );
}

export function ClassificationDot({
  classification,
}: {
  classification: MoveClassification;
}) {
  const meta = CLASSIFICATION_META[classification];
  return (
    <span
      className={cn("inline-block size-1.5 rounded-full", meta.dotClassName)}
      title={meta.label}
      aria-label={meta.label}
    />
  );
}

/** Compact icon-only indicator used in the move list. */
export function ClassificationIcon({
  classification,
}: {
  classification: MoveClassification;
}) {
  const meta = CLASSIFICATION_META[classification];
  return (
    <span
      className={cn(
        "inline-flex size-4 items-center justify-center rounded-full border text-[0.55rem] font-bold leading-none",
        meta.className,
      )}
      title={meta.label}
      aria-label={meta.label}
    >
      <ClassificationGlyph meta={meta} />
    </span>
  );
}
