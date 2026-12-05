interface BarDatum {
  label: string;
  value: number;
  displayValue: string;
}

interface HorizontalBarChartProps {
  title: string;
  items: BarDatum[];
}

export function HorizontalBarChart({ title, items }: HorizontalBarChartProps) {
  if (items.length === 0) {
    return (
      <p className="text-13 text-ink-muted">No chart series available.</p>
    );
  }

  const maxVal = Math.max(1, ...items.map((i) => i.value));
  const rowHeight = 28;
  const width = 560;
  const labelW = 160;
  const valueW = 76;
  const barAreaW = width - labelW - valueW - 12;
  const height = items.length * rowHeight + 8;

  const ariaLabel = `${title}: ${items
    .map((i) => `${i.label} ${i.displayValue}`)
    .join(", ")}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={ariaLabel}
      className="w-full"
    >
      <title>{ariaLabel}</title>
      {items.map((item, idx) => {
        const y = idx * rowHeight + 4;
        const barW = Math.max(2, (item.value / maxVal) * barAreaW);

        return (
          <g key={item.label} transform={`translate(0, ${y})`}>
            <text
              x={0}
              y={16}
              fill="var(--ink)"
              fontSize="12"
              fontFamily="IBM Plex Mono, monospace"
            >
              {item.label}
            </text>
            <rect
              x={labelW}
              y={6}
              width={barAreaW}
              height={12}
              rx={2}
              fill="var(--bg)"
              stroke="var(--line)"
              strokeWidth={1}
            />
            <rect
              x={labelW}
              y={6}
              width={barW}
              height={12}
              rx={2}
              fill="var(--accent)"
            />
            <text
              x={width}
              y={16}
              textAnchor="end"
              fill="var(--ink-muted)"
              fontSize="12"
              fontFamily="IBM Plex Mono, monospace"
            >
              {item.displayValue}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
