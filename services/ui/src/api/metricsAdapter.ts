import { SchemaMismatchError } from "./errors";
import { MetricsSnapshotSchema } from "./schemas";
import type { MetricsSnapshot } from "./types";

interface ParsedSample {
  name: string;
  labels: Record<string, string>;
  value: number;
}

function parseLabels(rawLabels: string): Record<string, string> {
  const labels: Record<string, string> = {};
  const regex = /([a-zA-Z_][a-zA-Z0-9_]*)="([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(rawLabels)) !== null) {
    const key = match[1];
    const val = match[2];
    if (key !== undefined && val !== undefined) {
      labels[key] = val;
    }
  }
  return labels;
}

function parsePrometheusText(raw: string): ParsedSample[] {
  const samples: ParsedSample[] = [];
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const match = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{([^}]*)\})?\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|NaN|Inf|-Inf)(?:\s+\d+)?$/.exec(
      trimmed,
    );
    if (!match) continue;

    const name = match[1];
    const rawLabels = match[2] ?? "";
    const valStr = match[3];
    if (!name || !valStr) continue;

    const value = Number(valStr);
    if (!Number.isFinite(value)) continue;

    samples.push({
      name,
      labels: rawLabels ? parseLabels(rawLabels) : {},
      value,
    });
  }

  return samples;
}

export function parseMetricsPayload(
  contentType: string,
  rawBody: string,
): MetricsSnapshot {
  const looksJson =
    contentType.includes("application/json") || rawBody.trim().startsWith("{");

  if (looksJson) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawBody);
    } catch {
      throw new SchemaMismatchError("Metrics JSON payload could not be parsed.");
    }
    const result = MetricsSnapshotSchema.safeParse(parsedJson);
    if (!result.success) {
      throw new SchemaMismatchError("Metrics JSON payload did not match schema.");
    }
    return result.data;
  }

  const samples = parsePrometheusText(rawBody);
  const scalar = (name: string, fallback = 0): number => {
    const found = samples.find((s) => s.name === name);
    return found ? found.value : fallback;
  };

  const totalRuns = scalar("agentops_runs_total", 0);
  const costPerVerdict = scalar("agentops_cost_per_verdict_usd", 0);
  const cacheHits = scalar("agentops_cache_hits_total", 0);
  const explicitRate = samples.find(
    (s) => s.name === "agentops_cache_hit_rate",
  )?.value;
  const cacheHitRate =
    explicitRate !== undefined
      ? Math.min(1, Math.max(0, explicitRate))
      : totalRuns > 0
        ? Math.min(1, cacheHits / totalRuns)
        : 0;

  const fallbacks = scalar("agentops_fallbacks_total", 0);
  const approvals = scalar("agentops_approvals_requested_total", 0);
  const blockedInjections = scalar("agentops_blocked_injections_total", 0);

  const latencyByAgent = new Map<string, { p50_ms: number; p95_ms: number }>();
  for (const s of samples) {
    if (
      s.name === "agentops_agent_latency_ms" ||
      s.name === "agent_latency_ms"
    ) {
      const agent = s.labels.agent;
      if (!agent) continue;
      const entry = latencyByAgent.get(agent) ?? { p50_ms: 0, p95_ms: 0 };
      const q = s.labels.quantile;
      if (q === "0.95" || s.labels.stat === "p95") {
        entry.p95_ms = s.value;
      } else {
        entry.p50_ms = s.value;
        if (entry.p95_ms === 0) {
          entry.p95_ms = s.value;
        }
      }
      latencyByAgent.set(agent, entry);
    }
  }

  const candidate: MetricsSnapshot = {
    total_runs: totalRuns,
    cost_per_verdict_usd: costPerVerdict,
    cache_hits: cacheHits,
    cache_hit_rate: cacheHitRate,
    fallbacks,
    approvals,
    blocked_injections: blockedInjections,
    agent_latencies_ms: Array.from(latencyByAgent.entries()).map(
      ([agent, vals]) => ({
        agent,
        p50_ms: vals.p50_ms,
        p95_ms: vals.p95_ms,
      }),
    ),
  };

  const validated = MetricsSnapshotSchema.safeParse(candidate);
  if (!validated.success) {
    throw new SchemaMismatchError("Parsed metrics failed schema validation.");
  }
  return validated.data;
}
