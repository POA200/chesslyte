import { Badge } from "@/components/ui/badge";
import type { MoveClassification } from "@/modules/analysis/review";
import { cn } from "@/lib/utils";

export interface ClassificationMeta {
  label: string;
  shortLabel: string;
  className: string;
  dotClassName: string;
}

export const CLASSIFICATION_META: Record<
  MoveClassification,
  ClassificationMeta
> = {
  best: {
    label: "Best move",
    shortLabel: "Best",
    className: "border-success/30 bg-success-soft text-success",
    dotClassName: "bg-success",
  },
  good: {
    label: "Good",
    shortLabel: "Good",
    className: "border-border bg-muted text-muted-foreground",
    dotClassName: "bg-muted-foreground/60",
  },
  inaccuracy: {
    label: "Inaccuracy",
    shortLabel: "Inacc.",
    className:
      "border-highlight/35 bg-highlight-soft text-highlight-foreground dark:text-highlight",
    dotClassName: "bg-highlight",
  },
  mistake: {
    label: "Mistake",
    shortLabel: "Mistake",
    className:
      "border-orange-400/35 bg-orange-500/10 text-orange-700 dark:text-orange-300",
    dotClassName: "bg-orange-500",
  },
  blunder: {
    label: "Blunder",
    shortLabel: "Blunder",
    className: "border-destructive/30 bg-destructive/10 text-destructive",
    dotClassName: "bg-destructive",
  },
};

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
    >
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
