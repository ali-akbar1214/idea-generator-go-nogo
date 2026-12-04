import {
  VERDICT_COLOR_VAR,
  VERDICT_DISPLAY_TEXT,
  VerdictMark,
  type VerdictLabel,
} from "./VerdictMark";

interface VerdictBadgeProps {
  verdict: VerdictLabel;
  stability?: "STABLE" | "BORDERLINE";
  size?: "sm" | "md";
}

export function VerdictBadge({
  verdict,
  stability,
  size = "sm",
}: VerdictBadgeProps) {
  const color = VERDICT_COLOR_VAR[verdict];
  const label = VERDICT_DISPLAY_TEXT[verdict];
  const markSize = size === "sm" ? 12 : 14;

  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`inline-flex items-center gap-1.5 font-medium tracking-wide ${
          size === "sm" ? "text-12" : "text-13"
        }`}
        style={{ color }}
      >
        <VerdictMark verdict={verdict} size={markSize} />
        <span>{label}</span>
      </span>
      {stability && (
        <span className="rounded-control border border-line bg-surface px-1.5 py-0.5 font-mono text-12 text-ink-muted">
          {stability}
        </span>
      )}
    </span>
  );
}
