import type { z } from "zod";
import type {
  ApprovalPayloadSchema,
  AuthSessionSchema,
  ChallengeResponseSchema,
  CompareResponseSchema,
  ComputeTierSchema,
  DefeatedIdeaSchema,
  DimensionSchema,
  DimensionScoreSchema,
  DriftReportSchema,
  EvidenceSchema,
  GoalSchema,
  IdeaSummarySchema,
  MetricsSnapshotSchema,
  ProfileResponseSchema,
  ProfileSchema,
  ProfileUpdateSchema,
  QuestionPayloadSchema,
  RunStateSchema,
  RunStatusSchema,
  SensitivitySchema,
  SseEventSchema,
  StabilitySchema,
  TraceStepSchema,
  VerdictLabelSchema,
  VerdictSchema,
  WhatIfSuggestionSchema,
} from "./schemas";

export type Dimension = z.infer<typeof DimensionSchema>;
export type ComputeTier = z.infer<typeof ComputeTierSchema>;
export type Goal = z.infer<typeof GoalSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
export type ProfileUpdate = z.infer<typeof ProfileUpdateSchema>;
export type ProfileResponse = z.infer<typeof ProfileResponseSchema>;
export type AuthSession = z.infer<typeof AuthSessionSchema>;
export type Evidence = z.infer<typeof EvidenceSchema>;
export type DimensionScore = z.infer<typeof DimensionScoreSchema>;
export type VerdictLabel = z.infer<typeof VerdictLabelSchema>;
export type Stability = z.infer<typeof StabilitySchema>;
export type WhatIfSuggestion = z.infer<typeof WhatIfSuggestionSchema>;
export type Sensitivity = z.infer<typeof SensitivitySchema>;
export type Verdict = z.infer<typeof VerdictSchema>;
export type QuestionPayload = z.infer<typeof QuestionPayloadSchema>;
export type ApprovalPayload = z.infer<typeof ApprovalPayloadSchema>;
export type DefeatedIdea = z.infer<typeof DefeatedIdeaSchema>;
export type TraceStep = z.infer<typeof TraceStepSchema>;
export type RunStatus = z.infer<typeof RunStatusSchema>;
export type RunState = z.infer<typeof RunStateSchema>;
export type SseEvent = z.infer<typeof SseEventSchema>;
export type ChallengeResponse = z.infer<typeof ChallengeResponseSchema>;
export type IdeaSummary = z.infer<typeof IdeaSummarySchema>;
export type CompareResponse = z.infer<typeof CompareResponseSchema>;
export type MetricsSnapshot = z.infer<typeof MetricsSnapshotSchema>;
export type DriftReport = z.infer<typeof DriftReportSchema>;
