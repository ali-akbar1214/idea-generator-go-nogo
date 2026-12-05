import { formatLatencyMs } from "../../lib/format";

export interface ActivityLogEntry {
  id: string;
  ts: string;
  agent: string;
  kind: "tool_call" | "retry" | "fallback" | "injection_blocked" | "milestone";
  tool?: string;
  summary: string;
  latencyMs?: number;
  cacheHit?: boolean;
  error?: string | null;
}

interface ActivityLogProps {
  entries: ActivityLogEntry[];
}

export function ActivityLog({ entries }: ActivityLogProps) {
  return (
    <div className="rounded-panel border border-line bg-surface p-5">
      <div className="mb-3 flex items-center justify-between border-b border-line pb-3">
        <span className="eyebrow">Tool & agent activity log</span>
        <span className="font-mono text-12 tabular-nums text-ink-muted">
          {entries.length} events
        </span>
      </div>

      {entries.length === 0 ? (
        <p className="font-mono text-12 text-ink-muted">
          Waiting for first trace event...
        </p>
      ) : (
        <ul className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1 font-mono text-12">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className={`rounded-control border px-3 py-2 ${
                entry.error || entry.kind === "injection_blocked"
                  ? "border-nogo bg-bg"
                  : entry.kind === "retry" || entry.kind === "fallback"
                    ? "border-pivot bg-bg"
                    : "border-line bg-bg"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-ink">{entry.agent}</span>
                  {entry.tool && (
                    <span className="text-ink-muted">· {entry.tool}</span>
                  )}
                </div>
                <div className="flex items-center gap-2 tabular-nums text-ink-muted">
                  {entry.cacheHit && (
                    <span className="rounded-control border border-line bg-surface px-1.5 py-0.5 text-ink">
                      cache hit
                    </span>
                  )}
                  {entry.kind === "retry" && (
                    <span className="text-pivot">retry</span>
                  )}
                  {entry.kind === "fallback" && (
                    <span className="text-pivot">fallback</span>
                  )}
                  {entry.kind === "injection_blocked" && (
                    <span className="text-nogo">blocked</span>
                  )}
                  {entry.latencyMs !== undefined && (
                    <span>{formatLatencyMs(entry.latencyMs)}</span>
                  )}
                </div>
              </div>
              <p className="mt-1 text-ink">{entry.summary}</p>
              {entry.error && (
                <p className="mt-1 text-nogo">Error: {entry.error}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
