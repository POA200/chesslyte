export function TrainingDistributionChart({
  items,
}: {
  items: Array<{ module: string; label: string; count: number }>;
}) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  if (total === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground">
        Complete a training activity to see how your practice is distributed.
      </p>
    );
  }
  const max = Math.max(...items.map((item) => item.count));
  return (
    <ul
      className="space-y-2.5"
      role="img"
      aria-label={`Training distribution across ${items.length} modules, ${total} recorded activities total`}
    >
      {items.map((item) => {
        const width = Math.max(4, Math.round((item.count / max) * 100));
        const share = Math.round((item.count / total) * 100);
        return (
          <li key={item.module} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium">{item.label}</span>
              <span className="tabular-nums text-muted-foreground">
                {item.count} · {share}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${width}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
