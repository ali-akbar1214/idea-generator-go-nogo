import { HttpResponse, http } from "msw";
import type { SseEvent, Verdict } from "../api/types";
import { EVIDENCE_FIXTURES } from "./fixtures/evidence";
import {
  DRIFT_REPORT_FIXTURE,
  PROMETHEUS_METRICS_FIXTURE,
  TRACE_TREE_FIXTURE,
} from "./fixtures/ops";
import {
  buildDiscoverTimeline,
  buildValidateTimeline,
} from "./fixtures/runs";
import {
  DEFEATED_IDEAS_FIXTURE,
  FAIL_DUPLICATE_VERDICT,
  FAIL_FEASIBILITY_VERDICT,
  FAIL_RISK_VERDICT,
  INSUFFICIENT_LOW_CONF_VERDICT,
  INSUFFICIENT_THIN_VERDICT,
  PIVOT_VERDICT,
  STABLE_GO_VERDICT,
  WORKED_EXAMPLE_V1,
  WORKED_EXAMPLE_V2,
  toIdeaSummary,
} from "./fixtures/verdicts";
import { mockStore } from "./scenarios";

function nextRunId(prefix: string): string {
  mockStore.runCounter += 1;
  return `${prefix}_${mockStore.runCounter}`;
}

function encodeSseStream(
  events: SseEvent[],
  lastEventId: string | null,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let startIdx = 0;
  if (lastEventId) {
    const idx = events.findIndex((e) => e.id === lastEventId);
    if (idx >= 0) {
      startIdx = idx + 1;
    }
  }
  const slice = events.slice(startIdx);

  return new ReadableStream({
    start(controller) {
      for (const evt of slice) {
        const chunk = `id: ${evt.id}\nevent: ${evt.type}\ndata: ${JSON.stringify(evt)}\n\n`;
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

function pickValidateScenario(
  summary: string,
  title?: string,
  deeperSearch?: boolean,
) {
  const text = `${title ?? ""} ${summary}`.toLowerCase();
  if (text.includes("rate limit") || text.includes("429")) {
    return { kind: "rate_limit" as const };
  }
  if (text.includes("question") || text.includes("clarify")) {
    return { kind: "question" as const };
  }
  if (text.includes("approval") || text.includes("deep search") || deeperSearch) {
    return { kind: "approval" as const };
  }
  if (text.includes("timeout") || text.includes("retry")) {
    return { kind: "timeout" as const };
  }
  if (text.includes("fallback")) {
    return { kind: "fallback" as const };
  }
  if (text.includes("injection") || text.includes("ignore previous")) {
    return { kind: "injection" as const };
  }
  if (
    text.includes("empty source") ||
    text.includes("thin evidence") ||
    text.includes("cryogenic")
  ) {
    return { kind: "thin" as const };
  }
  if (text.includes("low confidence") || text.includes("escrow")) {
    return { kind: "low_confidence" as const };
  }
  if (text.includes("fpga") || text.includes("410 hours")) {
    return { kind: "fail_feasibility" as const };
  }
  if (text.includes("clinical") || text.includes("dosage")) {
    return { kind: "fail_risk" as const };
  }
  if (text.includes("linear") || text.includes("duplicate")) {
    return { kind: "fail_duplicate" as const };
  }
  if (text.includes("bookmark") || text.includes("pivot")) {
    return { kind: "pivot" as const };
  }
  if (text.includes("syllabus") || text.includes("stable go")) {
    return { kind: "stable_go" as const };
  }
  return { kind: "worked_example" as const };
}

export const handlers = [
  http.post("*/auth/register", async ({ request }) => {
    const body = (await request.json()) as { email: string; password: string };
    mockStore.authenticated = true;
    mockStore.email = body.email;
    mockStore.isNewUser = true;
    return HttpResponse.json({
      user_id: mockStore.profile.user_id,
      email: body.email,
      is_new: true,
    });
  }),

  http.post("*/auth/login", async ({ request }) => {
    const body = (await request.json()) as { email: string; password: string };
    if (body.email.includes("429")) {
      return HttpResponse.json(
        { detail: "Too many sign-in attempts." },
        { status: 429, headers: { "Retry-After": "12" } },
      );
    }
    if (body.password === "wrong" || body.password.length < 4) {
      return HttpResponse.json(
        { detail: "Invalid email or password." },
        { status: 401 },
      );
    }
    mockStore.authenticated = true;
    mockStore.email = body.email;
    mockStore.isNewUser = false;
    return HttpResponse.json({
      user_id: mockStore.profile.user_id,
      email: body.email,
      is_new: false,
    });
  }),

  http.post("*/auth/logout", () => {
    mockStore.authenticated = false;
    return HttpResponse.json({ status: "signed_out" });
  }),

  http.get("*/profile", () => {
    if (!mockStore.authenticated) {
      return HttpResponse.json(
        { detail: "Session expired." },
        { status: 401 },
      );
    }
    return HttpResponse.json({
      profile: mockStore.profile,
      profile_version: 1,
      is_new: mockStore.isNewUser,
    });
  }),

  http.put("*/profile", async ({ request }) => {
    const body = (await request.json()) as Partial<typeof mockStore.profile>;
    if (
      typeof body.hours_per_week === "number" &&
      body.hours_per_week > 100
    ) {
      return HttpResponse.json(
        {
          detail: [
            {
              loc: ["body", "hours_per_week"],
              msg: "Hours per week cannot exceed 100.",
            },
          ],
        },
        { status: 422 },
      );
    }
    mockStore.profile = {
      ...mockStore.profile,
      ...body,
      user_id: mockStore.profile.user_id,
    };
    mockStore.isNewUser = false;
    return HttpResponse.json({
      profile: mockStore.profile,
      profile_version: 2,
      is_new: false,
    });
  }),

  http.post("*/discover", async ({ request }) => {
    const body = (await request.json()) as { niche_wish?: string | null };
    if (body.niche_wish?.toLowerCase().includes("429")) {
      return HttpResponse.json(
        { detail: "Discovery rate limit exceeded." },
        { status: 429, headers: { "Retry-After": "10" } },
      );
    }

    const runId = nextRunId("run_disc");
    const run = {
      run_id: runId,
      workflow: "discover" as const,
      status: "completed" as const,
      message: body.niche_wish
        ? `Discovered 3 evaluated ideas for "${body.niche_wish}".`
        : "Discovered 3 evaluated ideas across all niches.",
      verdicts: [STABLE_GO_VERDICT, WORKED_EXAMPLE_V1, PIVOT_VERDICT],
      defeated_ideas: DEFEATED_IDEAS_FIXTURE,
      traces: TRACE_TREE_FIXTURE.map((t) => ({ ...t, run_id: runId })),
      cost_usd: 0.0068,
      budget_usd: 0.5,
      tokens_in: 2150,
      tokens_out: 680,
      elapsed_ms: 5400,
      debate_round: 3,
      debate_max_rounds: 3,
      result_ref: runId,
    };
    mockStore.runsById[runId] = run;
    mockStore.eventsByRun[runId] = buildDiscoverTimeline(runId);
    mockStore.tracesByRun[runId] = run.traces;
    return HttpResponse.json(run);
  }),

  http.post("*/validate", async ({ request }) => {
    const body = (await request.json()) as {
      idea_id?: string;
      idea_title?: string;
      idea_summary: string;
      deeper_search?: boolean;
    };
    const scenario = pickValidateScenario(
      body.idea_summary,
      body.idea_title,
      body.deeper_search,
    );

    if (scenario.kind === "rate_limit") {
      return HttpResponse.json(
        { detail: "Validation rate limit reached." },
        { status: 429, headers: { "Retry-After": "15" } },
      );
    }

    const runId = nextRunId("run_val");

    if (scenario.kind === "question") {
      const run = {
        ...mockStore.runsById.run_question_demo!,
        run_id: runId,
      };
      mockStore.runsById[runId] = run;
      mockStore.eventsByRun[runId] = [
        {
          id: `${runId}_q1`,
          run_id: runId,
          ts: new Date().toISOString(),
          type: "agent_started",
          agent: "Intake",
          step_id: 1,
        },
        {
          id: `${runId}_q2`,
          run_id: runId,
          ts: new Date().toISOString(),
          type: "question",
          ...run.pending_question!,
        },
      ];
      mockStore.tracesByRun[runId] = TRACE_TREE_FIXTURE.slice(0, 2);
      return HttpResponse.json(run);
    }

    if (scenario.kind === "approval") {
      const run = {
        ...mockStore.runsById.run_approval_demo!,
        run_id: runId,
      };
      mockStore.runsById[runId] = run;
      mockStore.eventsByRun[runId] = [
        {
          id: `${runId}_a1`,
          run_id: runId,
          ts: new Date().toISOString(),
          type: "agent_started",
          agent: "Evidence",
          step_id: 2,
        },
        {
          id: `${runId}_a2`,
          run_id: runId,
          ts: new Date().toISOString(),
          type: "approval_required",
          ...run.pending_approval!,
        },
      ];
      mockStore.tracesByRun[runId] = TRACE_TREE_FIXTURE.slice(0, 2);
      return HttpResponse.json(run);
    }

    if (scenario.kind === "injection") {
      const run = {
        run_id: runId,
        workflow: "validate" as const,
        status: "blocked" as const,
        message: "Blocked: prompt injection signature detected in submitted input.",
        verdicts: [],
        defeated_ideas: [],
        traces: TRACE_TREE_FIXTURE.slice(0, 1).map((t) => ({
          ...t,
          run_id: runId,
          error: "injection_blocked",
        })),
        cost_usd: 0.0002,
        budget_usd: 0.5,
        tokens_in: 120,
        tokens_out: 24,
      };
      mockStore.runsById[runId] = run;
      mockStore.eventsByRun[runId] = buildValidateTimeline(
        runId,
        "blocked",
        "injection",
      );
      mockStore.tracesByRun[runId] = run.traces;
      return HttpResponse.json(run);
    }

    const verdictMap: Record<string, Verdict> = {
      worked_example: WORKED_EXAMPLE_V1,
      stable_go: STABLE_GO_VERDICT,
      pivot: PIVOT_VERDICT,
      fail_feasibility: FAIL_FEASIBILITY_VERDICT,
      fail_risk: FAIL_RISK_VERDICT,
      fail_duplicate: FAIL_DUPLICATE_VERDICT,
      thin: INSUFFICIENT_THIN_VERDICT,
      low_confidence: INSUFFICIENT_LOW_CONF_VERDICT,
      timeout: WORKED_EXAMPLE_V1,
      fallback: WORKED_EXAMPLE_V1,
    };

    const chosen = verdictMap[scenario.kind] ?? WORKED_EXAMPLE_V1;
    const verdict: Verdict = {
      ...chosen,
      run_id: runId,
      idea_title: body.idea_title?.trim() || chosen.idea_title,
    };

    const timelineMode =
      scenario.kind === "timeout"
        ? "timeout"
        : scenario.kind === "fallback"
          ? "fallback"
          : "normal";

    const run = {
      run_id: runId,
      workflow: "validate" as const,
      status: "completed" as const,
      message: `Verdict: ${verdict.verdict}`,
      verdicts: [verdict],
      defeated_ideas: [],
      traces: TRACE_TREE_FIXTURE.map((t) => ({ ...t, run_id: runId })),
      cost_usd: 0.0042,
      budget_usd: 0.5,
      tokens_in: 1420,
      tokens_out: 410,
      elapsed_ms: 4200,
      result_ref: verdict.idea_id,
    };
    mockStore.runsById[runId] = run;
    mockStore.eventsByRun[runId] = buildValidateTimeline(
      runId,
      verdict.idea_id,
      timelineMode,
    );
    mockStore.tracesByRun[runId] = run.traces;
    return HttpResponse.json(run);
  }),

  http.get("*/runs/:runId", ({ params }) => {
    const runId = String(params.runId);
    const run = mockStore.runsById[runId];
    if (!run) {
      return HttpResponse.json({ detail: "Run not found." }, { status: 404 });
    }
    return HttpResponse.json(run);
  }),

  http.get("*/runs/:runId/events", ({ params, request }) => {
    const runId = String(params.runId);
    const run = mockStore.runsById[runId];
    if (!run) {
      return HttpResponse.json({ detail: "Run not found." }, { status: 404 });
    }
    const events = mockStore.eventsByRun[runId] ?? [];
    const lastEventId = request.headers.get("Last-Event-ID");
    const stream = encodeSseStream(events, lastEventId);

    return new HttpResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
      },
    });
  }),

  http.post("*/runs/:runId/answer", async ({ params, request }) => {
    const runId = String(params.runId);
    const run = mockStore.runsById[runId];
    if (!run) {
      return HttpResponse.json({ detail: "Run not found." }, { status: 404 });
    }
    const body = (await request.json()) as { answer: string };
    const completed = {
      ...run,
      status: "completed" as const,
      pending_question: null,
      message: `Clarified: ${body.answer}. Verdict: GO (70.5)`,
      verdicts: [{ ...WORKED_EXAMPLE_V1, run_id: runId }],
      result_ref: WORKED_EXAMPLE_V1.idea_id,
    };
    mockStore.runsById[runId] = completed;
    return HttpResponse.json(completed);
  }),

  http.post("*/runs/:runId/approve", async ({ params, request }) => {
    const runId = String(params.runId);
    const run = mockStore.runsById[runId];
    if (!run) {
      return HttpResponse.json({ detail: "Run not found." }, { status: 404 });
    }
    const body = (await request.json()) as { approved: boolean };
    if (!body.approved) {
      const declined = {
        ...run,
        status: "blocked" as const,
        pending_approval: null,
        message: "Deep search declined by student; run stopped within budget.",
      };
      mockStore.runsById[runId] = declined;
      return HttpResponse.json(declined);
    }

    const approved = {
      ...run,
      status: "completed" as const,
      pending_approval: null,
      cost_usd: 0.16,
      message: "Deep search approved. Verdict: GO (73.5)",
      verdicts: [{ ...WORKED_EXAMPLE_V2, run_id: runId }],
      result_ref: WORKED_EXAMPLE_V2.idea_id,
    };
    mockStore.runsById[runId] = approved;
    return HttpResponse.json(approved);
  }),

  http.post("*/ideas/:ideaId/challenge", async ({ params, request }) => {
    const ideaId = String(params.ideaId);
    const body = (await request.json()) as {
      claim_id: string;
      dimension: Verdict["scores"] extends (infer T)[] | undefined
        ? T extends { dimension: infer D }
          ? D
          : never
        : never;
    };

    if (body.dimension === "competition") {
      return HttpResponse.json({
        claim_id: body.claim_id,
        dimension: body.dimension,
        status: "removed",
        reason:
          "Critic verified that 4 of the listed competitors are archived repositories inactive since 2022.",
        evidence: [EVIDENCE_FIXTURES.ev_hn_02!],
        score_delta: 0.5,
        confidence_delta: 0.04,
      });
    }

    return HttpResponse.json({
      claim_id: body.claim_id,
      dimension: body.dimension,
      status: "upheld",
      reason: `Critic confirmed primary evidence supports the ${ideaId} ${body.dimension} assessment.`,
      evidence: [EVIDENCE_FIXTURES.ev_gh_01!],
    });
  }),

  http.post("*/ideas/:ideaId/whatif", async ({ params }) => {
    const ideaId = String(params.ideaId);
    const existing = mockStore.verdictsByIdea[ideaId];
    if (!existing || existing.length === 0) {
      return HttpResponse.json({ detail: "Idea not found." }, { status: 404 });
    }
    const latest = existing[existing.length - 1]!;
    if (ideaId === "idea_worked_example") {
      const nextVer: Verdict = {
        ...WORKED_EXAMPLE_V2,
        version: latest.version + 1,
      };
      mockStore.verdictsByIdea[ideaId] = [...existing, nextVer];
      return HttpResponse.json(nextVer);
    }

    const bumped: Verdict = {
      ...latest,
      version: latest.version + 1,
      score: Math.min(100, (latest.score ?? 60) + 10.5),
      verdict: "GO",
      stability: "STABLE",
      what_would_make_go: [],
    };
    mockStore.verdictsByIdea[ideaId] = [...existing, bumped];
    return HttpResponse.json(bumped);
  }),

  http.get("*/ideas", () => {
    const list = Object.values(mockStore.verdictsByIdea).map((versions) =>
      toIdeaSummary(versions),
    );
    return HttpResponse.json(list);
  }),

  http.get("*/ideas/:ideaId/versions", ({ params }) => {
    const ideaId = String(params.ideaId);
    const versions = mockStore.verdictsByIdea[ideaId];
    if (!versions) {
      return HttpResponse.json({ detail: "Idea not found." }, { status: 404 });
    }
    return HttpResponse.json(versions);
  }),

  http.get("*/compare", ({ request }) => {
    const url = new URL(request.url);
    const aId = url.searchParams.get("a") ?? "";
    const bId = url.searchParams.get("b") ?? "";
    const vaParam = url.searchParams.get("va");
    const vbParam = url.searchParams.get("vb");

    const listA = mockStore.verdictsByIdea[aId];
    const listB = mockStore.verdictsByIdea[bId];
    if (!listA || !listB) {
      return HttpResponse.json(
        { detail: "Both ideas must exist for comparison." },
        { status: 404 },
      );
    }

    const pickVersion = (list: Verdict[], vParam: string | null) => {
      if (vParam) {
        const num = Number(vParam);
        const found = list.find((v) => v.version === num);
        if (found) return found;
      }
      return list[list.length - 1]!;
    };

    return HttpResponse.json({
      idea_a: pickVersion(listA, vaParam),
      idea_b: pickVersion(listB, vbParam),
    });
  }),

  http.get("*/metrics", () => {
    return new HttpResponse(PROMETHEUS_METRICS_FIXTURE, {
      status: 200,
      headers: { "Content-Type": "text/plain; version=0.0.4" },
    });
  }),

  http.get("*/runs/:runId/trace", ({ params }) => {
    const runId = String(params.runId);
    const trace = mockStore.tracesByRun[runId] ?? TRACE_TREE_FIXTURE;
    return HttpResponse.json(trace);
  }),

  http.get("*/drift", () => {
    return HttpResponse.json(DRIFT_REPORT_FIXTURE);
  }),
];
