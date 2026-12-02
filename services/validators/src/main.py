from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from typing import Any

from fastapi import FastAPI
from pydantic import BaseModel, Field

from config.schemas import DimensionName, DimensionScore, EvidenceItem, StudentProfile
from services.scorer.src.main import ScoreRequest, score_dimension


class ValidateScoresRequest(BaseModel):
    idea_title: str
    idea_summary: str
    profile: StudentProfile
    evidence: list[EvidenceItem] = Field(default_factory=list)
    computed_features: dict[str, Any] = Field(default_factory=dict)
    rubric_version: str = "1"


class ValidateScoresResponse(BaseModel):
    scores: list[DimensionScore]
    fallbacks_used: int


def _score_one(dim: DimensionName, req: ValidateScoresRequest) -> tuple[DimensionScore, bool]:
    res = score_dimension(
        ScoreRequest(
            dimension=dim,
            rubric_version=req.rubric_version,
            idea_title=req.idea_title,
            idea_summary=req.idea_summary,
            profile=req.profile,
            evidence=req.evidence,
            features=req.computed_features,
        )
    )
    return res.dimension_score, res.fallback_used


def run_parallel_scorers(req: ValidateScoresRequest) -> ValidateScoresResponse:
    """Run the 4 validation scorer groups in parallel."""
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


app = FastAPI(title="M9 Validation Agents", version="1.0.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/validate_scores", response_model=ValidateScoresResponse)
def post_validate_scores(req: ValidateScoresRequest) -> ValidateScoresResponse:
    return run_parallel_scorers(req)
