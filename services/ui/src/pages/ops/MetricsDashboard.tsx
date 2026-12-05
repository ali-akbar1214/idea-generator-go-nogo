import { useQuery } from "@tanstack/react-query";
import { getMetrics } from "../../api/endpoints";
import { HorizontalBarChart } from "../../components/ops/HorizontalBarChart";
import { ErrorBanner } from "../../components/ui/ErrorBanner";
import { DossierSkeleton } from "../../components/ui/Skeleton";
import {
  formatCurrencyUsd,
  formatLatencyMs,
  formatPercent,
} from "../../lib/format";

export function MetricsDashboard() {
  const metricsQuery = useQuery({
    queryKey: ["opsMetrics"],
    queryFn: getMetrics,
  });

  if (metricsQuery.isLoading) {
    return <DossierSkeleton />;
  }

  if (metricsQuery.isError) {
    return (
      <ErrorBanner
        title="Could not load metrics"
        message={
          metricsQuery.error instanceof Error
            ? metricsQuery.error.message
            : "Metrics endpoint unavailable."
        }
        onRetry={() => void metricsQuery.refetch()}
      />
    );
  }

  const m = metricsQuery.data;
  if (!m) return null;

  const statCards = [
    {
      label: "Cost per verdict",
      value: formatCurrencyUsd(m.cost_per_verdict_usd),
    },
    { label: "Total runs", value: String(m.total_runs) },
    {
      label: "Cache hit rate",
      value: `${formatPercent(m.cache_hit_rate)} (${m.cache_hits})`,
    },
    { label: "Fallbacks", value: String(m.fallbacks) },
    { label: "Approvals requested", value: String(m.approvals) },
    { label: "Blocked injections", value: String(m.blocked_injections) },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="rounded-panel border border-line bg-surface p-4"
          >
            <span className="eyebrow block">{card.label}</span>
            <p className="mt-1.5 font-mono text-20 font-medium tabular-nums text-ink">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      <section className="space-y-3 rounded-panel border border-line bg-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
          <h2 className="eyebrow">Latency per agent (p50)</h2>
          <span className="font-mono text-12 text-ink-muted">
            Source: /metrics
          </span>
        </div>
        {m.agent_latencies_ms.length > 0 ? (
          <HorizontalBarChart
            title="Agent p50 latency in milliseconds"
            items={m.agent_latencies_ms.map((a) => ({
              label: a.agent,
              value: a.p50_ms,
              displayValue: formatLatencyMs(a.p50_ms),
            }))}
          />
        ) : (
          <p className="text-13 text-ink-muted">
            No per-agent latency histograms published in /metrics yet.
          </p>
        )}
      </section>
    </div>
  );
}
