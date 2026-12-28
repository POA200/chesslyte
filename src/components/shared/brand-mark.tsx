import { cn } from "@/lib/utils";

/**
 * Chesslyte's mark: a rounded forest-green tile containing a four-square
 * chessboard motif with a single warm highlight square.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-9 shrink-0 grid-cols-2 grid-rows-2 gap-[2px] rounded-[0.65rem] bg-primary p-[5px] ring-1 ring-primary/15",
        className,
      )}
    >
      <span className="rounded-[2px] bg-primary-foreground/95" />
      <span className="rounded-[2px] bg-primary-foreground/25" />
      <span className="rounded-[2px] bg-highlight" />
      <span className="rounded-[2px] bg-primary-foreground/95" />
    </span>
  );
}
