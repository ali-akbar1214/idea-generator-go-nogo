interface SegmentedBarProps {
  score: number;
  floor?: number;
  showFloor?: boolean;
  label: string;
}

export function SegmentedBar({
  score,
  floor = 1.5,
  showFloor = true,
  label,
}: SegmentedBarProps) {
  const clampedScore = Math.min(5, Math.max(0, score));
  const width = 120;
  const height = 16;
  const segments = 5;
  const gap = 2;
  const segW = (width - gap * (segments - 1)) / segments;
  const floorX = (Math.min(5, Math.max(0, floor)) / 5) * width;
  const belowFloor = showFloor && clampedScore < floor;

  const ariaLabel = showFloor
    ? `${label}: ${clampedScore.toFixed(1)} out of 5, floor at ${floor.toFixed(1)}`
    : `${label}: ${clampedScore.toFixed(1)} out of 5`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={ariaLabel}
      className="shrink-0"
    >
      <title>{ariaLabel}</title>
      {Array.from({ length: segments }).map((_, idx) => {
        const segStart = idx;
        const fillFraction = Math.min(1, Math.max(0, clampedScore - segStart));
        const x = idx * (segW + gap);

        return (
          <g key={idx}>
            <rect
              x={x}
              y={3}
              width={segW}
              height={10}
              rx={1}
              fill="var(--bg)"
              stroke="var(--line)"
              strokeWidth={1}
            />
            {fillFraction > 0 && (
              <rect
                x={x}
                y={3}
                width={segW * fillFraction}
                height={10}
                rx={1}
                fill={belowFloor ? "var(--nogo)" : "var(--ink)"}
              />
            )}
          </g>
        );
      })}

      {showFloor && (
        <line
          x1={floorX}
          y1={0.5}
          x2={floorX}
          y2={height - 0.5}
          stroke="var(--accent)"
          strokeWidth={1.5}
        />
      )}
    </svg>
  );
}
