import { cn } from "@/lib/utils";

export interface MasteryDotsProps {
  mastery: number;
  max?: number;
  className?: string;
  showLabel?: boolean;
}

export function MasteryDots({
  mastery,
  max = 5,
  className,
  showLabel = false,
}: MasteryDotsProps) {
  const clamped = Math.max(0, Math.min(max, mastery));
  return (
    <span
      className={cn("inline-flex items-center gap-1", className)}
      aria-label={`Mastery ${clamped} out of ${max}`}
      title={`Mastery ${clamped} / ${max}`}
    >
      {Array.from({ length: max }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          className={cn(
            "size-1.5 rounded-full",
            index < clamped ? "bg-primary" : "bg-muted-foreground/25",
          )}
        />
      ))}
      {showLabel ? (
        <span className="ml-1 text-xs tabular-nums text-muted-foreground">
          {clamped}/{max}
        </span>
      ) : null}
    </span>
  );
}
