import { Check, Minus, X } from "lucide-react";
import { GATE_LABELS, ORDERED_GATES } from "../../lib/format";

interface GateListProps {
  gates: Record<string, string>;
  gateDetails?: Record<string, string>;
  gateReasons?: Record<string, string>;
}

export function GateList({
  gates,
  gateDetails,
  gateReasons,
}: GateListProps) {
  return (
    <section aria-label="Decision gates" className="space-y-3">
      <h2 className="eyebrow">Deterministic gates (in decision order)</h2>
      <div className="divide-y divide-line rounded-panel border border-line bg-surface">
        {ORDERED_GATES.map((gateKey) => {
          const rawStatus = gates[gateKey]?.toLowerCase();
          const isPass = rawStatus === "pass" || rawStatus === "passed";
          const isFail = rawStatus === "fail" || rawStatus === "failed";
          const detail =
            gateDetails?.[gateKey] ??
            gateReasons?.[gateKey] ??
            (isPass || isFail ? undefined : "Skipped after earlier gate failure");

          return (
            <div
              key={gateKey}
              data-testid={`gate-row-${gateKey}`}
              className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-14 font-medium text-ink">
                    {GATE_LABELS[gateKey]}
                  </span>
                </div>
                {detail && (
                  <p className="measure mt-0.5 text-13 text-ink-muted">
                    {detail}
                  </p>
                )}
              </div>

              <div className="shrink-0">
                {isPass && (
                  <span className="inline-flex items-center gap-1.5 text-13 font-medium text-go">
                    <Check size={16} strokeWidth={1.5} aria-hidden="true" />
                    <span>Pass</span>
                  </span>
                )}
                {isFail && (
                  <span className="inline-flex items-center gap-1.5 text-13 font-medium text-nogo">
                    <X size={16} strokeWidth={1.5} aria-hidden="true" />
                    <span>Fail</span>
                  </span>
                )}
                {!isPass && !isFail && (
                  <span className="inline-flex items-center gap-1.5 text-13 text-ink-muted">
                    <Minus size={16} strokeWidth={1.5} aria-hidden="true" />
                    <span>Not evaluated</span>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
