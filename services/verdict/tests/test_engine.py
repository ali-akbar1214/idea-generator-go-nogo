from __future__ import annotations

from fastapi.testclient import TestClient

from config.schemas import (
    DimensionName,
    DimensionScore,
    GateInputs,
    StudentProfile,
    VerdictRequest,
    WhatIfRequest,
)
from services.verdict.src.config import ThresholdsConfig, load_verdict_config
from services.verdict.src.engine import compute_verdict, compute_whatif
from services.verdict.src.main import app


def _make_profile(
    goal: str = "portfolio",
    hours_per_week: float = 10.0,
    weeks_available: float = 12.0,
    team_size: int = 2,
) -> StudentProfile:
    return StudentProfile(
        user_id="u_test",
        skills=["python", "react"],
        hours_per_week=hours_per_week,
        weeks_available=weeks_available,
        team_size=team_size,
        compute="laptop",
        goal=goal,  # type: ignore[arg-type]
        interests=["devtools"],
    )


def _make_scores(
    values: dict[DimensionName, float] | None = None,
    confidence: float = 0.85,
) -> list[DimensionScore]:
    defaults: dict[DimensionName, float] = {
        "demand_pain": 4.0,
        "competition": 4.0,
        "differentiation": 4.0,
        "feasibility": 4.0,
        "risk": 4.0,
        "learning": 4.0,
    }
    if values:
        defaults.update(values)
    return [
        DimensionScore(
            dimension=dim,
            score=val,
            confidence=confidence,
            evidence_ids=[f"card_1#c{idx}"],
            features={},
            reason=f"Evidence for {dim}",
            rubric_version=f"{dim}@v1",
            model="scorer-lora@v1",
        )
        for idx, (dim, val) in enumerate(defaults.items())
    ]


def _make_gates(
    sources: int = 5,
    platforms: int = 2,
    estimated_hours: float = 100.0,
    risk_blocker: str | None = None,
    duplicate_product_name: str | None = None,
) -> GateInputs:
    return GateInputs(
        independent_sources=sources,
        distinct_platforms=platforms,
        estimated_hours=estimated_hours,
        risk_blocker=risk_blocker,
        duplicate_product_name=duplicate_product_name,
    )


def test_worked_example_from_spec() -> None:
    """Verify Section 5.4 worked example: GO + BORDERLINE, then What-If -> STABLE GO."""
    req = VerdictRequest(
        idea_id="idea_worked",
        version=1,
        run_id="run_worked",
        profile=_make_profile(goal="portfolio"),
        scores=_make_scores(
            {
                "demand_pain": 3.5,
                "competition": 2.0,
                "differentiation": 3.0,
                "feasibility": 4.0,
                "risk": 3.5,
                "learning": 4.5,
            },
            confidence=0.8,
        ),
        gate_inputs=_make_gates(sources=5, platforms=2, estimated_hours=100.0),
    )
    cfg = load_verdict_config()
    cfg.thresholds = ThresholdsConfig(T_go=70.0, T_no=50.0, floor=1.5)
    verdict = compute_verdict(req, config=cfg)
    assert verdict.score == 70.5
    assert verdict.verdict == "GO"
    assert verdict.stability == "BORDERLINE"
    assert verdict.sensitivity.runs == 14
    assert verdict.sensitivity.flipped > 0

    # Apply What-If: raise competition from 2.0 to 3.0
    v2 = compute_whatif(WhatIfRequest(base_request=req, overrides={"competition": 3.0}), config=cfg)
    assert v2.version == 2
    assert v2.score == 73.5
    assert v2.verdict == "GO"
    assert v2.stability == "STABLE"


def test_evidence_gate_fail() -> None:
    req = VerdictRequest(
        idea_id="idea_ev",
        run_id="run_ev",
        profile=_make_profile(),
        scores=_make_scores(),
        gate_inputs=_make_gates(sources=2, platforms=2),
    )
    verdict = compute_verdict(req)
    assert verdict.gates["evidence"] == "fail"
    assert verdict.verdict == "INSUFFICIENT_EVIDENCE"


def test_feasibility_gate_fail() -> None:
    # Available: 10 * 12 * 1 = 120h; estimated: 200h
    req = VerdictRequest(
        idea_id="idea_feas",
        run_id="run_feas",
        profile=_make_profile(hours_per_week=10, weeks_available=12, team_size=1),
        scores=_make_scores(),
        gate_inputs=_make_gates(estimated_hours=200.0),
    )
    verdict = compute_verdict(req)
    assert verdict.gates["feasibility"] == "fail"
    assert verdict.verdict == "NO-GO"
    assert "80.0h" in verdict.gate_reasons["feasibility"]


def test_risk_gate_fail() -> None:
    req = VerdictRequest(
        idea_id="idea_risk",
        run_id="run_risk",
        profile=_make_profile(),
        scores=_make_scores(),
        gate_inputs=_make_gates(risk_blocker="Unauthorized PII scraping"),
    )
    verdict = compute_verdict(req)
    assert verdict.gates["risk"] == "fail"
    assert verdict.verdict == "NO-GO"
    assert "Unauthorized PII scraping" in verdict.gate_reasons["risk"]


def test_duplicate_gate_fail_and_differentiation_override() -> None:
    req_fail = VerdictRequest(
        idea_id="idea_dup",
        run_id="run_dup",
        profile=_make_profile(),
        scores=_make_scores({"differentiation": 2.5}),
        gate_inputs=_make_gates(duplicate_product_name="ExistingApp"),
    )
    verdict_fail = compute_verdict(req_fail)
    assert verdict_fail.gates["duplicate"] == "fail"
    assert verdict_fail.verdict == "NO-GO"

    req_pass = VerdictRequest(
        idea_id="idea_dup2",
        run_id="run_dup2",
        profile=_make_profile(),
        scores=_make_scores({"differentiation": 3.0}),
        gate_inputs=_make_gates(duplicate_product_name="ExistingApp"),
    )
    verdict_pass = compute_verdict(req_pass)
    assert verdict_pass.gates["duplicate"] == "pass"
    assert verdict_pass.verdict == "GO"


def test_low_confidence_abstains() -> None:
    req = VerdictRequest(
        idea_id="idea_conf",
        run_id="run_conf",
        profile=_make_profile(),
        scores=_make_scores(confidence=0.2),
        gate_inputs=_make_gates(sources=3, platforms=2),
    )
    verdict = compute_verdict(req)
    assert verdict.confidence < 0.5
    assert verdict.verdict == "INSUFFICIENT_EVIDENCE"


def test_floor_breach_triggers_pivot_not_go() -> None:
    req = VerdictRequest(
        idea_id="idea_floor",
        run_id="run_floor",
        profile=_make_profile(goal="startup"),
        scores=_make_scores(
            {
                "demand_pain": 5.0,
                "competition": 5.0,
                "differentiation": 5.0,
                "feasibility": 1.0,  # < 1.5 floor
                "risk": 5.0,
                "learning": 5.0,
            }
        ),
        gate_inputs=_make_gates(),
    )
    verdict = compute_verdict(req)
    assert verdict.score >= 70.0
    assert verdict.verdict == "PIVOT"
    assert verdict.weakest_dimension == "feasibility"


def test_learning_below_floor_does_not_breach_first_five_floor() -> None:
    req = VerdictRequest(
        idea_id="idea_learn",
        run_id="run_learn",
        profile=_make_profile(goal="startup"),  # learning weight is 5%
        scores=_make_scores(
            {
                "demand_pain": 4.0,
                "competition": 4.0,
                "differentiation": 4.0,
                "feasibility": 4.0,
                "risk": 4.0,
                "learning": 1.0,
            }
        ),
        gate_inputs=_make_gates(),
    )
    verdict = compute_verdict(req)
    assert verdict.verdict == "GO"


def test_challenge_penalty_and_determinism() -> None:
    req = VerdictRequest(
        idea_id="idea_chal",
        run_id="run_chal",
        profile=_make_profile(goal="portfolio"),
        scores=_make_scores(
            {
                "demand_pain": 4.0,
                "competition": 3.5,
                "differentiation": 3.5,
                "feasibility": 4.0,
                "risk": 4.0,
                "learning": 4.0,
            },
            confidence=0.8,
        ),
        gate_inputs=_make_gates(),
        critic_objections_per_dimension={"demand_pain": 2},
    )
    v1 = compute_verdict(req)
    v2 = compute_verdict(req)
    assert v1 == v2
    demand = next(s for s in v1.scores if s.dimension == "demand_pain")
    assert demand.score == 3.0  # 4.0 - min(1.0, 2 * 0.5)
    assert demand.confidence == 0.6  # 0.8 - 2 * 0.1


def test_api_endpoints() -> None:
    client = TestClient(app)
    assert client.get("/health").status_code == 200
    assert client.get("/ready").status_code == 200

    payload = VerdictRequest(
        idea_id="idea_api",
        run_id="run_api",
        profile=_make_profile(),
        scores=_make_scores(),
        gate_inputs=_make_gates(),
    ).model_dump()
    resp = client.post("/verdict", json=payload)
    assert resp.status_code == 200
    assert resp.json()["verdict"] == "GO"
