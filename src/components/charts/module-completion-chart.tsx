import { Progress } from "@/components/ui/progress";

export function ModuleCompletionChart({
  items,
}: {
  items: Array<{
    module: string;
    label: string;
    completed: number;
    total: number;
    percent: number;
  }>;
}) {
  if (items.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground">
        No published lessons are available yet.
      </p>
    );
  }
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.module} className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="font-medium">{item.label}</span>
            <span className="tabular-nums text-xs text-muted-foreground">
              {item.completed} / {item.total} · {item.percent}%
            </span>
          </div>
          <Progress
            value={item.percent}
            className="h-2"
            aria-label={`${item.label} completion: ${item.percent}%`}
          />
        </li>
      ))}
    </ul>
  );
}
