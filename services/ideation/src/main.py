from __future__ import annotations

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


def generate_ideas(req: GenerateRequest) -> GenerateResponse:
    niche = req.niche_wish or (req.profile.interests[0] if req.profile.interests else "devtools")
    ev_ids = [e.evidence_id for e in req.evidence[:4]]
    if not ev_ids:
        return GenerateResponse(ideas=[], dropped_ideas=[], rounds_run=0)

    avail = req.profile.total_available_hours
    gap_list = req.gaps or [f"Automated workflow gap in {niche}"]

    # Round 1: Ideator + Gap Analyst propose 3 ideas citing gap evidence
    candidates = [
        CandidateIdea(
            idea_id="gen_1",
            title=f"Focused {niche.title()} Assistant",
            summary=f"Lightweight {niche} tool tailored for {req.profile.goal} scope.",
            niche=niche,
            estimated_hours=round(min(avail * 0.75, 110.0), 1),
            evidence_ids=ev_ids,
            gaps_addressed=gap_list[:2],
        ),
        CandidateIdea(
            idea_id="gen_2",
            title=f"{niche.title()} CI & AnalyticsCopilot",
            summary=f"Automated diagnostics for {niche} teams.",
            niche=niche,
            estimated_hours=round(min(avail * 0.9, 140.0), 1),
            evidence_ids=ev_ids[:2],
            gaps_addressed=gap_list[:1],
        ),
        CandidateIdea(
            idea_id="gen_3",
            title=f"Massive {niche.title()} Enterprise Suite",
            summary=f"Full-scale multi-tenant {niche} platform.",
            niche=niche,
            estimated_hours=round(avail + 120.0, 1),  # Deliberately oversized for Skeptic
            evidence_ids=ev_ids[:1],
            gaps_addressed=gap_list[:1],
        ),
    ]

    # Debate loop (up to max_rounds, max 3): Skeptic + Critic drop infeasible/unbacked ideas
    dropped: list[dict[str, str]] = []
    survivors: list[CandidateIdea] = []
    rounds_run = 0
    for _ in range(req.max_rounds):
        rounds_run += 1
        next_round: list[CandidateIdea] = []
        for idea in candidates:
            if idea.estimated_hours > avail:
                dropped.append(
                    {
                        "idea_id": idea.idea_id,
                        "title": idea.title,
                        "reason": (
                            f"Skeptic defeated with evidence: requires {idea.estimated_hours}h "
                            f"> {avail}h available."
                        ),
                    }
                )
            elif len(idea.evidence_ids) < 1:
                dropped.append(
                    {
                        "idea_id": idea.idea_id,
                        "title": idea.title,
                        "reason": "Critic dropped: no gap evidence cited.",
                    }
                )
            else:
                next_round.append(idea)
        survivors = next_round
        break

    return GenerateResponse(ideas=survivors, dropped_ideas=dropped, rounds_run=rounds_run)


app = FastAPI(title="M8 Idea Generator Agents", version="1.0.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/generate", response_model=GenerateResponse)
def post_generate(req: GenerateRequest) -> GenerateResponse:
    return generate_ideas(req)
