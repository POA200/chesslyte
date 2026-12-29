import type { PuzzleRatingHistoryPoint } from "@/modules/puzzles/types";

interface RatingChartProps {
  points: Pick<PuzzleRatingHistoryPoint, "rating" | "recordedAt">[];
  height?: number;
  emptyMessage?: string;
  compact?: boolean;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(date);
}

export function RatingChart({
  points,
  height = 190,
  emptyMessage = "Play rated puzzles to build your rating history.",
  compact = false,
}: RatingChartProps) {
  if (points.length === 0) {
    return (
      <div
        className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 text-sm text-muted-foreground"
        role="img"
        aria-label="No rating history yet"
      >
        {emptyMessage}
      </div>
    );
  }

  const values = points.map((point) => point.rating);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const padding = Math.max(20, Math.round((maxValue - minValue) * 0.15));
  const minY = minValue - padding;
  const maxY = maxValue + padding;
  const width = 600;
  const chartHeight = height;
  const padLeft = 42;
  const padRight = 12;
  const padTop = 12;
  const padBottom = 26;
  const usableWidth = width - padLeft - padRight;
  const usableHeight = chartHeight - padTop - padBottom;

  const xFor = (index: number) =>
    points.length === 1
      ? padLeft + usableWidth / 2
      : padLeft + (index / (points.length - 1)) * usableWidth;
  const yFor = (rating: number) =>
    padTop + ((maxY - rating) / (maxY - minY)) * usableHeight;

  const path = points
    .map((point, index) => {
      const command = index === 0 ? "M" : "L";
      return `${command} ${xFor(index).toFixed(1)} ${yFor(point.rating).toFixed(1)}`;
    })
    .join(" ");
  const first = points[0];
  const last = points[points.length - 1];
  const areaPath = `${path} L ${xFor(points.length - 1).toFixed(1)} ${(chartHeight - padBottom).toFixed(1)} L ${xFor(0).toFixed(1)} ${(chartHeight - padBottom).toFixed(1)} Z`;
  const tickCount = 3;
  const ticks = Array.from({ length: tickCount }, (_, index) => {
    const value = maxY - ((maxY - minY) * index) / (tickCount - 1);
    return Math.round(value);
  });

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${chartHeight}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Puzzle rating history: ${first.rating} to ${last.rating} across ${points.length} rated attempts`}
      >
        {ticks.map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeWidth="1"
                strokeDasharray="3 4"
              />
              <text
                x={padLeft - 6}
                y={y + 4}
                textAnchor="end"
                fontSize="10"
                fill="var(--muted-foreground)"
              >
                {tick}
              </text>
            </g>
          );
        })}
        <path d={areaPath} fill="var(--primary)" opacity="0.09" />
        <path
          d={path}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {points.map((point, index) => (
          <circle
            key={`${point.recordedAt}-${index}`}
            cx={xFor(index)}
            cy={yFor(point.rating)}
            r={points.length > 40 ? 2 : 3}
            fill="var(--primary)"
            stroke="var(--card)"
            strokeWidth="1.5"
          />
        ))}
        <text
          x={padLeft}
          y={chartHeight - 6}
          fontSize="10"
          fill="var(--muted-foreground)"
        >
          {formatDate(first.recordedAt)}
        </text>
        {points.length > 1 ? (
          <text
            x={width - padRight}
            y={chartHeight - 6}
            textAnchor="end"
            fontSize="10"
            fill="var(--muted-foreground)"
          >
            {formatDate(last.recordedAt)}
          </text>
        ) : null}
      </svg>
      {!compact ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Start {first.rating} → Current {last.rating}
          </span>
          <span>
            Peak {Math.max(...values)} · {points.length}{" "}
            {points.length === 1 ? "rated attempt" : "rated attempts"}
          </span>
        </div>
      ) : null}
    </div>
  );
}
