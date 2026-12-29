import type { DailyActivityPoint } from "@/modules/puzzles/types";

function formatDay(dateKey: string): string {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: "UTC",
  }).format(date);
}

export function DailyActivityChart({
  points,
}: {
  points: DailyActivityPoint[];
}) {
  const maxAttempts = Math.max(1, ...points.map((point) => point.attempts));
  return (
    <div>
      <div
        className="flex h-28 items-end gap-1"
        role="img"
        aria-label={`Puzzle activity for the last ${points.length} days: ${points.reduce((sum, point) => sum + point.attempts, 0)} attempts, ${points.reduce((sum, point) => sum + point.solved, 0)} solved`}
      >
        {points.map((point) => {
          const heightPercent = point.attempts
            ? Math.max(8, Math.round((point.attempts / maxAttempts) * 100))
            : 0;
          const solvedPercent =
            point.attempts > 0
              ? Math.round((point.solved / point.attempts) * 100)
              : 0;
          return (
            <div
              key={point.date}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
              title={`${point.date}: ${point.attempts} attempted, ${point.solved} solved`}
            >
              <div className="relative flex w-full flex-1 items-end justify-center">
                <div
                  className="relative w-full max-w-5 overflow-hidden rounded-t-md bg-muted"
                  style={{ height: `${heightPercent}%` }}
                >
                  <div
                    className="absolute inset-x-0 bottom-0 rounded-t-md bg-primary"
                    style={{ height: `${solvedPercent}%` }}
                  />
                </div>
              </div>
              <span className="text-[0.6rem] text-muted-foreground">
                {formatDay(point.date)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex items-center gap-3 text-[0.7rem] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-sm bg-primary" /> Solved
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2.5 rounded-sm bg-muted" /> Attempted
        </span>
        <span className="ml-auto">Last {points.length} days</span>
      </div>
    </div>
  );
}
