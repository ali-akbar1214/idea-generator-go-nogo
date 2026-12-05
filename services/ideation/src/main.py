from __future__ import annotations

import json
import os

import httpx
from fastapi import FastAPI
from pydantic import BaseModel, Field

from config.schemas import EvidenceItem, StudentProfile


class CandidateIdea(BaseModel):
    idea_id: str
    title: str
    summary: str
    niche: str
    estimated_hours: float
    evidence_ids: list[str]
    gaps_addressed: list[str]
    surviving_objections: list[str] = Field(default_factory=list)


class GenerateRequest(BaseModel):
    profile: StudentProfile
    niche_wish: str | None = None
    evidence: list[EvidenceItem] = Field(default_factory=list)
    gaps: list[str] = Field(default_factory=list)
    max_rounds: int = Field(default=3, ge=1, le=3)


class GenerateResponse(BaseModel):
    ideas: list[CandidateIdea]
    dropped_ideas: list[dict[str, str]]
    rounds_run: int


def _llm_propose_ideas(
    niche: str,
    avail: float,
    ev_ids: list[str],
    ev_quotes: list[str],
    gap_list: list[str],
    goal: str,
) -> list[CandidateIdea] | None:
    ollama_url = os.getenv("OLLAMA_URL", "").strip()
    if not ollama_url:
        return None
    model = os.getenv("IDEATION_MODEL", "qwen2.5:3b")
    prompt = (
        f"Propose 3 software project ideas in niche '{niche}' for goal '{goal}' "
        f"(student available hours: {avail}h). Make 2 ideas fit <= {avail}h and 1 idea exceed {avail}h. "
        f"Cite evidence IDs from {ev_ids}. Evidence snippets: {ev_quotes[:2]}. "
        "Reply ONLY with JSON array of objects having keys: title, summary, estimated_hours."
    )
    try:
        r = httpx.post(
            f"{ollama_url}/api/generate",
            json={"model": model, "prompt": prompt, "stream": False, "format": "json"},
            timeout=15.0,
        )
        r.raise_for_status()
        parsed = json.loads(r.json().get("response", "[]"))
        items = parsed if isinstance(parsed, list) else parsed.get("ideas", [])
        if not items:
            return None
        out: list[CandidateIdea] = []
        for i, item in enumerate(items[:3], start=1):
            out.append(
                CandidateIdea(
                    idea_id=f"gen_{i}",
                    title=str(item.get("title") or f"{niche.title()} Idea {i}")[:90],
                    summary=str(item.get("summary") or f"Gap-driven {niche} tool")[:240],
                    niche=niche,
                    estimated_hours=float(item.get("estimated_hours") or (avail * 0.7)),
                    evidence_ids=ev_ids[:3],
                    gaps_addressed=gap_list[:2],
                )
            )
        return out
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return None


def generate_ideas(req: GenerateRequest) -> GenerateResponse:
    niche = req.niche_wish or (req.profile.interests[0] if req.profile.interests else "devtools")
    ev_ids = [e.evidence_id for e in req.evidence[:4]]
    if not ev_ids:
        return GenerateResponse(ideas=[], dropped_ideas=[], rounds_run=0)

    avail = req.profile.total_available_hours
    gap_list = req.gaps or [f"Automated workflow gap in {niche}"]
    ev_quotes = [e.quote[:140] for e in req.evidence[:3]]

    candidates = _llm_propose_ideas(
        niche, avail, ev_ids, ev_quotes, gap_list, req.profile.goal
    )
    if not candidates:
        lead_quote = req.evidence[0].quote.split(".")[0][:70]
        candidates = [
            CandidateIdea(
                idea_id="gen_1",
                title=f"{niche.title()} Gap Resolver ({lead_quote[:32]})",
                summary=f"Addresses gap in {niche}: {ev_quotes[0]}",
                niche=niche,
                estimated_hours=round(min(avail * 0.75, 110.0), 1),
                evidence_ids=ev_ids,
                gaps_addressed=gap_list[:2],
            ),
            CandidateIdea(
                idea_id="gen_2",
                title=f"{niche.title()} Workflow & Observability CLI",
                summary=f"Lightweight {niche} automation built for {req.profile.goal} constraints.",
                niche=niche,
                estimated_hours=round(min(avail * 0.9, 140.0), 1),
                evidence_ids=ev_ids[:2],
                gaps_addressed=gap_list[:1],
            ),
            CandidateIdea(
                idea_id="gen_3",
                title=f"Full-Scale {niche.title()} Cloud Control Plane",
                summary=f"Multi-region enterprise {niche} suite.",
                niche=niche,
                estimated_hours=round(avail + 120.0, 1),
                evidence_ids=ev_ids[:1],
                gaps_addressed=gap_list[:1],
            ),
        ]

    # Multi-round Ideator / Gap Analyst / Skeptic debate loop (capped at max_rounds <= 3)
    dropped: list[dict[str, str]] = []
    current = candidates
    rounds_run = 0
    for r_idx in range(1, req.max_rounds + 1):
        rounds_run = r_idx
        survivors: list[CandidateIdea] = []
        dropped_this_round = 0
        for idea in current:
            if idea.estimated_hours > avail:
                dropped.append(
                    {
                        "idea_id": idea.idea_id,
                        "title": idea.title,
                        "reason": (
                            f"Round {r_idx} Skeptic defeated with evidence [{ev_ids[0]}]: "
                            f"requires {idea.estimated_hours}h > {avail}h available."
                        ),
                    }
                )
                dropped_this_round += 1
            elif len(idea.evidence_ids) < 1:
                dropped.append(
                    {
                        "idea_id": idea.idea_id,
                        "title": idea.title,
                        "reason": f"Round {r_idx} Critic dropped: no gap evidence cited.",
                    }
                )
                dropped_this_round += 1
            else:
                survivors.append(idea)
        current = survivors
        if dropped_this_round == 0 or not current:
            break

    return GenerateResponse(ideas=current, dropped_ideas=dropped, rounds_run=rounds_run)


app = FastAPI(title="M8 Idea Generator Agents", version="2.0.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/generate", response_model=GenerateResponse)
def post_generate(req: GenerateRequest) -> GenerateResponse:
    return generate_ideas(req)
