import { describe, expect, it } from "vitest";
import { PROMETHEUS_METRICS_FIXTURE } from "../../mocks/fixtures/ops";
import { parseMetricsPayload } from "../metricsAdapter";

describe("parseMetricsPayload", () => {
  it("parses Prometheus exposition text including agent latency quantiles", () => {
    const snapshot = parseMetricsPayload(
      "text/plain; version=0.0.4",
      PROMETHEUS_METRICS_FIXTURE,
    );

    expect(snapshot.total_runs).toBe(42);
    expect(snapshot.cost_per_verdict_usd).toBeCloseTo(0.0042, 6);
    expect(snapshot.cache_hits).toBe(19);
    expect(snapshot.cache_hit_rate).toBeCloseTo(19 / 42, 4);
    expect(snapshot.fallbacks).toBe(2);
    expect(snapshot.approvals).toBe(3);
    expect(snapshot.blocked_injections).toBe(1);
    expect(snapshot.agent_latencies_ms).toEqual(
      expect.arrayContaining([
        { agent: "kb_retriever", p50_ms: 64, p95_ms: 148 },
        { agent: "verdict_engine", p50_ms: 11, p95_ms: 19 },
      ]),
    );
  });

  it("parses JSON metrics responses cleanly", () => {
    const jsonBody = JSON.stringify({
      total_runs: 10,
      cost_per_verdict_usd: 0.01,
      cache_hits: 5,
      cache_hit_rate: 0.5,
      fallbacks: 0,
      approvals: 1,
      blocked_injections: 0,
      agent_latencies_ms: [{ agent: "scorer", p50_ms: 210, p95_ms: 390 }],
    });

    const snapshot = parseMetricsPayload("application/json", jsonBody);
    expect(snapshot.total_runs).toBe(10);
    expect(snapshot.cache_hit_rate).toBe(0.5);
    expect(snapshot.agent_latencies_ms[0]?.agent).toBe("scorer");
  });
});
