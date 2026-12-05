import type { DefeatedIdea, IdeaSummary, Verdict } from "../../api/types";
import { EVIDENCE_FIXTURES } from "./evidence";

const PORTFOLIO_WEIGHTS = {
  demand_pain: 0.15,
  competition: 0.15,
  differentiation: 0.15,
  feasibility: 0.25,
  risk: 0.1,
  learning: 0.2,
} as const;

const STANDARD_THRESHOLDS = {
  T_go: 70,
  T_no: 50,
  floor: 1.5,
} as const;

const VERSIONS_CURRENT = {
  engine: "m11@v1",
  rubrics: "r1",
  profile_weights: "portfolio@v1",
} as const;

export const WORKED_EXAMPLE_V1: Verdict = {
  idea_id: "idea_worked_example",
  idea_title: "Deterministic PR Checklist & Migration Guard for Student Teams",
  version: 1,
  run_id: "run_worked_v1",
  verdict: "GO",
  stability: "BORDERLINE",
  score: 70.5,
  confidence: 0.74,
  reason:
    "Clears all hard gates and meets the 70.0 GO threshold, but sits 0.5 points above T_go due to crowded competition.",
  gates: {
    evidence: "pass",
    feasibility: "pass",
    risk: "pass",
    duplicate: "pass",
  },
  gate_details: {
    evidence: "6 independent sources across 4 platforms",
    feasibility: "82 estimated hours vs 240 team hours available",
    risk: "No regulated PHI/PCI data or policy blockers",
    duplicate: "No exact open-source match for schema-aware student PR guard",
  },
  weights: { ...PORTFOLIO_WEIGHTS },
  thresholds: { ...STANDARD_THRESHOLDS },
  scores: [
    {
      dimension: "demand_pain",
      score: 3.5,
      confidence: 0.78,
      evidence_ids: ["ev_gh_01", "ev_rd_03"],
      features: { pain_mentions: 14, avg_review_delay_min: 20 },
      reason:
        "Teams consistently report manual pre-review checks delaying small pull requests.",
      rubric_version: "r1",
      model: "scorer-demand-v1",
    },
    {
      dimension: "competition",
      score: 2.0,
      confidence: 0.72,
      evidence_ids: ["ev_hn_02"],
      features: { direct_competitors: 14, oss_alternatives: 9 },
      reason:
        "General PR checklist bots are crowded, leaving narrow margin without a sharper wedge.",
      rubric_version: "r1",
      model: "scorer-comp-v1",
    },
    {
      dimension: "differentiation",
      score: 3.0,
      confidence: 0.71,
      evidence_ids: ["ev_ph_04"],
      features: { migration_diff_check: true, local_hook: true },
      reason:
        "Combining SQL migration checks with local timing differentiates from regex-only bots.",
      rubric_version: "r1",
      model: "scorer-diff-v1",
    },
    {
      dimension: "feasibility",
      score: 4.0,
      confidence: 0.84,
      evidence_ids: ["ev_gh_05"],
      features: { estimated_hours: 82, skill_overlap: 1.0 },
      reason:
        "Strong overlap with team TypeScript and PostgreSQL skills within the 12-week window.",
      rubric_version: "r1",
      model: "scorer-feas-v1",
    },
    {
      dimension: "risk",
      score: 3.5,
      confidence: 0.75,
      evidence_ids: ["ev_rd_06"],
      features: { stores_secrets: false, external_paid_api: false },
      reason:
        "Read-only diff inspection keeps privacy and operational liability low.",
      rubric_version: "r1",
      model: "scorer-risk-v1",
    },
    {
      dimension: "learning",
      score: 4.5,
      confidence: 0.8,
      evidence_ids: ["ev_gh_05"],
      features: { ast_analysis: true, ci_integration: true },
      reason:
        "High portfolio signal covering AST parsing, GitHub Apps, and deterministic policy engines.",
      rubric_version: "r1",
      model: "scorer-learn-v1",
    },
  ],
  weakest_dimension: "competition",
  what_would_make_go: [
    {
      id: "wi_comp_wedge",
      change:
        "Narrow wedge to SQL migration + VS Code pre-push checklist to raise Competition from 2.0 to 3.0",
      dimension: "competition",
      target_score: 3.0,
      new_score: 73.5,
      new_verdict: "GO",
    },
  ],
  sensitivity: {
    runs: 20,
    flipped: 4,
    note: "Changing feasibility weight from 25% to 20% yields 69.9 (PIVOT).",
  },
  versions: { ...VERSIONS_CURRENT },
  evidence: {
    ev_gh_01: EVIDENCE_FIXTURES.ev_gh_01!,
    ev_hn_02: EVIDENCE_FIXTURES.ev_hn_02!,
    ev_rd_03: EVIDENCE_FIXTURES.ev_rd_03!,
    ev_ph_04: EVIDENCE_FIXTURES.ev_ph_04!,
    ev_gh_05: EVIDENCE_FIXTURES.ev_gh_05!,
    ev_rd_06: EVIDENCE_FIXTURES.ev_rd_06!,
  },
  cache_hit: false,
  origin: "own",
  created_at: "2026-12-01T14:20:00Z",
};

export const WORKED_EXAMPLE_V2: Verdict = {
  ...WORKED_EXAMPLE_V1,
  version: 2,
  run_id: "run_worked_v2",
  verdict: "GO",
  stability: "STABLE",
  score: 73.5,
  confidence: 0.78,
  reason:
    "Focused SQL migration and VS Code pre-push wedge improves competition headroom to 73.5 (STABLE).",
  scores: WORKED_EXAMPLE_V1.scores?.map((s) =>
    s.dimension === "competition"
      ? {
          ...s,
          score: 3.0,
          confidence: 0.76,
          reason:
            "Migration-aware VS Code pre-push scope reduces direct overlap with generic PR bots.",
        }
      : s,
  ),
  weakest_dimension: "differentiation",
  what_would_make_go: [],
  sensitivity: {
    runs: 20,
    flipped: 0,
    note: "No verdict flips across 20 weight and score perturbations.",
  },
  cache_hit: false,
  created_at: "2026-12-01T14:35:00Z",
};

export const STABLE_GO_VERDICT: Verdict = {
  idea_id: "idea_stable_go",
  idea_title: "Offline Syllabus Deadline & Lab Shift Parser for Campus Calendars",
  version: 1,
  run_id: "run_stable_go",
  verdict: "GO",
  stability: "STABLE",
  score: 81.5,
  confidence: 0.84,
  reason:
    "Strong demand evidence from student threads and high feasibility within available hours.",
  gates: {
    evidence: "pass",
    feasibility: "pass",
    risk: "pass",
    duplicate: "pass",
  },
  gate_details: {
    evidence: "5 independent sources across 3 platforms",
    feasibility: "64 estimated hours vs 240 team hours available",
    risk: "Runs locally in browser; zero student PII stored",
    duplicate: "No existing local-first ICS exporter for lab shift tables",
  },
  weights: { ...PORTFOLIO_WEIGHTS },
  thresholds: { ...STANDARD_THRESHOLDS },
  scores: [
    {
      dimension: "demand_pain",
      score: 4.5,
      confidence: 0.85,
      evidence_ids: ["ev_rd_03"],
      features: { recurring_requests: 22 },
      reason: "High recurring frustration entering lab shifts each semester.",
      rubric_version: "r1",
      model: "scorer-demand-v1",
    },
    {
      dimension: "competition",
      score: 3.5,
      confidence: 0.79,
      evidence_ids: ["ev_ph_04"],
      features: { direct_competitors: 3 },
      reason: "Existing tools require paid accounts or cloud PDF uploads.",
      rubric_version: "r1",
      model: "scorer-comp-v1",
    },
    {
      dimension: "differentiation",
      score: 4.0,
      confidence: 0.81,
      evidence_ids: ["ev_ph_04"],
      features: { offline_ics: true },
      reason: "Deterministic table parser with one-click ICS export.",
      rubric_version: "r1",
      model: "scorer-diff-v1",
    },
    {
      dimension: "feasibility",
      score: 4.5,
      confidence: 0.9,
      evidence_ids: ["ev_gh_05"],
      features: { estimated_hours: 64 },
      reason: "Fits comfortably within single-semester React + Python scope.",
      rubric_version: "r1",
      model: "scorer-feas-v1",
    },
    {
      dimension: "risk",
      score: 4.0,
      confidence: 0.82,
      evidence_ids: ["ev_rd_06"],
      features: { local_only: true },
      reason: "Zero server storage of academic documents.",
      rubric_version: "r1",
      model: "scorer-risk-v1",
    },
    {
      dimension: "learning",
      score: 3.5,
      confidence: 0.78,
      evidence_ids: ["ev_gh_05"],
      features: { pdf_table_extraction: true },
      reason: "Solid document parsing and deterministic verification practice.",
      rubric_version: "r1",
      model: "scorer-learn-v1",
    },
  ],
  weakest_dimension: "competition",
  what_would_make_go: [],
  sensitivity: { runs: 20, flipped: 0 },
  versions: { ...VERSIONS_CURRENT },
  evidence: {
    ev_rd_03: EVIDENCE_FIXTURES.ev_rd_03!,
    ev_ph_04: EVIDENCE_FIXTURES.ev_ph_04!,
    ev_gh_05: EVIDENCE_FIXTURES.ev_gh_05!,
    ev_rd_06: EVIDENCE_FIXTURES.ev_rd_06!,
  },
  cache_hit: true,
  origin: "generated",
  created_at: "2026-12-02T09:10:00Z",
};

export const PIVOT_VERDICT: Verdict = {
  idea_id: "idea_pivot",
  idea_title: "Cross-Platform Browser Bookmark Knowledge Graph",
  version: 1,
  run_id: "run_pivot_01",
  verdict: "PIVOT",
  stability: "STABLE",
  score: 61.5,
  confidence: 0.71,
  reason:
    "Feasible to build, but heavy incumbent competition and unclear user pain keep score in the PIVOT zone.",
  gates: {
    evidence: "pass",
    feasibility: "pass",
    risk: "pass",
    duplicate: "pass",
  },
  gate_details: {
    evidence: "4 sources across 3 platforms",
    feasibility: "90 estimated hours vs 240 team hours available",
    risk: "Local browser storage only",
    duplicate: "Distinct from Raindrop via local graph indexing",
  },
  weights: { ...PORTFOLIO_WEIGHTS },
  thresholds: { ...STANDARD_THRESHOLDS },
  scores: [
    {
      dimension: "demand_pain",
      score: 2.5,
      confidence: 0.7,
      evidence_ids: ["ev_hn_02"],
      features: { willingness_to_switch: 0.3 },
      reason: "Users complain about bookmark clutter yet rarely adopt new managers.",
      rubric_version: "r1",
      model: "scorer-demand-v1",
    },
    {
      dimension: "competition",
      score: 2.0,
      confidence: 0.75,
      evidence_ids: ["ev_hn_02"],
      features: { direct_competitors: 18 },
      reason: "Crowded space with Raindrop, Obsidian, and native browser search.",
      rubric_version: "r1",
      model: "scorer-comp-v1",
    },
    {
      dimension: "differentiation",
      score: 3.0,
      confidence: 0.68,
      evidence_ids: ["ev_ph_04"],
      features: { citation_graph: true },
      reason: "Citation linking for literature reviews adds partial distinction.",
      rubric_version: "r1",
      model: "scorer-diff-v1",
    },
    {
      dimension: "feasibility",
      score: 4.0,
      confidence: 0.8,
      evidence_ids: ["ev_gh_05"],
      features: { estimated_hours: 90 },
      reason: "WebExtension + local SQLite WASM fits team skills.",
      rubric_version: "r1",
      model: "scorer-feas-v1",
    },
    {
      dimension: "risk",
      score: 3.5,
      confidence: 0.74,
      evidence_ids: ["ev_rd_06"],
      features: { manifest_v3_review: true },
      reason: "Extension store review is routine when permissions stay minimal.",
      rubric_version: "r1",
      model: "scorer-risk-v1",
    },
    {
      dimension: "learning",
      score: 3.5,
      confidence: 0.76,
      evidence_ids: ["ev_gh_05"],
      features: { sqlite_wasm: true },
      reason: "Good exposure to local indexing and browser APIs.",
      rubric_version: "r1",
      model: "scorer-learn-v1",
    },
  ],
  weakest_dimension: "competition",
  what_would_make_go: [
    {
      id: "wi_pivot_1",
      change:
        "Refocus on CS literature BibTeX citation verification to raise Demand & pain to 4.0 and Differentiation to 4.0",
      dimension: "demand_pain",
      target_score: 4.0,
      new_score: 72.0,
      new_verdict: "GO",
    },
  ],
  sensitivity: { runs: 20, flipped: 1 },
  versions: { ...VERSIONS_CURRENT },
  evidence: {
    ev_hn_02: EVIDENCE_FIXTURES.ev_hn_02!,
    ev_ph_04: EVIDENCE_FIXTURES.ev_ph_04!,
    ev_gh_05: EVIDENCE_FIXTURES.ev_gh_05!,
    ev_rd_06: EVIDENCE_FIXTURES.ev_rd_06!,
  },
  cache_hit: false,
  origin: "generated",
  created_at: "2026-12-02T11:45:00Z",
};

export const FAIL_FEASIBILITY_VERDICT: Verdict = {
  idea_id: "idea_fail_feasibility",
  idea_title: "Real-Time Distributed FPGA Hardware-in-the-Loop Simulator",
  version: 1,
  run_id: "run_fail_feas",
  verdict: "NO-GO",
  stability: "STABLE",
  score: 44.0,
  confidence: 0.79,
  reason:
    "Fails feasibility gate: estimated 410 hours exceeds the 240 team hours available by 170 hours.",
  gates: {
    evidence: "pass",
    feasibility: "fail",
  },
  gate_details: {
    evidence: "4 technical reports across 2 platforms",
    feasibility: "410 estimated hours vs 240 available (+170 hr gap)",
  },
  weights: { ...PORTFOLIO_WEIGHTS },
  thresholds: { ...STANDARD_THRESHOLDS },
  scores: [
    {
      dimension: "demand_pain",
      score: 3.5,
      confidence: 0.75,
      evidence_ids: ["ev_gh_01"],
      features: { niche_severity: 4 },
      reason: "Hardware verification teams need faster HIL turnaround.",
      rubric_version: "r1",
      model: "scorer-demand-v1",
    },
    {
      dimension: "competition",
      score: 3.0,
      confidence: 0.7,
      evidence_ids: ["ev_hn_02"],
      features: { incumbents: 4 },
      reason: "Commercial simulators are costly and closed-source.",
      rubric_version: "r1",
      model: "scorer-comp-v1",
    },
    {
      dimension: "differentiation",
      score: 3.5,
      confidence: 0.72,
      evidence_ids: ["ev_ph_04"],
      features: { open_rtl_bridge: true },
      reason: "Open RTL streaming bridge is distinct.",
      rubric_version: "r1",
      model: "scorer-diff-v1",
    },
    {
      dimension: "feasibility",
      score: 1.0,
      confidence: 0.88,
      evidence_ids: ["ev_gh_05"],
      features: { estimated_hours: 410, available_hours: 240 },
      reason:
        "Requires FPGA toolchain drivers, hardware test rigs, and deterministic timing beyond semester capacity.",
      rubric_version: "r1",
      model: "scorer-feas-v1",
    },
    {
      dimension: "risk",
      score: 2.0,
      confidence: 0.74,
      evidence_ids: ["ev_rd_06"],
      features: { hardware_dependency: true },
      reason: "Hardware availability delays could block final demo.",
      rubric_version: "r1",
      model: "scorer-risk-v1",
    },
    {
      dimension: "learning",
      score: 4.0,
      confidence: 0.77,
      evidence_ids: ["ev_gh_05"],
      features: { fpga_rtl: true },
      reason: "High technical depth if timeline were multi-semester.",
      rubric_version: "r1",
      model: "scorer-learn-v1",
    },
  ],
  weakest_dimension: "feasibility",
  what_would_make_go: [],
  reasons: ["Feasibility gate failed: +170 hours over team capacity."],
  sensitivity: { runs: 20, flipped: 0 },
  versions: { ...VERSIONS_CURRENT },
  evidence: {
    ev_gh_01: EVIDENCE_FIXTURES.ev_gh_01!,
    ev_hn_02: EVIDENCE_FIXTURES.ev_hn_02!,
    ev_ph_04: EVIDENCE_FIXTURES.ev_ph_04!,
    ev_gh_05: EVIDENCE_FIXTURES.ev_gh_05!,
    ev_rd_06: EVIDENCE_FIXTURES.ev_rd_06!,
  },
  origin: "own",
  created_at: "2026-12-02T15:00:00Z",
};

export const FAIL_RISK_VERDICT: Verdict = {
  idea_id: "idea_fail_risk",
  idea_title: "Automated Clinical Medication Dosage Recommender",
  version: 1,
  run_id: "run_fail_risk",
  verdict: "NO-GO",
  stability: "STABLE",
  score: 48.0,
  confidence: 0.81,
  reason:
    "Fails risk gate due to clinical decision liability and regulated patient health data handling.",
  gates: {
    evidence: "pass",
    feasibility: "pass",
    risk: "fail",
  },
  gate_details: {
    evidence: "4 sources across 2 platforms",
    feasibility: "110 estimated hours vs 240 team hours available",
    risk: "Blocker: automated clinical dosage advice requires medical device clearance and HIPAA/PHI safeguards",
  },
  weights: { ...PORTFOLIO_WEIGHTS },
  thresholds: { ...STANDARD_THRESHOLDS },
  weakest_dimension: "risk",
  what_would_make_go: [],
  reasons: ["Risk gate blocker: clinical dosage recommendation liability."],
  sensitivity: { runs: 20, flipped: 0 },
  versions: { ...VERSIONS_CURRENT },
  evidence: {
    ev_rd_06: EVIDENCE_FIXTURES.ev_rd_06!,
  },
  origin: "own",
  created_at: "2026-12-02T16:10:00Z",
};

export const FAIL_DUPLICATE_VERDICT: Verdict = {
  idea_id: "idea_fail_duplicate",
  idea_title: "Keyboard-First Engineering Issue Tracker with Cycles",
  version: 1,
  run_id: "run_fail_dup",
  verdict: "NO-GO",
  stability: "STABLE",
  score: 49.0,
  confidence: 0.86,
  reason:
    "Fails duplicate gate: directly replicates Linear without a distinct domain boundary.",
  gates: {
    evidence: "pass",
    feasibility: "pass",
    risk: "pass",
    duplicate: "fail",
  },
  gate_details: {
    evidence: "5 sources across 3 platforms",
    feasibility: "160 estimated hours vs 240 team hours available",
    risk: "Standard SaaS security posture",
    duplicate: "Existing product overlap: Linear (95% feature overlap)",
  },
  weights: { ...PORTFOLIO_WEIGHTS },
  thresholds: { ...STANDARD_THRESHOLDS },
  weakest_dimension: "differentiation",
  what_would_make_go: [],
  reasons: ["Duplicate gate failed against existing product: Linear."],
  sensitivity: { runs: 20, flipped: 0 },
  versions: { ...VERSIONS_CURRENT },
  evidence: {
    ev_hn_02: EVIDENCE_FIXTURES.ev_hn_02!,
  },
  origin: "own",
  created_at: "2026-12-02T17:30:00Z",
};

export const INSUFFICIENT_THIN_VERDICT: Verdict = {
  idea_id: "idea_thin_evidence",
  idea_title: "Cryogenic Sample Rack QR Inventory Tracker for Wet Labs",
  version: 1,
  run_id: "run_thin_01",
  verdict: "INSUFFICIENT_EVIDENCE",
  confidence: 0.56,
  reason:
    "Evidence gate failed: only 2 sources found across 1 platform (requires 3 sources across 2 platforms).",
  gates: {
    evidence: "fail",
  },
  gate_details: {
    evidence: "2 sources found vs 3 required; 1 platform vs 2 required",
  },
  weights: { ...PORTFOLIO_WEIGHTS },
  thresholds: { ...STANDARD_THRESHOLDS },
  what_would_make_go: [],
  reasons: [
    "Independent sources: 2 found vs 3 required.",
    "Distinct platforms: 1 found vs 2 required.",
  ],
  missing: [
    "At least 1 more independent source (2 found vs 3 required)",
    "At least 1 additional distinct platform (1 found vs 2 required)",
  ],
  versions: { ...VERSIONS_CURRENT },
  evidence: {
    ev_thin_01: EVIDENCE_FIXTURES.ev_thin_01!,
    ev_thin_02: EVIDENCE_FIXTURES.ev_thin_02!,
  },
  origin: "own",
  created_at: "2026-12-03T08:40:00Z",
};

export const INSUFFICIENT_LOW_CONF_VERDICT: Verdict = {
  idea_id: "idea_low_confidence",
  idea_title: "Peer-to-Peer Campus Textbook Escrow Ledger",
  version: 1,
  run_id: "run_low_conf_01",
  verdict: "INSUFFICIENT_EVIDENCE",
  confidence: 0.38,
  reason:
    "Overall confidence 0.38 falls below the 0.50 floor required for a reliable GO or PIVOT verdict.",
  gates: {
    evidence: "fail",
  },
  gate_details: {
    evidence: "Confidence 0.38 vs 0.50 required minimum",
  },
  weights: { ...PORTFOLIO_WEIGHTS },
  thresholds: { ...STANDARD_THRESHOLDS },
  what_would_make_go: [],
  reasons: ["Aggregate scorer confidence 0.38 is below the 0.50 minimum."],
  missing: [
    "Scorer confidence at or above 0.50 (currently 0.38)",
    "Primary user validation quotes from campus marketplaces",
  ],
  versions: { ...VERSIONS_CURRENT },
  evidence: {
    ev_rd_03: EVIDENCE_FIXTURES.ev_rd_03!,
  },
  origin: "own",
  created_at: "2026-12-03T09:15:00Z",
};

export const OLD_RUBRIC_VERDICT: Verdict = {
  ...STABLE_GO_VERDICT,
  idea_id: "idea_old_rubric",
  idea_title: "Git Hook License & Dependency Notice Checker",
  run_id: "run_old_rubric",
  score: 76.0,
  versions: {
    engine: "m11@v0.9",
    rubrics: "r0",
    profile_weights: "portfolio@v0",
  },
  created_at: "2026-11-12T10:00:00Z",
};

export const DEFEATED_IDEAS_FIXTURE: DefeatedIdea[] = [
  {
    idea_id: "idea_defeated_01",
    title: "Generic Markdown Note Sync Chrome Extension",
    objection:
      "Skeptic round 2: 20+ mature open-source extensions already handle Markdown sync with GitHub and Obsidian; no measurable gap demonstrated.",
    round: 2,
    evidence_ids: ["ev_hn_02"],
    evidence: {
      ev_hn_02: EVIDENCE_FIXTURES.ev_hn_02!,
    },
  },
  {
    idea_id: "idea_defeated_02",
    title: "Automated Exam Proctoring Gaze Classifier",
    objection:
      "Skeptic round 3: high false-positive bias risk and institutional privacy blockers make student deployment non-viable.",
    round: 3,
    evidence_ids: ["ev_rd_06"],
    evidence: {
      ev_rd_06: EVIDENCE_FIXTURES.ev_rd_06!,
    },
  },
];

export const INITIAL_VERDICTS_BY_IDEA: Record<string, Verdict[]> = {
  idea_worked_example: [WORKED_EXAMPLE_V1, WORKED_EXAMPLE_V2],
  idea_stable_go: [STABLE_GO_VERDICT],
  idea_pivot: [PIVOT_VERDICT],
  idea_fail_feasibility: [FAIL_FEASIBILITY_VERDICT],
  idea_fail_risk: [FAIL_RISK_VERDICT],
  idea_fail_duplicate: [FAIL_DUPLICATE_VERDICT],
  idea_thin_evidence: [INSUFFICIENT_THIN_VERDICT],
  idea_low_confidence: [INSUFFICIENT_LOW_CONF_VERDICT],
  idea_old_rubric: [OLD_RUBRIC_VERDICT],
};

export function toIdeaSummary(versions: Verdict[]): IdeaSummary {
  const latest = versions[versions.length - 1]!;
  return {
    idea_id: latest.idea_id,
    title: latest.idea_title ?? latest.idea_id,
    origin: latest.origin ?? "own",
    latest_verdict: latest.verdict,
    stability: latest.stability,
    score: latest.score,
    thresholds: latest.thresholds,
    versions_count: versions.length,
    latest_version: latest.version,
    updated_at: latest.created_at ?? "2026-12-03T10:00:00Z",
  };
}
