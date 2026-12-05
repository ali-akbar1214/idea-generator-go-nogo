import type { Evidence, Verdict } from "../../api/types";
import { Button } from "../ui/Button";
import { EvidenceList } from "./EvidenceDrawer";
import { VERDICT_DISPLAY_TEXT, VerdictMark } from "./VerdictMark";

interface InsufficientEvidenceViewProps {
  verdict: Verdict;
  onRefineIdea: () => void;
  onRequestDeeperSearch: () => void;
  isRequestingDeeperSearch?: boolean;
  onInspectEvidence?: (ev: Evidence) => void;
}

export function InsufficientEvidenceView({
  verdict,
  onRefineIdea,
  onRequestDeeperSearch,
  isRequestingDeeperSearch = false,
  onInspectEvidence,
}: InsufficientEvidenceViewProps) {
  const evidenceItems = Object.values(verdict.evidence ?? {});
  const missingItems =
    verdict.missing && verdict.missing.length > 0
      ? verdict.missing
      : verdict.reasons && verdict.reasons.length > 0
        ? verdict.reasons
        : [
            verdict.reason ??
              "Retrieved evidence did not meet the minimum threshold for a reliable verdict.",
          ];

  return (
    <div
      className="space-y-8"
      data-testid="insufficient-evidence-view"
    >
      <section className="rounded-panel border border-line bg-surface p-6">
        <div className="flex flex-wrap items-center gap-4">
          <VerdictMark verdict="INSUFFICIENT_EVIDENCE" size={28} />
          <h2 className="font-serif text-56 leading-none text-insufficient">
            {VERDICT_DISPLAY_TEXT.INSUFFICIENT_EVIDENCE}
          </h2>
        </div>

        <p className="measure mt-4 text-16 text-ink">
          {verdict.reason ??
            "The system abstained from issuing a GO, PIVOT, or NO-GO verdict because evidence requirements were not met."}
        </p>

        {verdict.confidence !== undefined && (
          <p className="mt-2 font-mono text-13 tabular-nums text-ink-muted">
            Observed confidence: {verdict.confidence.toFixed(2)} (minimum 0.50
            required for scoring)
          </p>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="eyebrow">What was missing</h3>
        <ul className="space-y-2 rounded-panel border border-line bg-surface p-5">
          {missingItems.map((item, index) => (
            <li
              key={index}
              className="flex items-start gap-2.5 text-14 text-ink"
            >
              <span
                aria-hidden="true"
                className="mt-2 h-1.5 w-1.5 shrink-0 bg-insufficient"
              />
              <span className="measure">{item}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h3 className="eyebrow">
          What was found ({evidenceItems.length} record
          {evidenceItems.length === 1 ? "" : "s"})
        </h3>
        <EvidenceList
          evidence={evidenceItems}
          onInspect={onInspectEvidence}
        />
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-panel border border-line bg-surface p-5">
        <p className="measure text-14 text-ink-muted">
          Narrow the problem statement or authorize a broader multi-platform
          search before re-scoring.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="secondary" onClick={onRefineIdea}>
            Refine idea
          </Button>
          <Button
            type="button"
            variant="primary"
            loading={isRequestingDeeperSearch}
            loadingLabel="Starting deeper search..."
            onClick={onRequestDeeperSearch}
          >
            Request deeper search
          </Button>
        </div>
      </section>
    </div>
  );
}
