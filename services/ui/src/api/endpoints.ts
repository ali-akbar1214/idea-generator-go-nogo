import { z } from "zod";
import { apiFetch, apiFetchText } from "./client";
import { parseMetricsPayload } from "./metricsAdapter";
import {
  AuthSessionSchema,
  ChallengeResponseSchema,
  CompareResponseSchema,
  DriftReportSchema,
  IdeaSummarySchema,
  ProfileResponseSchema,
  RunStateSchema,
  TraceStepSchema,
  VerdictSchema,
} from "./schemas";
import type {
  AuthSession,
  ChallengeResponse,
  CompareResponse,
  Dimension,
  DriftReport,
  IdeaSummary,
  MetricsSnapshot,
  ProfileResponse,
  ProfileUpdate,
  RunState,
  TraceStep,
  Verdict,
} from "./types";

export interface AuthCredentials {
  email: string;
  password: string;
}

export async function registerUser(
  creds: AuthCredentials,
): Promise<AuthSession> {
  return apiFetch("/auth/register", AuthSessionSchema, {
    method: "POST",
    body: creds,
    skipAuthRedirect: true,
  });
}

export async function loginUser(creds: AuthCredentials): Promise<AuthSession> {
  return apiFetch("/auth/login", AuthSessionSchema, {
    method: "POST",
    body: creds,
    skipAuthRedirect: true,
  });
}

export async function logoutUser(): Promise<void> {
  await apiFetch("/auth/logout", z.unknown(), {
    method: "POST",
    skipAuthRedirect: true,
  }).catch(() => undefined);
}

export async function getProfile(): Promise<ProfileResponse> {
  return apiFetch("/profile", ProfileResponseSchema);
}

export async function putProfile(
  profile: ProfileUpdate & { user_id?: string },
): Promise<ProfileResponse> {
  return apiFetch("/profile", ProfileResponseSchema, {
    method: "PUT",
    body: profile,
  });
}

export interface DiscoverPayload {
  niche_wish?: string | null;
  profile: ProfileUpdate & { user_id: string };
  budget_limit_usd?: number;
}

export async function startDiscover(payload: DiscoverPayload): Promise<RunState> {
  return apiFetch("/discover", RunStateSchema, {
    method: "POST",
    body: payload,
  });
}

export interface ValidatePayload {
  idea_id?: string;
  idea_title?: string;
  idea_summary: string;
  estimated_hours?: number;
  profile: ProfileUpdate & { user_id: string };
  budget_limit_usd?: number;
  deeper_search?: boolean;
}

export async function startValidate(payload: ValidatePayload): Promise<RunState> {
  return apiFetch("/validate", RunStateSchema, {
    method: "POST",
    body: payload,
  });
}

export async function getRun(runId: string): Promise<RunState> {
  return apiFetch(`/runs/${encodeURIComponent(runId)}`, RunStateSchema);
}

export async function answerRunQuestion(
  runId: string,
  payload: { question_id: string; answer: string },
): Promise<RunState> {
  return apiFetch(
    `/runs/${encodeURIComponent(runId)}/answer`,
    RunStateSchema,
    {
      method: "POST",
      body: payload,
    },
  );
}

export async function approveRunAction(
  runId: string,
  payload: { approval_id: string; approved: boolean },
): Promise<RunState> {
  return apiFetch(
    `/runs/${encodeURIComponent(runId)}/approve`,
    RunStateSchema,
    {
      method: "POST",
      body: payload,
    },
  );
}

export async function challengeIdeaClaim(
  ideaId: string,
  payload: { claim_id: string; dimension: Dimension; claim_text?: string },
): Promise<ChallengeResponse> {
  return apiFetch(
    `/ideas/${encodeURIComponent(ideaId)}/challenge`,
    ChallengeResponseSchema,
    {
      method: "POST",
      body: payload,
    },
  );
}

export async function applyWhatIf(
  ideaId: string,
  payload: {
    suggestion_id?: string;
    change: string;
    overrides?: Partial<Record<Dimension, number>>;
  },
): Promise<Verdict> {
  return apiFetch(
    `/ideas/${encodeURIComponent(ideaId)}/whatif`,
    VerdictSchema,
    {
      method: "POST",
      body: payload,
    },
  );
}

export async function listIdeas(): Promise<IdeaSummary[]> {
  return apiFetch("/ideas", z.array(IdeaSummarySchema));
}

export async function getIdeaVersions(ideaId: string): Promise<Verdict[]> {
  return apiFetch(
    `/ideas/${encodeURIComponent(ideaId)}/versions`,
    z.array(VerdictSchema),
  );
}

export async function compareIdeas(params: {
  a: string;
  b: string;
  va?: number;
  vb?: number;
}): Promise<CompareResponse> {
  const qs = new URLSearchParams({ a: params.a, b: params.b });
  if (params.va !== undefined) qs.set("va", String(params.va));
  if (params.vb !== undefined) qs.set("vb", String(params.vb));
  return apiFetch(`/compare?${qs.toString()}`, CompareResponseSchema);
}

export async function getMetrics(): Promise<MetricsSnapshot> {
  const { contentType, body } = await apiFetchText("/metrics");
  return parseMetricsPayload(contentType, body);
}

export async function getRunTrace(runId: string): Promise<TraceStep[]> {
  return apiFetch(
    `/runs/${encodeURIComponent(runId)}/trace`,
    z.array(TraceStepSchema),
  );
}

export async function getDriftReport(): Promise<DriftReport> {
  return apiFetch("/drift", DriftReportSchema);
}
