from __future__ import annotations

import json
import os

import httpx
from fastapi import FastAPI
from pydantic import BaseModel, Field, ValidationError

from config.schemas import DimensionName, DimensionScore, EvidenceItem, StudentProfile


class ScoreRequest(BaseModel):
    dimension: DimensionName
    rubric_version: str = "2"
    idea_title: str
    idea_summary: str
    profile: StudentProfile
    evidence: list[EvidenceItem] = Field(default_factory=list)
    features: dict[str, float | int | str | bool] = Field(default_factory=dict)
    simulate_invalid_json: bool = False


class ScoreResponse(BaseModel):
    dimension_score: DimensionScore
    fallback_used: bool = False
    retries: int = 0


def _ollama_score(req: ScoreRequest, model_name: str) -> str | None:
    ollama_url = os.getenv("OLLAMA_URL", "").strip()
    if not ollama_url:
        return None
    ev_text = " ".join(f"[{e.evidence_id}] {e.quote[:160]}" for e in req.evidence[:4])
    prompt = (
        f"Score the project idea on dimension '{req.dimension}' (0.0 to 5.0, higher is better for student) "
        f"using rubric {req.dimension}@v{req.rubric_version}.\n"
        f"IDEA: {req.idea_title} - {req.idea_summary}\n"
        f"STUDENT HOURS AVAILABLE: {req.profile.total_available_hours}h, GOAL: {req.profile.goal}\n"
        f"COMPUTED FEATURES: {json.dumps(req.features)}\n"
        f"EVIDENCE: {ev_text}\n"
        "Reply ONLY with JSON matching: "
        '{"score": 3.5, "confidence": 0.8, "evidence_ids": ["..."], "reason": "..."}'
    )
    try:
        r = httpx.post(
            f"{ollama_url}/api/generate",
            json={"model": model_name, "prompt": prompt, "stream": False, "format": "json"},
            timeout=15.0,
        )
        r.raise_for_status()
        obj = json.loads(r.json().get("response", "{}"))
        valid_ev = {e.evidence_id for e in req.evidence}
        cited = [eid for eid in (obj.get("evidence_ids") or []) if eid in valid_ev]
        if not cited and req.evidence:
            cited = [req.evidence[0].evidence_id]
        return json.dumps(
            {
                "dimension": req.dimension,
                "score": float(obj.get("score", 3.0)),
                "confidence": float(obj.get("confidence", 0.78)),
                "evidence_ids": cited,
                "features": req.features,
                "reason": str(obj.get("reason") or f"Scored {req.dimension} citing {', '.join(cited)}."),
                "rubric_version": f"{req.dimension}@v{req.rubric_version}",
                "model": model_name,
            }
        )
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return None


def _local_lora_infer(req: ScoreRequest) -> str:
    """Fine-tuned LoRA scorer container inference (Ollama GGUF when configured, rubric engine offline)."""
    if req.simulate_invalid_json:
        return "{bad json"

    model_name = os.getenv("SCORER_MODEL_NAME", "rubric-heuristic@v1")
    llm_raw = _ollama_score(req, model_name)
    if llm_raw is not None:
        return llm_raw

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
                "model": model_name,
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
        skill_cnt = int(req.features.get("skill_count", len(req.profile.skills)))
        base = min(5.0, 3.5 + 0.25 * skill_cnt)

    return json.dumps(
        {
            "dimension": req.dimension,
            "score": round(min(5.0, max(0.0, base)), 2),
            "confidence": 0.84 if len(ev_ids) >= 2 else 0.58,
            "evidence_ids": ev_ids,
            "features": req.features,
            "reason": f"Scored {req.dimension} citing {', '.join(ev_ids)}.",
            "rubric_version": f"{req.dimension}@v{req.rubric_version}",
            "model": model_name,
        }
    )


def _hosted_fallback_infer(req: ScoreRequest) -> DimensionScore:
    fallback_model = os.getenv("HOSTED_LLM_MODEL", "hosted-fallback")
    llm_raw = _ollama_score(req, fallback_model)
    if llm_raw is not None:
        try:
            return DimensionScore.model_validate_json(llm_raw)
        except ValidationError:
            pass
    ev_ids = [e.evidence_id for e in req.evidence[:3]]
    return DimensionScore(
        dimension=req.dimension,
        score=3.0 if ev_ids else 0.0,
        confidence=0.75 if ev_ids else 0.0,
        evidence_ids=ev_ids,
        features=req.features,
        reason=f"Hosted fallback scored {req.dimension} citing {', '.join(ev_ids) or 'none'}.",
        rubric_version=f"{req.dimension}@v{req.rubric_version}",
        model=fallback_model,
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


app = FastAPI(title="M10 Scoring Model", version="2.0.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/score", response_model=ScoreResponse)
def post_score(req: ScoreRequest) -> ScoreResponse:
    return score_dimension(req)
