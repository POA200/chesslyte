import type { DailyActivityPoint } from "@/server/db/queries/progress";

function formatDay(dateKey: string): string {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: "UTC",
  }).format(date);
}

export function WeeklyActivityChart({
  points,
  labelEvery = 1,
}: {
  points: DailyActivityPoint[];
  labelEvery?: number;
}) {
  const maxMinutes = Math.max(1, ...points.map((point) => point.minutes));
  const totalMinutes = points.reduce((sum, point) => sum + point.minutes, 0);
  const activeDays = points.filter((point) => point.qualified).length;
  const totalXp = points.reduce((sum, point) => sum + point.xp, 0);

  return (
    <figure className="space-y-3">
      <div
        className="flex h-36 items-end gap-1.5 sm:gap-2"
        role="img"
        aria-label={`Training activity over the last ${points.length} days: ${totalMinutes} minutes across ${activeDays} active days, ${totalXp} XP earned`}
      >
        {points.map((point, index) => {
          const heightPercent = point.minutes
            ? Math.max(6, Math.round((point.minutes / maxMinutes) * 100))
            : 0;
          return (
            <div
              key={point.dateKey}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1"
              title={`${point.dateKey}: ${point.minutes} min, ${point.xp} XP, ${point.activities} activities`}
            >
              <div className="flex w-full flex-1 items-end justify-center">
                <div
                  className="w-full max-w-8 rounded-t-md border border-primary/20 bg-primary/15 transition-colors"
                  style={{ height: `${Math.max(heightPercent, point.qualified ? 8 : 0)}%` }}
                >
                  <div
                    className="w-full rounded-t-md bg-primary"
                    style={{
                      height: point.minutes
                        ? `${Math.max(20, Math.round((point.minutes / Math.max(1, point.minutes)) * 100))}%`
                        : point.qualified
                          ? "100%"
                          : "0%",
                      opacity: point.qualified ? 1 : 0.25,
                    }}
                  />
                </div>
              </div>
              <span className="min-h-4 text-[0.62rem] text-muted-foreground">
                {index % labelEvery === 0 || index === points.length - 1
                  ? formatDay(point.dateKey)
                  : "\u00a0"}
              </span>
            </div>
          );
        })}
      </div>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-primary" aria-hidden="true" />
          Training minutes
        </span>
        <span>
          {totalMinutes} min · {activeDays} active {activeDays === 1 ? "day" : "days"} ·{" "}
          {totalXp} XP
        </span>
      </figcaption>
    </figure>
  );
}
