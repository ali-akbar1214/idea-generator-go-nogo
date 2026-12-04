import { z } from "zod";

export const DimensionSchema = z.enum([
  "demand_pain",
  "competition",
  "differentiation",
  "feasibility",
  "risk",
  "learning",
]);

export const ComputeTierSchema = z.enum(["laptop", "free_gpu", "paid"]);
export const GoalSchema = z.enum(["startup", "portfolio", "course_project"]);

export const ProfileSchema = z.object({
  user_id: z.string(),
  skills: z.array(z.string()),
  hours_per_week: z.number().positive().max(168),
  weeks_available: z.number().positive().max(104),
  team_size: z.number().int().min(1).max(20),
  compute: ComputeTierSchema,
  goal: GoalSchema,
  interests: z.array(z.string()),
});

export const ProfileUpdateSchema = ProfileSchema.omit({ user_id: true });

export const ProfileResponseSchema = z.object({
  profile: ProfileSchema,
  profile_version: z.number().int().optional(),
  is_new: z.boolean().optional(),
});

export const AuthSessionSchema = z.object({
  user_id: z.string(),
  email: z.string().email().optional(),
  is_new: z.boolean().optional(),
});

export const EvidenceSchema = z.object({
  evidence_id: z.string(),
  card_id: z.string(),
  quote: z.string(),
  source: z.string(),
  url: z.string(),
  retrieved_at: z.string(),
});

export const DimensionScoreSchema = z.object({
  dimension: DimensionSchema,
  score: z.number().min(0).max(5),
  confidence: z.number().min(0).max(1),
  evidence_ids: z.array(z.string()),
  features: z.record(z.union([z.number(), z.string(), z.boolean()])),
  reason: z.string(),
  rubric_version: z.string(),
  model: z.string(),
});

export const VerdictLabelSchema = z.enum([
  "GO",
  "PIVOT",
  "NO-GO",
  "INSUFFICIENT_EVIDENCE",
]);

export const StabilitySchema = z.enum(["STABLE", "BORDERLINE"]);

export const WhatIfSuggestionSchema = z.object({
  id: z.string().optional(),
  change: z.string(),
  dimension: DimensionSchema.optional(),
  target_score: z.number().optional(),
  new_score: z.number(),
  new_verdict: z.string(),
});

export const SensitivitySchema = z.object({
  runs: z.number().int().nonnegative(),
  flipped: z.number().int().nonnegative(),
  note: z.string().optional(),
});

export const VerdictSchema = z.object({
  idea_id: z.string(),
  idea_title: z.string().optional(),
  version: z.number().int().min(1),
  run_id: z.string(),
  verdict: VerdictLabelSchema,
  stability: StabilitySchema.optional(),
  score: z.number().optional(),
  confidence: z.number().min(0).max(1).optional(),
  reason: z.string().optional(),
  gates: z.record(z.string()),
  gate_reasons: z.record(z.string()).optional(),
  gate_details: z.record(z.string()).optional(),
  weights: z.record(DimensionSchema, z.number()),
  thresholds: z.object({
    T_go: z.number(),
    T_no: z.number(),
    floor: z.number(),
  }),
  scores: z.array(DimensionScoreSchema).optional(),
  weakest_dimension: DimensionSchema.optional(),
  what_would_make_go: z.array(WhatIfSuggestionSchema).default([]),
  sensitivity: SensitivitySchema.optional(),
  versions: z.object({
    engine: z.string(),
    rubrics: z.string(),
    profile_weights: z.string(),
  }),
  evidence: z.record(EvidenceSchema).optional(),
  reasons: z.array(z.string()).optional(),
  missing: z.array(z.string()).optional(),
  cache_hit: z.boolean().optional(),
  origin: z.enum(["own", "generated"]).optional(),
  created_at: z.string().optional(),
});

export const QuestionPayloadSchema = z.object({
  question_id: z.string(),
  text: z.string(),
  why_it_matters: z.string(),
  input_type: z.enum(["text", "select", "choice"]).default("text"),
  options: z.array(z.string()).optional(),
});

export const ApprovalPayloadSchema = z.object({
  approval_id: z.string(),
  action: z.string(),
  estimated_cost_usd: z.number(),
  spent_usd: z.number(),
  budget_usd: z.number(),
});

export const DefeatedIdeaSchema = z.object({
  idea_id: z.string(),
  title: z.string(),
  objection: z.string(),
  round: z.number().int().optional(),
  evidence_ids: z.array(z.string()).default([]),
  evidence: z.record(EvidenceSchema).optional(),
});

export const TraceStepSchema = z.object({
  run_id: z.string(),
  step_id: z.union([z.number(), z.string()]),
  parent_step: z.union([z.number(), z.string()]).nullable().optional(),
  agent: z.string(),
  kind: z.enum(["tool_call", "llm_call", "decision", "agent_step"]).default("tool_call"),
  tool: z.string().nullable().optional(),
  input: z.unknown().optional(),
  output: z.unknown().optional(),
  tokens_in: z.number().nonnegative().default(0),
  tokens_out: z.number().nonnegative().default(0),
  cost_usd: z.number().nonnegative().default(0),
  latency_ms: z.number().nonnegative().default(0),
  retries: z.number().int().nonnegative().default(0),
  model: z.string().nullable().optional(),
  cache_hit: z.boolean().default(false),
  error: z.string().nullable().optional(),
  ts: z.string(),
});

export const RunStatusSchema = z.enum([
  "running",
  "awaiting_question",
  "awaiting_approval",
  "completed",
  "blocked",
  "failed",
]);

export const RunStateSchema = z.object({
  run_id: z.string(),
  workflow: z.enum(["discover", "validate"]),
  status: RunStatusSchema,
  message: z.string().default(""),
  verdicts: z.array(VerdictSchema).default([]),
  defeated_ideas: z.array(DefeatedIdeaSchema).default([]),
  traces: z.array(TraceStepSchema).default([]),
  cost_usd: z.number().nonnegative().default(0),
  budget_usd: z.number().positive().default(0.5),
  tokens_in: z.number().nonnegative().default(0),
  tokens_out: z.number().nonnegative().default(0),
  elapsed_ms: z.number().nonnegative().optional(),
  debate_round: z.number().int().optional(),
  debate_max_rounds: z.number().int().optional(),
  pending_question: QuestionPayloadSchema.nullable().optional(),
  pending_approval: ApprovalPayloadSchema.nullable().optional(),
  result_ref: z.string().optional(),
});

const BaseSseFields = {
  id: z.string(),
  run_id: z.string(),
  ts: z.string(),
};

export const SseEventSchema = z.discriminatedUnion("type", [
  z.object({
    ...BaseSseFields,
    type: z.literal("agent_started"),
    agent: z.string(),
    step_id: z.union([z.number(), z.string()]),
    parent_step: z.union([z.number(), z.string()]).nullable().optional(),
    debate_round: z.number().int().optional(),
  }),
  z.object({
    ...BaseSseFields,
    type: z.literal("agent_finished"),
    agent: z.string(),
    step_id: z.union([z.number(), z.string()]),
    parent_step: z.union([z.number(), z.string()]).nullable().optional(),
  }),
  z.object({
    ...BaseSseFields,
    type: z.literal("tool_call"),
    agent: z.string(),
    tool: z.string(),
    summary: z.string(),
    latency_ms: z.number(),
    cache_hit: z.boolean().default(false),
    error: z.string().nullable().optional(),
  }),
  z.object({
    ...BaseSseFields,
    type: z.literal("spend"),
    tokens_in: z.number(),
    tokens_out: z.number(),
    cost_usd: z.number(),
    budget_usd: z.number(),
  }),
  z.object({
    ...BaseSseFields,
    type: z.literal("question"),
    ...QuestionPayloadSchema.shape,
  }),
  z.object({
    ...BaseSseFields,
    type: z.literal("approval_required"),
    ...ApprovalPayloadSchema.shape,
  }),
  z.object({
    ...BaseSseFields,
    type: z.literal("retry"),
    agent: z.string(),
    detail: z.string(),
  }),
  z.object({
    ...BaseSseFields,
    type: z.literal("fallback"),
    agent: z.string(),
    detail: z.string(),
  }),
  z.object({
    ...BaseSseFields,
    type: z.literal("injection_blocked"),
    agent: z.string(),
    detail: z.string(),
  }),
  z.object({
    ...BaseSseFields,
    type: z.literal("completed"),
    result_ref: z.string(),
  }),
  z.object({
    ...BaseSseFields,
    type: z.literal("failed"),
    message: z.string(),
    recoverable: z.boolean().default(false),
  }),
]);

export const ChallengeResponseSchema = z.object({
  claim_id: z.string(),
  dimension: DimensionSchema,
  status: z.enum(["upheld", "removed"]),
  reason: z.string(),
  evidence: z.array(EvidenceSchema).default([]),
  score_delta: z.number().optional(),
  confidence_delta: z.number().optional(),
  updated_verdict: VerdictSchema.optional(),
});

export const IdeaSummarySchema = z.object({
  idea_id: z.string(),
  title: z.string(),
  origin: z.enum(["own", "generated"]).default("own"),
  latest_verdict: VerdictLabelSchema,
  stability: StabilitySchema.optional(),
  score: z.number().optional(),
  thresholds: z
    .object({
      T_go: z.number(),
      T_no: z.number(),
      floor: z.number(),
    })
    .optional(),
  versions_count: z.number().int().min(1),
  latest_version: z.number().int().min(1),
  updated_at: z.string(),
});

export const CompareResponseSchema = z.object({
  idea_a: VerdictSchema,
  idea_b: VerdictSchema,
});

export const MetricsSnapshotSchema = z.object({
  total_runs: z.number().nonnegative(),
  cost_per_verdict_usd: z.number().nonnegative(),
  cache_hits: z.number().nonnegative(),
  cache_hit_rate: z.number().min(0).max(1),
  fallbacks: z.number().nonnegative(),
  approvals: z.number().nonnegative(),
  blocked_injections: z.number().nonnegative(),
  agent_latencies_ms: z
    .array(
      z.object({
        agent: z.string(),
        p50_ms: z.number().nonnegative(),
        p95_ms: z.number().nonnegative(),
      }),
    )
    .default([]),
});

export const DriftReportSchema = z.object({
  total_cards: z.number().int().nonnegative(),
  latest_fetched_at: z.string().nullable(),
  niche_counts: z.record(z.number()),
  verdict_distribution: z.record(z.number()),
  drift_detected: z.boolean(),
  notes: z.string(),
  is_mock: z.boolean().optional(),
});
