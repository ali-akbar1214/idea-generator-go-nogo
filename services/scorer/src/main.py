from __future__ import annotations

import json
import os
from typing import Any

from fastapi import FastAPI
from pydantic import BaseModel, Field, ValidationError

from config.schemas import DimensionName, DimensionScore, EvidenceItem, StudentProfile


class ScoreRequest(BaseModel):
    dimension: DimensionName
    rubric_version: str = "1"
    idea_title: str
    idea_summary: str
    profile: StudentProfile
    evidence: list[EvidenceItem] = Field(default_factory=list)
    features: dict[str, Any] = Field(default_factory=dict)
    simulate_invalid_json: bool = False


class ScoreResponse(BaseModel):
    dimension_score: DimensionScore
    fallback_used: bool = False
    retries: int = 0


def _local_lora_infer(req: ScoreRequest) -> str:
    """Simulated/local LoRA 1.5B scorer output (replaced by llama.cpp/Ollama in prod)."""
    if req.simulate_invalid_json:
        return "{bad json"

    ev_ids = [e.evidence_id for e in req.evidence[:3]]
    if not ev_ids:
        return json.dumps(
            {
                "dimension": req.dimension,
                "score": 0.0,
                "confidence": 0.0,
                "evidence_ids": [],
                "features": req.features,
                "reason": "Abstaining: no evidence items provided.",
                "rubric_version": f"{req.dimension}@v{req.rubric_version}",
                "model": "scorer-lora@v1",
            }
        )

    base = 3.5 if len(ev_ids) >= 2 else 2.5
    if req.dimension == "feasibility":
        est = float(req.features.get("estimated_hours", 80.0))
        avail = req.profile.total_available_hours
        base = 4.5 if est <= avail * 0.7 else (3.5 if est <= avail else 1.0)
    elif req.dimension == "demand_pain":
        n_src = int(req.features.get("n_sources", len(ev_ids)))
        base = min(5.0, 2.0 + 0.6 * n_src)
    elif req.dimension == "learning":
        overlap = len(set(req.profile.skills) & set(req.features.get("target_skills", [])))
        base = min(5.0, 3.5 + 0.5 * overlap)

    return json.dumps(
        {
            "dimension": req.dimension,
            "score": round(min(5.0, max(0.0, base)), 2),
            "confidence": 0.82 if len(ev_ids) >= 2 else 0.55,
            "evidence_ids": ev_ids,
            "features": req.features,
            "reason": f"Scored {req.dimension} citing {', '.join(ev_ids)}.",
            "rubric_version": f"{req.dimension}@v{req.rubric_version}",
            "model": os.getenv("SCORER_MODEL_NAME", "scorer-lora@v1"),
        }
    )


def _hosted_fallback_infer(req: ScoreRequest) -> DimensionScore:
    ev_ids = [e.evidence_id for e in req.evidence[:3]]
    return DimensionScore(
        dimension=req.dimension,
        score=3.0 if ev_ids else 0.0,
        confidence=0.75 if ev_ids else 0.0,
        evidence_ids=ev_ids,
        features=req.features,
        reason=f"Hosted fallback scored {req.dimension} citing {', '.join(ev_ids) or 'none'}.",
        rubric_version=f"{req.dimension}@v{req.rubric_version}",
        model=os.getenv("HOSTED_LLM_MODEL", "hosted-fallback"),
    )


def score_dimension(req: ScoreRequest) -> ScoreResponse:
    """Validate scorer JSON; retry once on invalid output, then fall back to hosted model."""
    retries = 0
    for attempt in range(2):
        raw = _local_lora_infer(req)
        try:
            parsed = DimensionScore.model_validate_json(raw)
            if not parsed.evidence_ids:
                parsed = parsed.model_copy(update={"confidence": 0.0})
            return ScoreResponse(dimension_score=parsed, fallback_used=False, retries=retries)
        except (ValidationError, ValueError):
            if attempt == 0:
                retries += 1
                continue
    fallback_score = _hosted_fallback_infer(req)
    return ScoreResponse(dimension_score=fallback_score, fallback_used=True, retries=retries)


app = FastAPI(title="M10 Scoring Model", version="1.0.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/score", response_model=ScoreResponse)
def post_score(req: ScoreRequest) -> ScoreResponse:
    return score_dimension(req)
