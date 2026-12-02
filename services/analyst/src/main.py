from __future__ import annotations

from collections import Counter, defaultdict

from fastapi import FastAPI
from pydantic import BaseModel, Field

from config.schemas import IdeaCard


class NicheTrend(BaseModel):
    niche: str
    size: int
    monthly_series: dict[str, int]
    trend_slope: float
    status: str  # rising | flat | saturated
    gaps: list[str]
    sample_card_ids: list[str]


class AnalyzeRequest(BaseModel):
    cards: list[IdeaCard]


class AnalyzeResponse(BaseModel):
    niches: list[NicheTrend] = Field(default_factory=list)


def analyze_niches(cards: list[IdeaCard]) -> AnalyzeResponse:
    by_niche: dict[str, list[IdeaCard]] = defaultdict(list)
    for card in cards:
        niche = card.niche_tags[0] if card.niche_tags else "general"
        by_niche[niche].append(card)

    trends: list[NicheTrend] = []
    for niche, group in sorted(by_niche.items()):
        monthly: Counter[str] = Counter()
        for c in group:
            month = c.published_at[:7] if len(c.published_at) >= 7 else "unknown"
            monthly[month] += 1

        sorted_months = sorted(m for m in monthly if m != "unknown")
        if len(sorted_months) >= 2:
            mid = len(sorted_months) // 2
            first_half = sum(monthly[m] for m in sorted_months[:mid]) / max(1, mid)
            second_half = sum(monthly[m] for m in sorted_months[mid:]) / max(
                1, len(sorted_months) - mid
            )
            slope = round((second_half - first_half) / max(1.0, first_half), 3)
        else:
            slope = 0.0

        if slope >= 0.15:
            status = "rising"
        elif len(group) >= 150 and slope <= 0.0:
            status = "saturated"
        else:
            status = "flat"

        gaps = [
            f"Missing automated workflow integration in {niche}",
            f"Limited solo-developer / low-compute tooling in {niche}",
        ]
        trends.append(
            NicheTrend(
                niche=niche,
                size=len(group),
                monthly_series=dict(sorted(monthly.items())),
                trend_slope=slope,
                status=status,
                gaps=gaps,
                sample_card_ids=[c.id for c in group[:5]],
            )
        )

    return AnalyzeResponse(niches=trends)


app = FastAPI(title="M7 Niche and Trend Analyst", version="1.0.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/analyze", response_model=AnalyzeResponse)
def post_analyze(req: AnalyzeRequest) -> AnalyzeResponse:
    return analyze_niches(req.cards)
