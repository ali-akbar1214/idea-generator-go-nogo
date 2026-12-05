import type {
  Profile,
  RunState,
  SseEvent,
  TraceStep,
  Verdict,
} from "../api/types";
import { EVIDENCE_FIXTURES } from "./fixtures/evidence";
import { TRACE_TREE_FIXTURE } from "./fixtures/ops";
import { DEFAULT_PROFILE } from "./fixtures/profile";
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
  OLD_RUBRIC_VERDICT,
  PIVOT_VERDICT,
  STABLE_GO_VERDICT,
  WORKED_EXAMPLE_V1,
  WORKED_EXAMPLE_V2,
} from "./fixtures/verdicts";

export interface MockStore {
  authenticated: boolean;
  email: string;
  isNewUser: boolean;
  profile: Profile;
  verdictsByIdea: Record<string, Verdict[]>;
  runsById: Record<string, RunState>;
  eventsByRun: Record<string, SseEvent[]>;
  tracesByRun: Record<string, TraceStep[]>;
  runCounter: number;
}

function cloneVerdictsMap(): Record<string, Verdict[]> {
  return {
    idea_worked_example: [{ ...WORKED_EXAMPLE_V1 }],
    idea_stable_go: [{ ...STABLE_GO_VERDICT }],
    idea_pivot: [{ ...PIVOT_VERDICT }],
    idea_fail_feasibility: [{ ...FAIL_FEASIBILITY_VERDICT }],
    idea_fail_risk: [{ ...FAIL_RISK_VERDICT }],
    idea_fail_duplicate: [{ ...FAIL_DUPLICATE_VERDICT }],
    idea_thin_evidence: [{ ...INSUFFICIENT_THIN_VERDICT }],
    idea_low_confidence: [{ ...INSUFFICIENT_LOW_CONF_VERDICT }],
    idea_old_rubric: [{ ...OLD_RUBRIC_VERDICT }],
  };
}

function createInitialStore(): MockStore {
  const initialValidateRun: RunState = {
    run_id: "run_worked_v1",
    workflow: "validate",
    status: "completed",
    message: "Verdict: GO (70.5)",
    verdicts: [WORKED_EXAMPLE_V1],
    defeated_ideas: [],
    traces: TRACE_TREE_FIXTURE,
    cost_usd: 0.0042,
    budget_usd: 0.5,
    tokens_in: 1420,
    tokens_out: 410,
    elapsed_ms: 4800,
    result_ref: "idea_worked_example",
  };

  const initialDiscoverRun: RunState = {
    run_id: "run_discover_01",
    workflow: "discover",
    status: "completed",
    message: "Discovered 3 evaluated ideas; 2 defeated in Skeptic debate.",
    verdicts: [STABLE_GO_VERDICT, WORKED_EXAMPLE_V1, PIVOT_VERDICT],
    defeated_ideas: DEFEATED_IDEAS_FIXTURE,
    traces: TRACE_TREE_FIXTURE,
    cost_usd: 0.0068,
    budget_usd: 0.5,
    tokens_in: 2150,
    tokens_out: 680,
    elapsed_ms: 6200,
    debate_round: 3,
    debate_max_rounds: 3,
    result_ref: "run_discover_01",
  };

  const questionRun: RunState = {
    run_id: "run_question_demo",
    workflow: "validate",
    status: "awaiting_question",
    message: "Awaiting clarification before final scoring.",
    verdicts: [],
    defeated_ideas: [],
    traces: TRACE_TREE_FIXTURE.slice(0, 2),
    cost_usd: 0.0014,
    budget_usd: 0.5,
    tokens_in: 410,
    tokens_out: 120,
    pending_question: {
      question_id: "q_target_scope",
      text: "Will the checklist inspect database migration files locally or require a GitHub App webhook?",
      why_it_matters:
        "Webhook hosting changes Feasibility hours and Risk score if repository source code is sent off-device.",
      input_type: "select",
      options: [
        "Local git pre-push hook + VS Code extension",
        "Hosted GitHub App server",
      ],
    },
  };

  const approvalRun: RunState = {
    run_id: "run_approval_demo",
    workflow: "validate",
    status: "awaiting_approval",
    message: "Deep search exceeds the initial $0.05 budget ceiling.",
    verdicts: [],
    defeated_ideas: [],
    traces: TRACE_TREE_FIXTURE.slice(0, 2),
    cost_usd: 0.04,
    budget_usd: 0.5,
    tokens_in: 820,
    tokens_out: 220,
    pending_approval: {
      approval_id: "apr_deep_search",
      action:
        "Run deeper multi-platform search across GitHub Issues, Reddit, and Show HN",
      estimated_cost_usd: 0.12,
      spent_usd: 0.04,
      budget_usd: 0.5,
    },
  };

  return {
    authenticated: true,
    email: "student@cs4032.edu",
    isNewUser: false,
    profile: { ...DEFAULT_PROFILE },
    verdictsByIdea: cloneVerdictsMap(),
    runsById: {
      run_worked_v1: initialValidateRun,
      run_discover_01: initialDiscoverRun,
      run_question_demo: questionRun,
      run_approval_demo: approvalRun,
    },
    eventsByRun: {
      run_worked_v1: buildValidateTimeline(
        "run_worked_v1",
        "idea_worked_example",
      ),
      run_discover_01: buildDiscoverTimeline("run_discover_01"),
    },
    tracesByRun: {
      run_worked_v1: TRACE_TREE_FIXTURE,
      run_discover_01: TRACE_TREE_FIXTURE,
    },
    runCounter: 10,
  };
}

export let mockStore: MockStore = createInitialStore();

export function resetMockStore(): void {
  mockStore = createInitialStore();
}

export function getWorkedExampleV2(): Verdict {
  return { ...WORKED_EXAMPLE_V2 };
}

export function getUntrustedEvidenceSample() {
  return EVIDENCE_FIXTURES.ev_untrusted_xss!;
}
