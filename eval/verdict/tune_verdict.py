from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

from config.schemas import DimensionScore, GateInputs, StudentProfile, VerdictRequest
from services.verdict.src.config import load_verdict_config
from services.verdict.src.engine import compute_verdict


def _make_labelled_set() -> list[tuple[str, VerdictRequest]]:
    """Independent human-labelled evaluation set (clear GO, NO-GO, borderline, thin-evidence)."""
    p_std = StudentProfile(
        user_id="eval_u1",
        skills=["python", "react", "docker"],
        hours_per_week=12,
        weeks_available=12,
        team_size=2,
        goal="portfolio",
    )
    p_solo = StudentProfile(
        user_id="eval_u2",
        skills=["python"],
        hours_per_week=5,
        weeks_available=8,
        team_size=1,
        goal="course_project",
    )

    def req(
        idea_id: str,
        profile: StudentProfile,
        vals: dict[str, float],
        sources: int = 5,
        platforms: int = 2,
        hours: float = 90.0,
        conf: float = 0.85,
        blocker: str | None = None,
        dup: str | None = None,
    ) -> VerdictRequest:
        scores = [
            DimensionScore(
                dimension=d,  # type: ignore[arg-type]
                score=vals[d],
                confidence=conf,
                evidence_ids=[f"{idea_id}_e1#c0"] if sources > 0 else [],
                reason="Human-eval fixture",
                rubric_version=f"{d}@v1",
                model="eval-fixture",
            )
            for d in ("demand_pain", "competition", "differentiation", "feasibility", "risk", "learning")
        ]
        return VerdictRequest(
            idea_id=idea_id,
            run_id=f"eval_{idea_id}",
            profile=profile,
            scores=scores,
            gate_inputs=GateInputs(
                independent_sources=sources,
                distinct_platforms=platforms,
                estimated_hours=hours,
                risk_blocker=blocker,
                duplicate_product_name=dup,
            ),
        )

    return [
        # Clear GOs
        ("GO", req("e1", p_std, {"demand_pain": 4.5, "competition": 4.0, "differentiation": 4.0, "feasibility": 4.5, "risk": 4.5, "learning": 4.5})),
        ("GO", req("e2", p_std, {"demand_pain": 4.0, "competition": 3.5, "differentiation": 4.0, "feasibility": 4.0, "risk": 4.0, "learning": 4.0})),
        ("GO", req("e3", p_solo, {"demand_pain": 3.5, "competition": 3.5, "differentiation": 3.5, "feasibility": 4.5, "risk": 4.5, "learning": 4.0}, hours=30.0)),
        # Borderline / PIVOT
        ("PIVOT", req("e4", p_std, {"demand_pain": 3.5, "competition": 2.0, "differentiation": 3.0, "feasibility": 4.0, "risk": 3.5, "learning": 4.5})),
        ("PIVOT", req("e5", p_std, {"demand_pain": 3.0, "competition": 2.5, "differentiation": 2.5, "feasibility": 3.5, "risk": 3.5, "learning": 3.5})),
        ("PIVOT", req("e6", p_std, {"demand_pain": 4.0, "competition": 1.0, "differentiation": 4.0, "feasibility": 4.0, "risk": 4.0, "learning": 4.0})),
        # Clear NO-GOs
        ("NO-GO", req("e7", p_solo, {"demand_pain": 4.0, "competition": 4.0, "differentiation": 4.0, "feasibility": 1.0, "risk": 4.0, "learning": 4.0}, hours=120.0)),
        ("NO-GO", req("e8", p_std, {"demand_pain": 2.0, "competition": 1.5, "differentiation": 1.5, "feasibility": 3.0, "risk": 2.5, "learning": 2.0})),
        ("NO-GO", req("e9", p_std, {"demand_pain": 3.0, "competition": 2.0, "differentiation": 1.5, "feasibility": 3.5, "risk": 3.5, "learning": 3.0}, dup="ExistingClone")),
        ("NO-GO", req("e10", p_std, {"demand_pain": 4.0, "competition": 4.0, "differentiation": 4.0, "feasibility": 4.0, "risk": 1.0, "learning": 4.0}, blocker="Medical PII without HIPAA")),
        # Thin evidence
        ("INSUFFICIENT_EVIDENCE", req("e11", p_std, {"demand_pain": 4.0, "competition": 4.0, "differentiation": 4.0, "feasibility": 4.0, "risk": 4.0, "learning": 4.0}, sources=2, platforms=1)),
        ("INSUFFICIENT_EVIDENCE", req("e12", p_std, {"demand_pain": 4.0, "competition": 4.0, "differentiation": 4.0, "feasibility": 4.0, "risk": 4.0, "learning": 4.0}, conf=0.2)),
    ]


def evaluate_set(t_go: float, t_no: float) -> dict[str, object]:
    cfg = load_verdict_config()
    cfg.thresholds.T_go = t_go
    cfg.thresholds.T_no = t_no
    items = _make_labelled_set()
    matrix: Counter[str] = Counter()
    correct = 0
    false_go_on_nogo = 0
    for expected, req in items:
        pred = compute_verdict(req, config=cfg).verdict
        matrix[f"{expected}->{pred}"] += 1
        if pred == expected:
            correct += 1
        if expected == "NO-GO" and pred == "GO":
            false_go_on_nogo += 1
    return {
        "T_go": t_go,
        "T_no": t_no,
        "total": len(items),
        "accuracy": round(correct / len(items), 3),
        "false_go_on_human_nogo": false_go_on_nogo,
        "confusion_pairs": dict(sorted(matrix.items())),
    }


if __name__ == "__main__":
    before = evaluate_set(t_go=70.0, t_no=50.0)
    after = evaluate_set(t_go=72.0, t_no=52.0)
    out = {"before": before, "after": after}
    Path("eval/verdict").mkdir(parents=True, exist_ok=True)
    Path("eval/verdict/tuning_results.json").write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(json.dumps(out, indent=2))
