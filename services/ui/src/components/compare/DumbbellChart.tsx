interface DumbbellChartProps {
  label: string;
  scoreA: number;
  scoreB: number;
}

export function DumbbellChart({ label, scoreA, scoreB }: DumbbellChartProps) {
  const width = 220;
  const height = 28;
  const padX = 10;
  const trackW = width - padX * 2;
  const toX = (v: number) =>
    padX + (Math.min(5, Math.max(0, v)) / 5) * trackW;

  const xA = toX(scoreA);
  const xB = toX(scoreB);
  const y = height / 2;

  const ariaSummary = `${label}: A is ${scoreA.toFixed(1)}, B is ${scoreB.toFixed(1)}, difference ${(scoreB - scoreA).toFixed(1)}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={ariaSummary}
      className="w-full max-w-[220px]"
    >
      <title>{ariaSummary}</title>
      <line
        x1={padX}
        y1={y}
        x2={padX + trackW}
        y2={y}
        stroke="var(--line)"
        strokeWidth={1}
      />
      {[0, 1, 2, 3, 4, 5].map((tick) => {
        const tx = toX(tick);
        return (
          <line
            key={tick}
            x1={tx}
            y1={y - 4}
            x2={tx}
            y2={y + 4}
            stroke="var(--line)"
            strokeWidth={1}
          />
        );
      })}
      <line
        x1={Math.min(xA, xB)}
        y1={y}
        x2={Math.max(xA, xB)}
        y2={y}
        stroke="var(--ink-muted)"
        strokeWidth={2}
      />
      <circle
        cx={xA}
        cy={y}
        r={4.5}
        fill="var(--accent)"
        stroke="var(--surface)"
        strokeWidth={1}
      />
      <circle
        cx={xB}
        cy={y}
        r={4.5}
        fill="var(--surface)"
        stroke="var(--ink)"
        strokeWidth={2}
      />
    </svg>
  );
}
