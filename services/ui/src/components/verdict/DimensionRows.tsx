import { ChevronDown, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Dimension, DimensionScore, Evidence } from "../../api/types";
import {
  DIMENSION_LABELS,
  ORDERED_DIMENSIONS,
  formatPercent,
} from "../../lib/format";
import { SegmentedBar } from "./SegmentedBar";

const FLOOR_DIMENSIONS = new Set<Dimension>([
  "demand_pain",
  "competition",
  "differentiation",
  "feasibility",
  "risk",
]);

interface DimensionRowsProps {
  scores: DimensionScore[];
  weights: Partial<Record<Dimension, number>>;
  floor: number;
  weakestDimension?: Dimension;
  evidenceMap?: Record<string, Evidence>;
  onSelectEvidence?: (evidence: Evidence) => void;
  renderChallenge?: (score: DimensionScore) => ReactNode;
}

export function DimensionRows({
  scores,
  weights,
  floor,
  weakestDimension,
  evidenceMap = {},
  onSelectEvidence,
  renderChallenge,
}: DimensionRowsProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const scoreByDim = new Map(scores.map((s) => [s.dimension, s]));

  const toggle = (dim: Dimension) => {
    setExpanded((prev) => ({ ...prev, [dim]: !prev[dim] }));
  };

  return (
    <section aria-label="Six scoring dimensions" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="eyebrow">Dimension breakdown</h2>
        <p className="text-12 text-ink-muted">
          5 always means better for the student (a high Risk score means low
          concern). Floor {floor.toFixed(1)} marked on first five.
        </p>
      </div>

      <div className="divide-y divide-line rounded-panel border border-line bg-surface">
        {ORDERED_DIMENSIONS.map((dim) => {
          const item = scoreByDim.get(dim);
          if (!item) return null;

          const isExpanded = Boolean(expanded[dim]);
          const isWeakest = weakestDimension === dim;
          const weightVal = weights[dim] ?? 0;
          const showFloor = FLOOR_DIMENSIONS.has(dim);

          return (
            <div key={dim} data-testid={`dimension-row-${dim}`}>
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => toggle(dim)}
                className="grid w-full grid-cols-12 items-center gap-2 px-4 py-3 text-left transition-dossier hover:bg-bg/60"
              >
                <div className="col-span-5 flex items-center gap-2 sm:col-span-4">
                  {isExpanded ? (
                    <ChevronDown
                      size={16}
                      strokeWidth={1.5}
                      className="shrink-0 text-ink-muted"
                      aria-hidden="true"
                    />
                  ) : (
                    <ChevronRight
                      size={16}
                      strokeWidth={1.5}
                      className="shrink-0 text-ink-muted"
                      aria-hidden="true"
                    />
                  )}
                  <span className="text-14 font-medium text-ink">
                    {DIMENSION_LABELS[dim]}
                  </span>
                  {isWeakest && (
                    <span className="rounded-control border border-pivot px-1.5 py-0.5 font-mono text-12 text-pivot">
                      Weakest
                    </span>
                  )}
                </div>

                <div className="col-span-4 hidden sm:flex sm:items-center">
                  <SegmentedBar
                    score={item.score}
                    floor={floor}
                    showFloor={showFloor}
                    label={DIMENSION_LABELS[dim]}
                  />
                </div>

                <div className="col-span-7 flex items-center justify-end gap-4 font-mono text-13 tabular-nums sm:col-span-4">
                  <span className="font-medium text-ink">
                    {item.score.toFixed(1)}
                    <span className="text-ink-muted"> / 5</span>
                  </span>
                  <span className="text-ink-muted">
                    {Math.round(weightVal > 1 ? weightVal : weightVal * 100)}% wt
                  </span>
                  <span className="text-ink-muted">
                    {formatPercent(item.confidence)} conf
                  </span>
                </div>
              </button>

              {isExpanded && (
                <div className="space-y-4 border-t border-line bg-bg/50 px-4 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="measure space-y-1">
                      <span className="eyebrow block">Assessment</span>
                      <p className="text-14 text-ink">{item.reason}</p>
                    </div>
                    {renderChallenge && (
                      <div className="shrink-0">{renderChallenge(item)}</div>
                    )}
                  </div>

                  {Object.keys(item.features).length > 0 && (
                    <div>
                      <span className="eyebrow block">Computed features</span>
                      <dl className="mt-1.5 flex flex-wrap gap-3">
                        {Object.entries(item.features).map(([k, v]) => (
                          <div
                            key={k}
                            className="rounded-control border border-line bg-surface px-2.5 py-1 font-mono text-12"
                          >
                            <dt className="inline text-ink-muted">{k}: </dt>
                            <dd className="inline tabular-nums text-ink">
                              {String(v)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                  <div>
                    <span className="eyebrow block">Linked evidence</span>
                    {item.evidence_ids.length === 0 ? (
                      <p className="mt-1 text-12 text-ink-muted">
                        No evidence citations attached to this dimension.
                      </p>
                    ) : (
                      <ul className="mt-1.5 space-y-1.5">
                        {item.evidence_ids.map((eid) => {
                          const ev = evidenceMap[eid];
                          if (!ev) {
                            return (
                              <li
                                key={eid}
                                className="font-mono text-12 text-ink-muted"
                              >
                                {eid}
                              </li>
                            );
                          }
                          return (
                            <li
                              key={eid}
                              className="flex flex-wrap items-baseline justify-between gap-2 rounded-control border border-line bg-surface px-3 py-2"
                            >
                              <p className="measure text-13 text-ink">
                                &ldquo;{ev.quote}&rdquo;
                              </p>
                              <button
                                type="button"
                                onClick={() => onSelectEvidence?.(ev)}
                                className="shrink-0 font-mono text-12 text-accent underline"
                              >
                                {ev.source} ({eid})
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-4 border-t border-line pt-2 font-mono text-12 text-ink-muted">
                    <span>Rubric: {item.rubric_version}</span>
                    <span>Model: {item.model}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
