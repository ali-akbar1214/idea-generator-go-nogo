import {
  VERDICT_COLOR_VAR,
  VERDICT_DISPLAY_TEXT,
  type VerdictLabel,
} from "./VerdictMark";

export interface VerdictRulerProps {
  score?: number;
  previousScore?: number;
  verdict: VerdictLabel;
  thresholds: {
    T_go: number;
    T_no: number;
    floor?: number;
  };
  stability?: "STABLE" | "BORDERLINE";
  sensitivity?: {
    runs: number;
    flipped: number;
  };
  confidence?: number;
  size?: "sm" | "lg";
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function VerdictRuler({
  score,
  previousScore,
  verdict,
  thresholds,
  stability,
  sensitivity,
  confidence,
  size = "lg",
}: VerdictRulerProps) {
  if (score === undefined || verdict === "INSUFFICIENT_EVIDENCE") {
    return null;
  }

  const tNo = clamp(thresholds.T_no, 0, 100);
  const tGo = clamp(thresholds.T_go, tNo, 100);
  const markerColor = VERDICT_COLOR_VAR[verdict];
  const verdictText = VERDICT_DISPLAY_TEXT[verdict];

  const isSmall = size === "sm";
  const width = isSmall ? 180 : 640;
  const padX = isSmall ? 6 : 16;
  const trackWidth = width - padX * 2;
  const toX = (v: number) => padX + (clamp(v, 0, 100) / 100) * trackWidth;

  const scoreX = toX(score);
  const prevX = previousScore !== undefined ? toX(previousScore) : undefined;
  const tNoX = toX(tNo);
  const tGoX = toX(tGo);

  const nearestThreshold =
    Math.abs(score - tGo) <= Math.abs(score - tNo)
      ? { label: "T_go", value: tGo, x: tGoX }
      : { label: "T_no", value: tNo, x: tNoX };

  const svgHeight = isSmall ? 24 : 76;
  const trackY = isSmall ? 12 : 34;

  const ariaSummary = [
    `Verdict ruler: score ${score.toFixed(1)} out of 100`,
    `API verdict ${verdictText}`,
    `NO-GO below ${tNo}, PIVOT ${tNo} to ${tGo}, GO at or above ${tGo}`,
    stability === "BORDERLINE"
      ? `Borderline near ${nearestThreshold.label} (${nearestThreshold.value})`
      : null,
    stability === "BORDERLINE" && sensitivity
      ? `Flipped in ${sensitivity.flipped} of ${sensitivity.runs} runs`
      : null,
  ]
    .filter(Boolean)
    .join(". ");

  const ticks = isSmall
    ? [0, 50, 100]
    : [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

  return (
    <div className="w-full" data-testid="verdict-ruler">
      {!isSmall && (
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex items-baseline gap-4">
            <div>
              <span className="eyebrow block">Score</span>
              <span
                className="font-mono text-26 font-medium tabular-nums"
                style={{ color: markerColor }}
                data-testid="verdict-ruler-score"
              >
                {score.toFixed(1)}
              </span>
              <span className="ml-1 font-mono text-13 text-ink-muted tabular-nums">
                / 100
              </span>
            </div>
            {previousScore !== undefined && (
              <div className="font-mono text-13 text-ink-muted tabular-nums">
                <span>v1: {previousScore.toFixed(1)}</span>
                <span className="mx-1.5">-&gt;</span>
                <span style={{ color: markerColor }}>
                  {score >= previousScore ? "+" : ""}
                  {(score - previousScore).toFixed(1)}
                </span>
              </div>
            )}
            {confidence !== undefined && (
              <div>
                <span className="eyebrow block">Confidence</span>
                <span
                  className="font-mono text-16 tabular-nums text-ink"
                  data-testid="verdict-ruler-confidence"
                >
                  {Math.round(confidence * 100)}%
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-12 text-ink-muted">
            <span className="font-mono tabular-nums">
              T_no {tNo} / T_go {tGo}
            </span>
            {stability === "BORDERLINE" && (
              <span
                className="rounded-control border border-line bg-surface px-2 py-0.5 font-mono text-12 text-ink tabular-nums"
                data-testid="verdict-ruler-borderline"
              >
                Near {nearestThreshold.label} ({nearestThreshold.value})
                {sensitivity
                  ? ` · Flipped in ${sensitivity.flipped} of ${sensitivity.runs} runs`
                  : ""}
              </span>
            )}
          </div>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${svgHeight}`}
        role="img"
        aria-label={ariaSummary}
        className={isSmall ? "h-6 w-[180px]" : "h-[76px] w-full"}
      >
        <title>{ariaSummary}</title>

        {/* Zone bands bounded strictly by T_no and T_go */}
        <rect
          x={padX}
          y={trackY - 4}
          width={Math.max(0, tNoX - padX)}
          height={8}
          fill="var(--nogo)"
          fillOpacity={0.1}
        />
        <rect
          x={tNoX}
          y={trackY - 4}
          width={Math.max(0, tGoX - tNoX)}
          height={8}
          fill="var(--pivot)"
          fillOpacity={0.12}
        />
        <rect
          x={tGoX}
          y={trackY - 4}
          width={Math.max(0, padX + trackWidth - tGoX)}
          height={8}
          fill="var(--go)"
          fillOpacity={0.12}
        />

        {/* Base horizontal hairline */}
        <line
          x1={padX}
          y1={trackY}
          x2={padX + trackWidth}
          y2={trackY}
          stroke="var(--line)"
          strokeWidth={1}
        />

        {/* Hairline scale ticks */}
        {ticks.map((tick) => {
          const x = toX(tick);
          const isMajor = tick === 0 || tick === 50 || tick === 100;
          return (
            <g key={tick}>
              <line
                x1={x}
                y1={trackY - (isMajor ? 7 : 4)}
                x2={x}
                y2={trackY + (isMajor ? 7 : 4)}
                stroke="var(--line)"
                strokeWidth={1}
              />
              {!isSmall && (tick === 0 || tick === 50 || tick === 100) && (
                <text
                  x={x}
                  y={trackY + 22}
                  textAnchor={
                    tick === 0 ? "start" : tick === 100 ? "end" : "middle"
                  }
                  fill="var(--ink-muted)"
                  fontSize="11"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {tick}
                </text>
              )}
            </g>
          );
        })}

        {/* Threshold ticks at T_no and T_go */}
        <line
          x1={tNoX}
          y1={trackY - (isSmall ? 8 : 13)}
          x2={tNoX}
          y2={trackY + (isSmall ? 8 : 13)}
          stroke="var(--ink-muted)"
          strokeWidth={1.25}
          strokeDasharray={isSmall ? undefined : "2 2"}
        />
        <line
          x1={tGoX}
          y1={trackY - (isSmall ? 8 : 13)}
          x2={tGoX}
          y2={trackY + (isSmall ? 8 : 13)}
          stroke="var(--ink-muted)"
          strokeWidth={1.25}
          strokeDasharray={isSmall ? undefined : "2 2"}
        />

        {!isSmall && (
          <>
            <text
              x={tNoX}
              y={trackY - 17}
              textAnchor="middle"
              fill="var(--ink-muted)"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              T_no {tNo}
            </text>
            <text
              x={tGoX}
              y={trackY - 17}
              textAnchor="middle"
              fill="var(--ink-muted)"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
            >
              T_go {tGo}
            </text>
          </>
        )}

        {/* Borderline proximity bracket to nearest threshold */}
        {stability === "BORDERLINE" && (
          <>
            <line
              x1={Math.min(scoreX, nearestThreshold.x)}
              y1={trackY + (isSmall ? 8 : 16)}
              x2={Math.max(scoreX, nearestThreshold.x)}
              y2={trackY + (isSmall ? 8 : 16)}
              stroke={markerColor}
              strokeWidth={1.5}
            />
            <line
              x1={nearestThreshold.x}
              y1={trackY - (isSmall ? 9 : 14)}
              x2={nearestThreshold.x}
              y2={trackY + (isSmall ? 9 : 16)}
              stroke={markerColor}
              strokeWidth={1.75}
            />
          </>
        )}

        {/* Previous version marker and movement line if present */}
        {prevX !== undefined && (
          <>
            <line
              x1={prevX}
              y1={trackY}
              x2={scoreX}
              y2={trackY}
              stroke={markerColor}
              strokeWidth={1.5}
            />
            <circle
              cx={prevX}
              cy={trackY}
              r={isSmall ? 3 : 4.5}
              fill="var(--surface)"
              stroke="var(--ink-muted)"
              strokeWidth={1.5}
            />
          </>
        )}

        {/* Single crisp score marker */}
        <line
          x1={scoreX}
          y1={trackY - (isSmall ? 7 : 11)}
          x2={scoreX}
          y2={trackY + (isSmall ? 7 : 11)}
          stroke={markerColor}
          strokeWidth={isSmall ? 2 : 2.5}
        />
        <circle
          cx={scoreX}
          cy={trackY}
          r={isSmall ? 3.5 : 5}
          fill={markerColor}
          stroke="var(--surface)"
          strokeWidth={1.5}
        />
      </svg>

      {isSmall && stability === "BORDERLINE" && sensitivity && (
        <div className="mt-0.5 font-mono text-12 text-ink-muted tabular-nums">
          Flipped {sensitivity.flipped}/{sensitivity.runs}
        </div>
      )}
    </div>
  );
}
