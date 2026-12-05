/**
 * Isolated assumed contracts between the frontend and the M1 gateway.
 * Every assumption in Section 4.2 of the specification is captured here
 * and validated through src/api/schemas.ts so backend contract updates
 * stay localized to src/api/.
 */
export const ASSUMED_CONTRACTS = {
  authTransport: "httpOnly SameSite session cookie via fetch credentials: 'include'",
  verdictEvidenceMap:
    "Verdict payloads include evidence: Record<evidence_id, Evidence> keyed by DimensionScore.evidence_ids",
  abstentionFields:
    "Failed-gate or INSUFFICIENT_EVIDENCE verdicts may omit score, scores, stability, and sensitivity while providing reasons[] and missing[]",
  sseEnvelope:
    "GET /runs/{id}/events emits SSE messages with id, run_id, ts, and discriminated type matching Section 4.2",
  metricsFormat:
    "GET /metrics may return Prometheus exposition text or JSON; normalized behind metricsAdapter.ts",
  traceEndpoint:
    "GET /runs/{id}/trace is exposed by the gateway as TraceStep[] ordered by step_id with parent_step links",
  driftEndpoint:
    "GET /drift is optional on the gateway; Ops falls back to a clearly flagged mock report if unavailable",
} as const;
