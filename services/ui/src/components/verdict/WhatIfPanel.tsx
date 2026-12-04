import type { Verdict, WhatIfSuggestion } from "../../api/types";
import { DIMENSION_LABELS } from "../../lib/format";
import { Button } from "../ui/Button";
import { VerdictBadge } from "./VerdictBadge";
import type { VerdictLabel } from "./VerdictMark";

interface WhatIfPanelProps {
  verdict: Verdict;
  onApply: (suggestion: WhatIfSuggestion) => void;
  applyingId?: string | null;
  error?: string | null;
}

function asVerdictLabel(raw: string): VerdictLabel {
  if (
    raw === "GO" ||
    raw === "PIVOT" ||
    raw === "NO-GO" ||
    raw === "INSUFFICIENT_EVIDENCE"
  ) {
    return raw;
  }
  return "PIVOT";
}

export function WhatIfPanel({
  verdict,
  onApply,
  applyingId = null,
  error = null,
}: WhatIfPanelProps) {
  const suggestions = verdict.what_would_make_go;

  if (!suggestions || suggestions.length === 0) {
    return null;
  }

  return (
    <section aria-label="What would make this GO" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="eyebrow">What would make this GO</h2>
        <span className="text-12 text-ink-muted">
          Applying a change runs deterministic re-scoring on the server.
        </span>
      </div>

      {error && (
        <p role="alert" className="text-12 text-nogo">
          {error}
        </p>
      )}

      <ul className="divide-y divide-line rounded-panel border border-line bg-surface">
        {suggestions.map((item, idx) => {
          const key = item.id ?? `${item.change}-${idx}`;
          const isApplying = applyingId === key;

          return (
            <li
              key={key}
              className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="measure text-14 text-ink">{item.change}</p>
                <div className="flex flex-wrap items-center gap-3 font-mono text-12 tabular-nums text-ink-muted">
                  {verdict.score !== undefined && (
                    <span>Current: {verdict.score.toFixed(1)}</span>
                  )}
                  <span>-&gt;</span>
                  <span className="font-medium text-ink">
                    Projected: {item.new_score.toFixed(1)}
                  </span>
                  <VerdictBadge verdict={asVerdictLabel(item.new_verdict)} />
                  {item.dimension && (
                    <span>
                      ({DIMENSION_LABELS[item.dimension]}
                      {item.target_score !== undefined
                        ? ` -> ${item.target_score.toFixed(1)}`
                        : ""}
                      )
                    </span>
                  )}
                </div>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={isApplying}
                loadingLabel="Re-evaluating..."
                disabled={applyingId !== null}
                onClick={() => onApply(item)}
              >
                Apply change
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
