export function PuzzleAccuracyChart({
  attempts,
  solvedAttempts,
  accuracy,
}: {
  attempts: number;
  solvedAttempts: number;
  accuracy: number;
}) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const dash = (Math.max(0, Math.min(100, accuracy)) / 100) * circumference;
  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-5">
      <svg
        viewBox="0 0 120 120"
        className="size-28 shrink-0"
        role="img"
        aria-label={`Puzzle accuracy ${accuracy}% across ${attempts} attempts`}
      >
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="var(--muted)"
          strokeWidth="12"
        />
        {attempts > 0 ? (
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference - dash}`}
            transform="rotate(-90 60 60)"
          />
        ) : null}
        <text
          x="60"
          y="56"
          textAnchor="middle"
          fontSize="22"
          fontWeight="600"
          fill="var(--foreground)"
        >
          {attempts > 0 ? `${accuracy}%` : "—"}
        </text>
        <text
          x="60"
          y="74"
          textAnchor="middle"
          fontSize="9"
          fill="var(--muted-foreground)"
        >
          accuracy
        </text>
      </svg>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:flex-1">
        <div className="rounded-lg border border-border px-3 py-2">
          <dt className="text-xs text-muted-foreground">Attempts</dt>
          <dd className="mt-0.5 text-lg font-semibold tabular-nums">
            {attempts.toLocaleString()}
          </dd>
        </div>
        <div className="rounded-lg border border-border px-3 py-2">
          <dt className="text-xs text-muted-foreground">Solved attempts</dt>
          <dd className="mt-0.5 text-lg font-semibold tabular-nums">
            {solvedAttempts.toLocaleString()}
          </dd>
        </div>
      </dl>
    </div>
  );
}
