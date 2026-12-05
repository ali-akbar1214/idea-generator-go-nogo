import { useQuery } from "@tanstack/react-query";
import { getDriftReport } from "../../api/endpoints";
import { NotFoundError } from "../../api/errors";
import type { DriftReport } from "../../api/types";
import { HorizontalBarChart } from "../../components/ops/HorizontalBarChart";
import { ErrorBanner } from "../../components/ui/ErrorBanner";
import { DossierSkeleton } from "../../components/ui/Skeleton";
import { formatDateShort } from "../../lib/format";

const FALLBACK_MOCK_DRIFT: DriftReport = {
  total_cards: 1520,
  latest_fetched_at: "2026-12-03T22:15:00Z",
  niche_counts: {
    "developer-tools": 460,
    "academic-workflows": 340,
    "local-first-apps": 290,
    "data-engineering": 240,
    "civic-accessibility": 190,
  },
  verdict_distribution: {
    GO: 11,
    PIVOT: 17,
    "NO-GO": 9,
    INSUFFICIENT_EVIDENCE: 5,
  },
  drift_detected: false,
  notes: "Sample drift baseline (gateway /drift endpoint not present).",
  is_mock: true,
};

export function DriftReportPanel() {
  const driftQuery = useQuery({
    queryKey: ["opsDrift"],
    queryFn: async () => {
      try {
        return await getDriftReport();
      } catch (err) {
        if (err instanceof NotFoundError) {
          return FALLBACK_MOCK_DRIFT;
        }
        throw err;
      }
    },
  });

  if (driftQuery.isLoading) {
    return <DossierSkeleton />;
  }

  if (driftQuery.isError) {
    return (
      <ErrorBanner
        title="Could not load drift report"
        message={
          driftQuery.error instanceof Error
            ? driftQuery.error.message
            : "Drift endpoint unavailable."
        }
        onRetry={() => void driftQuery.refetch()}
      />
    );
  }

  const report = driftQuery.data;
  if (!report) return null;

  const isMocked =
    Boolean(report.is_mock) ||
    (typeof window !== "undefined" && window.__MSW_ACTIVE__ === true);

  return (
    <div className="space-y-6">
      {isMocked && (
        <div
          role="status"
          className="rounded-panel border border-pivot bg-surface px-4 py-2.5 text-13 text-ink"
        >
          <strong>Mocked drift data:</strong> gateway does not expose a live
          <span className="mx-1 font-mono">/drift</span> endpoint yet; values
          below reflect a static baseline fixture.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-panel border border-line bg-surface p-4">
          <span className="eyebrow block">KB cards indexed</span>
          <p className="mt-1 font-mono text-20 font-medium tabular-nums text-ink">
            {report.total_cards.toLocaleString()}
          </p>
        </div>
        <div className="rounded-panel border border-line bg-surface p-4">
          <span className="eyebrow block">Latest data freshness</span>
          <p className="mt-1 font-mono text-16 tabular-nums text-ink">
            {report.latest_fetched_at
              ? formatDateShort(report.latest_fetched_at)
              : "Unknown"}
          </p>
        </div>
        <div className="rounded-panel border border-line bg-surface p-4">
          <span className="eyebrow block">Distribution status</span>
          <p
            className={`mt-1 text-14 font-medium ${
              report.drift_detected ? "text-nogo" : "text-go"
            }`}
          >
            {report.drift_detected ? "Drift detected" : "Within bounds"}
          </p>
          <p className="mt-0.5 text-12 text-ink-muted">{report.notes}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="space-y-3 rounded-panel border border-line bg-surface p-5">
          <h2 className="eyebrow">Niche coverage</h2>
          <HorizontalBarChart
            title="Indexed cards per niche"
            items={Object.entries(report.niche_counts).map(([k, v]) => ({
              label: k,
              value: v,
              displayValue: String(v),
            }))}
          />
        </section>

        <section className="space-y-3 rounded-panel border border-line bg-surface p-5">
          <h2 className="eyebrow">Verdict distribution shift</h2>
          <HorizontalBarChart
            title="Verdict count distribution"
            items={Object.entries(report.verdict_distribution).map(
              ([k, v]) => ({
                label: k,
                value: v,
                displayValue: String(v),
              }),
            )}
          />
        </section>
      </div>
    </div>
  );
}
