import type { DriftReport, TraceStep } from "../../api/types";

export const PROMETHEUS_METRICS_FIXTURE = `# HELP agentops_runs_total Total traced runs
# TYPE agentops_runs_total counter
agentops_runs_total 42
# HELP agentops_cost_per_verdict_usd Average cost per run
# TYPE agentops_cost_per_verdict_usd gauge
agentops_cost_per_verdict_usd 0.004200
agentops_cache_hits_total 19
agentops_fallbacks_total 2
agentops_blocked_injections_total 1
agentops_approvals_requested_total 3
agentops_agent_latency_ms{agent="kb_retriever",quantile="0.5"} 64
agentops_agent_latency_ms{agent="kb_retriever",quantile="0.95"} 148
agentops_agent_latency_ms{agent="niche_analyst",quantile="0.5"} 53
agentops_agent_latency_ms{agent="niche_analyst",quantile="0.95"} 112
agentops_agent_latency_ms{agent="validation_scorers",quantile="0.5"} 410
agentops_agent_latency_ms{agent="validation_scorers",quantile="0.95"} 790
agentops_agent_latency_ms{agent="verdict_engine",quantile="0.5"} 11
agentops_agent_latency_ms{agent="verdict_engine",quantile="0.95"} 19
`;

export const TRACE_TREE_FIXTURE: TraceStep[] = [
  {
    run_id: "run_worked_v1",
    step_id: 1,
    parent_step: null,
    agent: "critic_guard",
    kind: "decision",
    tool: "guard_input",
    input: { idea_title: "Deterministic PR Checklist", budget_limit_usd: 0.5 },
    output: { allowed: true, requires_approval: false },
    tokens_in: 120,
    tokens_out: 40,
    cost_usd: 0.0002,
    latency_ms: 18,
    retries: 0,
    model: "policy-guard-v1",
    cache_hit: false,
    error: null,
    ts: "2026-12-01T14:20:01Z",
  },
  {
    run_id: "run_worked_v1",
    step_id: 2,
    parent_step: 1,
    agent: "kb_retriever",
    kind: "tool_call",
    tool: "search_kb",
    input: { query: "PR checklist migration guard", top_k: 6 },
    output: { count: 6, distinct_platforms: 4 },
    tokens_in: 0,
    tokens_out: 0,
    cost_usd: 0.0,
    latency_ms: 64,
    retries: 0,
    model: null,
    cache_hit: true,
    error: null,
    ts: "2026-12-01T14:20:02Z",
  },
  {
    run_id: "run_worked_v1",
    step_id: 3,
    parent_step: 2,
    agent: "validation_scorers",
    kind: "llm_call",
    tool: "m10_score",
    input: { dimensions: 6, evidence_count: 6 },
    output: { mean_confidence: 0.77, fallbacks_used: 0 },
    tokens_in: 1120,
    tokens_out: 310,
    cost_usd: 0.0038,
    latency_ms: 410,
    retries: 0,
    model: "scorer-ensemble-v1",
    cache_hit: false,
    error: null,
    ts: "2026-12-01T14:20:04Z",
  },
  {
    run_id: "run_worked_v1",
    step_id: 4,
    parent_step: 3,
    agent: "scorer_competition",
    kind: "llm_call",
    tool: "score_dimension",
    input: { dimension: "competition", rubric_version: "r1" },
    output: { score: 2.0, confidence: 0.72 },
    tokens_in: 280,
    tokens_out: 75,
    cost_usd: 0.0009,
    latency_ms: 195,
    retries: 1,
    model: "scorer-comp-v1",
    cache_hit: false,
    error: null,
    ts: "2026-12-01T14:20:04Z",
  },
  {
    run_id: "run_worked_v1",
    step_id: 5,
    parent_step: 2,
    agent: "verdict_engine",
    kind: "decision",
    tool: "m11_verdict",
    input: { T_go: 70, T_no: 50, floor: 1.5 },
    output: { verdict: "GO", stability: "BORDERLINE", score: 70.5 },
    tokens_in: 0,
    tokens_out: 0,
    cost_usd: 0.0002,
    latency_ms: 11,
    retries: 0,
    model: null,
    cache_hit: false,
    error: null,
    ts: "2026-12-01T14:20:05Z",
  },
];

export const DRIFT_REPORT_FIXTURE: DriftReport = {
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
  notes: "GO share (26.2%) and KB freshness (1520 cards) remain within expected bounds.",
  is_mock: true,
};
