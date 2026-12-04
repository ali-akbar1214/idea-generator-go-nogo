import type { SseEvent } from "../../api/types";

export function buildValidateTimeline(
  runId: string,
  ideaId: string,
  mode: "normal" | "timeout" | "fallback" | "injection" = "normal",
): SseEvent[] {
  const ts = (sec: number) =>
    `2026-12-04T10:00:${String(sec).padStart(2, "0")}Z`;

  const events: SseEvent[] = [
    {
      id: `${runId}_e1`,
      run_id: runId,
      ts: ts(1),
      type: "agent_started",
      agent: "Intake",
      step_id: 1,
    },
    {
      id: `${runId}_e2`,
      run_id: runId,
      ts: ts(2),
      type: "tool_call",
      agent: "Intake",
      tool: "guard_input",
      summary: "Validated idea length and budget ceiling ($0.50)",
      latency_ms: 18,
      cache_hit: false,
    },
  ];

  if (mode === "injection") {
    events.push({
      id: `${runId}_e3`,
      run_id: runId,
      ts: ts(3),
      type: "injection_blocked",
      agent: "Intake",
      detail:
        "Prompt injection pattern detected in external quote; sanitized before scoring.",
    });
    events.push({
      id: `${runId}_e4`,
      run_id: runId,
      ts: ts(4),
      type: "failed",
      message: "Run halted by input guardrail after untrusted instruction block.",
      recoverable: false,
    });
    return events;
  }

  events.push(
    {
      id: `${runId}_e3`,
      run_id: runId,
      ts: ts(3),
      type: "agent_finished",
      agent: "Intake",
      step_id: 1,
    },
    {
      id: `${runId}_e4`,
      run_id: runId,
      ts: ts(4),
      type: "agent_started",
      agent: "Evidence",
      step_id: 2,
      parent_step: 1,
    },
  );

  if (mode === "timeout") {
    events.push({
      id: `${runId}_e5`,
      run_id: runId,
      ts: ts(5),
      type: "tool_call",
      agent: "Evidence",
      tool: "search_kb",
      summary: "KB vector search timed out after 2500 ms",
      latency_ms: 2504,
      cache_hit: false,
      error: "Upstream timeout (504)",
    });
    events.push({
      id: `${runId}_e6`,
      run_id: runId,
      ts: ts(6),
      type: "retry",
      agent: "Evidence",
      detail: "Retrying search_kb with cached snapshot index (attempt 2 of 3)",
    });
  }

  events.push(
    {
      id: `${runId}_e7`,
      run_id: runId,
      ts: ts(7),
      type: "tool_call",
      agent: "Evidence",
      tool: "search_kb",
      summary: "Retrieved 6 evidence items across 4 platforms",
      latency_ms: 64,
      cache_hit: mode === "timeout",
    },
    {
      id: `${runId}_e8`,
      run_id: runId,
      ts: ts(8),
      type: "agent_finished",
      agent: "Evidence",
      step_id: 2,
    },
    {
      id: `${runId}_e9`,
      run_id: runId,
      ts: ts(9),
      type: "agent_started",
      agent: "Scorers",
      step_id: 3,
      parent_step: 2,
    },
  );

  if (mode === "fallback") {
    events.push({
      id: `${runId}_e10`,
      run_id: runId,
      ts: ts(10),
      type: "fallback",
      agent: "Scorers",
      detail:
        "Primary scorer returned malformed JSON for competition; switched to deterministic fallback rubric.",
    });
  }

  events.push(
    {
      id: `${runId}_e11`,
      run_id: runId,
      ts: ts(11),
      type: "spend",
      tokens_in: 1420,
      tokens_out: 410,
      cost_usd: 0.0042,
      budget_usd: 0.5,
    },
    {
      id: `${runId}_e12`,
      run_id: runId,
      ts: ts(12),
      type: "agent_finished",
      agent: "Scorers",
      step_id: 3,
    },
    {
      id: `${runId}_e13`,
      run_id: runId,
      ts: ts(13),
      type: "agent_started",
      agent: "Verdict",
      step_id: 4,
    },
    {
      id: `${runId}_e14`,
      run_id: runId,
      ts: ts(14),
      type: "tool_call",
      agent: "Verdict",
      tool: "m11_verdict",
      summary: "Computed deterministic gates, weighted score, and 20 sensitivity perturbations",
      latency_ms: 11,
      cache_hit: false,
    },
    {
      id: `${runId}_e15`,
      run_id: runId,
      ts: ts(15),
      type: "agent_finished",
      agent: "Verdict",
      step_id: 4,
    },
    {
      id: `${runId}_e16`,
      run_id: runId,
      ts: ts(16),
      type: "completed",
      result_ref: ideaId,
    },
  );

  return events;
}

export function buildDiscoverTimeline(runId: string): SseEvent[] {
  const ts = (sec: number) =>
    `2026-12-04T11:00:${String(sec).padStart(2, "0")}Z`;
  return [
    {
      id: `${runId}_d1`,
      run_id: runId,
      ts: ts(1),
      type: "agent_started",
      agent: "Niches",
      step_id: 1,
    },
    {
      id: `${runId}_d2`,
      run_id: runId,
      ts: ts(2),
      type: "tool_call",
      agent: "Niches",
      tool: "analyze_niches",
      summary: "Clustered 200 KB cards into 5 candidate problem niches",
      latency_ms: 53,
      cache_hit: true,
    },
    {
      id: `${runId}_d3`,
      run_id: runId,
      ts: ts(3),
      type: "agent_started",
      agent: "Ideator",
      step_id: 2,
      debate_round: 1,
    },
    {
      id: `${runId}_d4`,
      run_id: runId,
      ts: ts(4),
      type: "agent_started",
      agent: "Skeptic",
      step_id: 3,
      debate_round: 2,
    },
    {
      id: `${runId}_d5`,
      run_id: runId,
      ts: ts(5),
      type: "agent_started",
      agent: "Critic",
      step_id: 4,
      debate_round: 3,
    },
    {
      id: `${runId}_d6`,
      run_id: runId,
      ts: ts(6),
      type: "spend",
      tokens_in: 2150,
      tokens_out: 680,
      cost_usd: 0.0068,
      budget_usd: 0.5,
    },
    {
      id: `${runId}_d7`,
      run_id: runId,
      ts: ts(7),
      type: "completed",
      result_ref: runId,
    },
  ];
}
