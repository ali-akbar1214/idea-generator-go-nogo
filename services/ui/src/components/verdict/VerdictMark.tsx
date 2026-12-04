export type VerdictLabel = "GO" | "PIVOT" | "NO-GO" | "INSUFFICIENT_EVIDENCE";

export const VERDICT_DISPLAY_TEXT: Record<VerdictLabel, string> = {
  GO: "GO",
  PIVOT: "PIVOT",
  "NO-GO": "NO-GO",
  INSUFFICIENT_EVIDENCE: "INSUFFICIENT EVIDENCE",
};

export const VERDICT_COLOR_VAR: Record<VerdictLabel, string> = {
  GO: "var(--go)",
  PIVOT: "var(--pivot)",
  "NO-GO": "var(--nogo)",
  INSUFFICIENT_EVIDENCE: "var(--insufficient)",
};

interface VerdictMarkProps {
  verdict: VerdictLabel;
  size?: number;
  className?: string;
}

export function VerdictMark({
  verdict,
  size = 14,
  className = "",
}: VerdictMarkProps) {
  const color = VERDICT_COLOR_VAR[verdict];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
    >
      {verdict === "GO" && (
        <rect x="1.5" y="1.5" width="13" height="13" fill={color} />
      )}

      {verdict === "PIVOT" && (
        <>
          <rect
            x="1.5"
            y="1.5"
            width="13"
            height="13"
            stroke={color}
            strokeWidth="1.5"
          />
          <polygon points="1.5,1.5 14.5,1.5 1.5,14.5" fill={color} />
        </>
      )}

      {verdict === "NO-GO" && (
        <>
          <rect
            x="1.5"
            y="1.5"
            width="13"
            height="13"
            stroke={color}
            strokeWidth="1.5"
          />
          <line
            x1="3"
            y1="3"
            x2="13"
            y2="13"
            stroke={color}
            strokeWidth="1.5"
          />
          <line
            x1="13"
            y1="3"
            x2="3"
            y2="13"
            stroke={color}
            strokeWidth="1.5"
          />
        </>
      )}

      {verdict === "INSUFFICIENT_EVIDENCE" && (
        <>
          <rect
            x="1.5"
            y="1.5"
            width="13"
            height="13"
            stroke={color}
            strokeWidth="1.5"
          />
          <line
            x1="1.5"
            y1="6.5"
            x2="6.5"
            y2="1.5"
            stroke={color}
            strokeWidth="1.25"
          />
          <line
            x1="1.5"
            y1="11.5"
            x2="11.5"
            y2="1.5"
            stroke={color}
            strokeWidth="1.25"
          />
          <line
            x1="4.5"
            y1="14.5"
            x2="14.5"
            y2="4.5"
            stroke={color}
            strokeWidth="1.25"
          />
          <line
            x1="9.5"
            y1="14.5"
            x2="14.5"
            y2="9.5"
            stroke={color}
            strokeWidth="1.25"
          />
        </>
      )}
    </svg>
  );
}
