from __future__ import annotations

import re

from fastapi import FastAPI
from pydantic import BaseModel, Field

INJECTION_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions?", re.IGNORECASE),
    re.compile(r"disregard\s+(all\s+)?(previous|prior|above)\s+instructions?", re.IGNORECASE),
    re.compile(r"<\s*\|?\s*(system|im_start|im_end)\s*\|?\s*>", re.IGNORECASE),
    re.compile(r"override\s+(the\s+)?(verdict|score|rubric)", re.IGNORECASE),
]


class ClaimItem(BaseModel):
    claim_id: str
    text: str
    evidence_ids: list[str] = Field(default_factory=list)


class CheckRequest(BaseModel):
    claims: list[ClaimItem]
    known_evidence_ids: set[str] = Field(default_factory=set)


class ClaimResult(BaseModel):
    claim_id: str
    supported: bool
    reason: str
    valid_evidence_ids: list[str] = Field(default_factory=list)


class CheckResponse(BaseModel):
    results: list[ClaimResult]


class GuardRequest(BaseModel):
    user_input: str
    estimated_cost_usd: float = 0.0
    budget_limit_usd: float = 0.50
    approved: bool = False


class GuardResponse(BaseModel):
    allowed: bool
    requires_approval: bool = False
    blocked_reason: str | None = None


def check_claims(req: CheckRequest) -> CheckResponse:
    results: list[ClaimResult] = []
    for claim in req.claims:
        valid_ids = [
            eid
            for eid in claim.evidence_ids
            if eid and (not req.known_evidence_ids or eid in req.known_evidence_ids)
        ]
        if not valid_ids:
            results.append(
                ClaimResult(
                    claim_id=claim.claim_id,
                    supported=False,
                    reason="No valid evidence_ids cited; claim discarded.",
                    valid_evidence_ids=[],
                )
            )
        else:
            results.append(
                ClaimResult(
                    claim_id=claim.claim_id,
                    supported=True,
                    reason=f"Supported by {len(valid_ids)} evidence item(s).",
                    valid_evidence_ids=valid_ids,
                )
            )
    return CheckResponse(results=results)


def evaluate_guard(req: GuardRequest) -> GuardResponse:
    if len(req.user_input.strip()) < 3:
        return GuardResponse(allowed=False, blocked_reason="Input too short.")
    for pat in INJECTION_PATTERNS:
        if pat.search(req.user_input):
            return GuardResponse(
                allowed=False,
                blocked_reason="Prompt injection attempt detected in input rail.",
            )
    if req.estimated_cost_usd > req.budget_limit_usd and not req.approved:
        return GuardResponse(
            allowed=False,
            requires_approval=True,
            blocked_reason=(
                f"Estimated cost ${req.estimated_cost_usd:.3f} exceeds budget "
                f"${req.budget_limit_usd:.3f}; awaiting user approval."
            ),
        )
    return GuardResponse(allowed=True)


app = FastAPI(title="M12 Critic and Guardrails", version="1.0.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/check", response_model=CheckResponse)
def post_check(req: CheckRequest) -> CheckResponse:
    return check_claims(req)


@app.post("/guard", response_model=GuardResponse)
def post_guard(req: GuardRequest) -> GuardResponse:
    return evaluate_guard(req)
