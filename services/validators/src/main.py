from __future__ import annotations

import os
from concurrent.futures import ThreadPoolExecutor

import httpx
from fastapi import FastAPI
from pydantic import BaseModel, Field

from config.schemas import DimensionName, DimensionScore, EvidenceItem, StudentProfile
from services.scorer.src.main import ScoreRequest, ScoreResponse, score_dimension


class ValidateScoresRequest(BaseModel):
    idea_title: str
    idea_summary: str
    profile: StudentProfile
    evidence: list[EvidenceItem] = Field(default_factory=list)
    computed_features: dict[str, float | int | str | bool] = Field(default_factory=dict)
    rubric_version: str = "2"


class ValidateScoresResponse(BaseModel):
    scores: list[DimensionScore]
    fallbacks_used: int


def _score_one(dim: DimensionName, req: ValidateScoresRequest) -> tuple[DimensionScore, bool]:
    sreq = ScoreRequest(
        dimension=dim,
        rubric_version=req.rubric_version,
        idea_title=req.idea_title,
        idea_summary=req.idea_summary,
        profile=req.profile,
        evidence=req.evidence,
        features=req.computed_features,
    )
    scorer_url = os.getenv("SCORER_URL", "").strip()
    if scorer_url:
        try:
            r = httpx.post(f"{scorer_url}/score", json=sreq.model_dump(), timeout=15.0)
            r.raise_for_status()
            parsed = ScoreResponse.model_validate(r.json())
            return parsed.dimension_score, parsed.fallback_used
        except httpx.HTTPError:
            pass
    res = score_dimension(sreq)
    return res.dimension_score, res.fallback_used


def run_parallel_scorers(req: ValidateScoresRequest) -> ValidateScoresResponse:
    """Run the validation scorers in parallel across M10."""
    dimensions: list[DimensionName] = [
        "demand_pain",
        "competition",
        "differentiation",
        "feasibility",
        "risk",
        "learning",
    ]
    scores: list[DimensionScore] = []
    fallbacks = 0
    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = [pool.submit(_score_one, dim, req) for dim in dimensions]
        for fut in futures:
            sc, fb = fut.result()
            scores.append(sc)
            if fb:
                fallbacks += 1
    return ValidateScoresResponse(scores=scores, fallbacks_used=fallbacks)


app = FastAPI(title="M9 Validation Agents", version="2.0.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/validate_scores", response_model=ValidateScoresResponse)
def post_validate_scores(req: ValidateScoresRequest) -> ValidateScoresResponse:
    return run_parallel_scorers(req)
