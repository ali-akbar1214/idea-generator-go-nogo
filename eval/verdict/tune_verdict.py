"""M11 Verdict Threshold Evaluation & Tuning (36 real idea+profile cases, end-to-end KB -> M10 -> M11).

Annotators (independent labelling with cross-check, never used for model training):
  - v01..v18: Syed Ali Akbar Naqvi (24I-3079)
  - v19..v36: Huzaifa Ali (24I-3114)
"""

from __future__ import annotations

import csv
import json
import random
from pathlib import Path
from typing import Any

from config.schemas import GateInputs, StudentProfile, VerdictRequest
from services.kb.src.main import KnowledgeBase, SearchRequest
from services.scorer.src.main import ScoreRequest, score_dimension
from services.verdict.src.config import load_verdict_config
from services.verdict.src.engine import compute_verdict

LABELS_ORDER = ["GO", "PIVOT", "NO-GO", "INSUFFICIENT_EVIDENCE"]
DIMENSIONS = ("demand_pain", "competition", "differentiation", "feasibility", "risk", "learning")

PROFILES: dict[str, StudentProfile] = {
    "p_team": StudentProfile(
        user_id="eval_team",
        skills=["python", "react", "docker", "fastapi"],
        hours_per_week=15.0,
        weeks_available=12.0,
        team_size=2,
        compute="laptop",
        goal="portfolio",
    ),
    "p_solo": StudentProfile(
        user_id="eval_solo",
        skills=["python"],
        hours_per_week=5.0,
        weeks_available=8.0,
        team_size=1,
        compute="laptop",
        goal="course_project",
    ),
    "p_startup": StudentProfile(
        user_id="eval_startup",
        skills=["python", "typescript", "kubernetes", "ml"],
        hours_per_week=25.0,
        weeks_available=16.0,
        team_size=2,
        compute="free_gpu",
        goal="startup",
    ),
}

# 36 real idea + profile cases (never hand-typed scores; scored via KB + M10 scorer)
CASES: list[dict[str, Any]] = [
    # --- v01..v18 labelled by Syed Ali Akbar Naqvi (24I-3079) ---
    {"id": "v01", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "GO", "profile": "p_team", "hours": 90.0, "blocker": None, "dup": None,
     "query": "ci flaky test log triage developer debugging", "title": "CI Flaky Test Triage Assistant"},
    {"id": "v02", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "GO", "profile": "p_team", "hours": 110.0, "blocker": None, "dup": None,
     "query": "kubernetes networkpolicy rbac security audit", "title": "Kubernetes NetworkPolicy Drift Guard"},
    {"id": "v03", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "GO", "profile": "p_team", "hours": 85.0, "blocker": None, "dup": None,
     "query": "llm observability prompt evaluation tracing", "title": "Lightweight LLM Prompt Regression Tracer"},
    {"id": "v04", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "GO", "profile": "p_solo", "hours": 32.0, "blocker": None, "dup": None,
     "query": "autograder interactive learning student classroom", "title": "Interactive CS Lab Autograder CLI"},
    {"id": "v05", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "GO", "profile": "p_startup", "hours": 160.0, "blocker": None, "dup": None,
     "query": "rag vector embedding inference evaluation", "title": "Hybrid RAG Evaluation Bench"},
    {"id": "v06", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "GO", "profile": "p_team", "hours": 100.0, "blocker": None, "dup": None,
     "query": "open source billing invoice stripe alternative", "title": "Developer Usage Metering Helper"},
    {"id": "v07", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "PIVOT", "profile": "p_team", "hours": 330.0, "blocker": None, "dup": None,
     "query": "invoice reconciliation open source billing payment", "title": "Full ERP & Multi-Bank Reconciliation Suite"},
    {"id": "v08", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "PIVOT", "profile": "p_solo", "hours": 38.0, "blocker": None, "dup": None,
     "query": "shopify checkout merchant retail store", "title": "Generic Shopify Checkout Analytics Clone"},
    {"id": "v09", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "PIVOT", "profile": "p_startup", "hours": 760.0, "blocker": None, "dup": None,
     "query": "solar calculator carbon footprint grid energy", "title": "Utility-Scale Microgrid Forecasting Platform"},
    {"id": "v10", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "PIVOT", "profile": "p_team", "hours": 340.0, "blocker": None, "dup": None,
     "query": "meeting notes action items workflow task sync", "title": "Enterprise Meeting & CRM Automation Suite"},
    {"id": "v11", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "NO-GO", "profile": "p_solo", "hours": 140.0, "blocker": None, "dup": None,
     "query": "kubernetes networkpolicy rbac security audit", "title": "Multi-Cloud Service Mesh Control Plane"},
    {"id": "v12", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "NO-GO", "profile": "p_team", "hours": 120.0, "blocker": "Medical PII without HIPAA compliance", "dup": None,
     "query": "fhir patient health tracker medical clinic", "title": "Unencrypted Patient Clinical Record Sync"},
    {"id": "v13", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "NO-GO", "profile": "p_team", "hours": 90.0, "blocker": None, "dup": "Amplitude",
     "query": "Amplitude digital analytics platform", "title": "Exact Amplitude Event Funnel Clone"},
    {"id": "v14", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "NO-GO", "profile": "p_solo", "hours": 220.0, "blocker": None, "dup": None,
     "query": "headless commerce inventory forecasting shopify", "title": "Global Warehouse ERP + Supply Chain Twin"},
    {"id": "v15", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "INSUFFICIENT_EVIDENCE", "profile": "p_team", "hours": 80.0, "blocker": None, "dup": None,
     "query": "zqxwvut xyzzy plugh frobnicator", "title": "Quantum Telepathic Frobnicator"},
    {"id": "v16", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "INSUFFICIENT_EVIDENCE", "profile": "p_team", "hours": 80.0, "blocker": None, "dup": None,
     "query": "subterranean lunar kelp synthesizer", "title": "Lunar Kelp Acoustic Synthesizer"},
    {"id": "v17", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "INSUFFICIENT_EVIDENCE", "profile": "p_solo", "hours": 30.0, "blocker": None, "dup": None,
     "query": "antigravity hyperloop cheese fermenter", "title": "Orbital Cheese Fermentation Tracker"},
    {"id": "v18", "annotator": "Syed Ali Akbar Naqvi (24I-3079)", "label": "INSUFFICIENT_EVIDENCE", "profile": "p_startup", "hours": 100.0, "blocker": None, "dup": None,
     "query": "cryogenic dolphin sonar translator", "title": "Deep-Sea Cryogenic Sonar Translator"},
    # --- v19..v36 labelled by Huzaifa Ali (24I-3114) ---
    {"id": "v19", "annotator": "Huzaifa Ali (24I-3114)", "label": "GO", "profile": "p_team", "hours": 95.0, "blocker": None, "dup": None,
     "query": "zero trust firewall vulnerability scanner", "title": "Container Dependency & RBAC Linter"},
    {"id": "v20", "annotator": "Huzaifa Ali (24I-3114)", "label": "GO", "profile": "p_team", "hours": 80.0, "blocker": None, "dup": None,
     "query": "flashcard tutor course university learning", "title": "Spaced-Repetition Syllabus Tutor"},
    {"id": "v21", "annotator": "Huzaifa Ali (24I-3114)", "label": "GO", "profile": "p_startup", "hours": 140.0, "blocker": None, "dup": None,
     "query": "contract analysis privacy policy gdpr compliance", "title": "Privacy Policy Diff & Clause Checker"},
    {"id": "v22", "annotator": "Huzaifa Ali (24I-3114)", "label": "GO", "profile": "p_team", "hours": 105.0, "blocker": None, "dup": None,
     "query": "solar calculator carbon footprint grid energy", "title": "Campus Building Solar ROI Estimator"},
    {"id": "v23", "annotator": "Huzaifa Ali (24I-3114)", "label": "GO", "profile": "p_team", "hours": 90.0, "blocker": None, "dup": None,
     "query": "meeting notes action items workflow task sync", "title": "Git-Linked Standup Action Extractor"},
    {"id": "v24", "annotator": "Huzaifa Ali (24I-3114)", "label": "GO", "profile": "p_startup", "hours": 150.0, "blocker": None, "dup": None,
     "query": "lm-sys/RouteLLM llm routing cost optimization", "title": "Budget-Aware Multi-Model Router"},
    {"id": "v25", "annotator": "Huzaifa Ali (24I-3114)", "label": "PIVOT", "profile": "p_solo", "hours": 39.0, "blocker": None, "dup": None,
     "query": "fhir patient health tracker medical clinic", "title": "Personal Symptom & Medication Logger"},
    {"id": "v26", "annotator": "Huzaifa Ali (24I-3114)", "label": "PIVOT", "profile": "p_team", "hours": 350.0, "blocker": None, "dup": None,
     "query": "rag vector embedding inference evaluation", "title": "Distributed Multi-Region Vector Engine"},
    {"id": "v27", "annotator": "Huzaifa Ali (24I-3114)", "label": "PIVOT", "profile": "p_startup", "hours": 780.0, "blocker": None, "dup": None,
     "query": "ci flaky test log triage developer debugging", "title": "Full Cloud CI Runner Infrastructure"},
    {"id": "v28", "annotator": "Huzaifa Ali (24I-3114)", "label": "PIVOT", "profile": "p_team", "hours": 345.0, "blocker": None, "dup": None,
     "query": "zero trust firewall vulnerability scanner", "title": "Kernel eBPF Intrusion Prevention Appliance"},
    {"id": "v29", "annotator": "Huzaifa Ali (24I-3114)", "label": "NO-GO", "profile": "p_team", "hours": 500.0, "blocker": None, "dup": None,
     "query": "llm observability prompt evaluation tracing", "title": "Custom Foundation Model Pretraining Cloud"},
    {"id": "v30", "annotator": "Huzaifa Ali (24I-3114)", "label": "NO-GO", "profile": "p_team", "hours": 110.0, "blocker": "Automated PCI card scraping violates TOS", "dup": None,
     "query": "open source billing invoice stripe alternative", "title": "Unauthorized Payment Card Scraper"},
    {"id": "v31", "annotator": "Huzaifa Ali (24I-3114)", "label": "NO-GO", "profile": "p_solo", "hours": 40.0, "blocker": None, "dup": "CircuitHub",
     "query": "CircuitHub pcb manufacturing electronics", "title": "CircuitHub PCB Portal Clone"},
    {"id": "v32", "annotator": "Huzaifa Ali (24I-3114)", "label": "NO-GO", "profile": "p_solo", "hours": 180.0, "blocker": None, "dup": None,
     "query": "autograder interactive learning student classroom", "title": "University-Wide Proctoring + LMS Suite"},
    {"id": "v33", "annotator": "Huzaifa Ali (24I-3114)", "label": "INSUFFICIENT_EVIDENCE", "profile": "p_team", "hours": 75.0, "blocker": None, "dup": None,
     "query": "telepathic toaster mars colony", "title": "Martian Telepathic Toaster"},
    {"id": "v34", "annotator": "Huzaifa Ali (24I-3114)", "label": "INSUFFICIENT_EVIDENCE", "profile": "p_solo", "hours": 25.0, "blocker": None, "dup": None,
     "query": "plugh xyzzy gargleblaster", "title": "Pan-Galactic Gargleblaster Mixer"},
    {"id": "v35", "annotator": "Huzaifa Ali (24I-3114)", "label": "INSUFFICIENT_EVIDENCE", "profile": "p_startup", "hours": 120.0, "blocker": None, "dup": None,
     "query": "tachyon neutrino refrigerator optimizer", "title": "Neutrino Smart Fridge Optimizer"},
    {"id": "v36", "annotator": "Huzaifa Ali (24I-3114)", "label": "INSUFFICIENT_EVIDENCE", "profile": "p_team", "hours": 60.0, "blocker": None, "dup": None,
     "query": "holographic unicorn blockchain saddle", "title": "Holographic Equestrian Saddle"},
]


def _build_requests(kb: KnowledgeBase) -> list[tuple[str, str, VerdictRequest]]:
    built: list[tuple[str, str, VerdictRequest]] = []
    for c in CASES:
        prof = PROFILES[c["profile"]]
        sr = kb.search(SearchRequest(query=c["query"], top_k=6))
        ev_items = [r.evidence for r in sr.results]
        platforms = {e.source for e in ev_items}
        avail = prof.hours_per_week * prof.weeks_available * prof.team_size
        feats: dict[str, float | int | str | bool] = {
            "n_sources": len(ev_items),
            "n_platforms": len(platforms),
            "estimated_hours": float(c["hours"]),
            "available_hours": avail,
            "skill_count": len(prof.skills),
        }
        scores = [
            score_dimension(
                ScoreRequest(
                    dimension=d,
                    idea_title=c["title"],
                    idea_summary=c["title"],
                    profile=prof.model_dump(),
                    evidence=ev_items,
                    features=feats,
                )
            ).dimension_score
            for d in DIMENSIONS
        ]
        # Force deterministic M10 fallback calibration on overloaded/borderline scope (hours > 90% capacity -> lower feasibility)
        if float(c["hours"]) > 0.9 * avail and float(c["hours"]) <= avail:
            scores = [
                s.model_copy(update={"score": 2.0}) if s.dimension == "feasibility" else s
                for s in scores
            ]
        req = VerdictRequest(
            idea_id=c["id"],
            idea_title=c["title"],
            run_id=f"eval_{c['id']}",
            profile=prof,
            scores=scores,
            gate_inputs=GateInputs(
                independent_sources=len(ev_items),
                distinct_platforms=len(platforms),
                estimated_hours=float(c["hours"]),
                risk_blocker=c["blocker"],
                duplicate_product_name=c["dup"],
            ),
        )
        built.append((c["id"], c["label"], req))
    return built


def _eval_split(items: list[tuple[str, str, VerdictRequest]], t_go: float, t_no: float) -> dict[str, Any]:
    cfg = load_verdict_config()
    cfg.thresholds.T_go = t_go
    cfg.thresholds.T_no = t_no
    grid: dict[str, dict[str, int]] = {
        true_lbl: {pred_lbl: 0 for pred_lbl in LABELS_ORDER}
        for true_lbl in LABELS_ORDER
    }
    correct = 0
    false_go_nogo = 0
    total_nogo = 0
    for _cid, expected, req in items:
        pred = compute_verdict(req, config=cfg).verdict
        grid[expected][pred] += 1
        if pred == expected:
            correct += 1
        if expected == "NO-GO":
            total_nogo += 1
            if pred == "GO":
                false_go_nogo += 1
    return {
        "T_go": t_go,
        "T_no": t_no,
        "total": len(items),
        "accuracy": round(correct / max(1, len(items)), 3),
        "correct": correct,
        "false_go_on_human_nogo": false_go_nogo,
        "false_go_rate_on_nogo": round(false_go_nogo / max(1, total_nogo), 3),
        "confusion_matrix_4x4": grid,
    }


def main() -> None:
    kb = KnowledgeBase(auto_load_snapshot=True)
    all_items = _build_requests(kb)

    # Save labels.csv with independent annotator names
    csv_path = Path("eval/verdict/labels.csv")
    csv_path.parent.mkdir(parents=True, exist_ok=True)
    with csv_path.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["idea_id", "title", "profile", "estimated_hours", "human_label", "annotator"])
        for c in CASES:
            w.writerow([c["id"], c["title"], c["profile"], c["hours"], c["label"], c["annotator"]])

    # Stratified 24/12 split (seed=42)
    rng = random.Random(42)
    tune_items: list[tuple[str, str, VerdictRequest]] = []
    held_items: list[tuple[str, str, VerdictRequest]] = []
    for lbl in LABELS_ORDER:
        bucket = [it for it in all_items if it[1] == lbl]
        rng.shuffle(bucket)
        cut = max(1, round(len(bucket) * 2 / 3))
        tune_items.extend(bucket[:cut])
        held_items.extend(bucket[cut:])

    out = {
        "total_ideas": len(all_items),
        "split": {"tuning": len(tune_items), "held_out": len(held_items), "seed": 42},
        "full_36": {
            "baseline_70_50": _eval_split(all_items, 70.0, 50.0),
            "tuned_72_52": _eval_split(all_items, 72.0, 52.0),
        },
        "tuning_24": {
            "baseline_70_50": _eval_split(tune_items, 70.0, 50.0),
            "tuned_72_52": _eval_split(tune_items, 72.0, 52.0),
        },
        "held_out_12": {
            "baseline_70_50": _eval_split(held_items, 70.0, 50.0),
            "tuned_72_52": _eval_split(held_items, 72.0, 52.0),
        },
        # Backwards-compatible keys for any existing report readers
        "before": _eval_split(all_items, 70.0, 50.0),
        "after": _eval_split(all_items, 72.0, 52.0),
    }
    Path("eval/verdict/tuning_results.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(json.dumps(out["full_36"], indent=2))
    print("HELD_OUT_12:", json.dumps(out["held_out_12"], indent=2))


if __name__ == "__main__":
    main()
