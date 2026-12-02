from __future__ import annotations

import hashlib
import json
import uuid
from collections.abc import Iterator
from typing import Any

from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse, StreamingResponse
from pydantic import BaseModel, Field

from config.schemas import (
    DimensionName,
    GateInputs,
    StudentProfile,
    Verdict,
    VerdictRequest,
    WhatIfRequest,
)
from jobs.ingestion.seed_corpus import generate_seed_cards
from services.agentops.src.main import AgentOpsStore
from services.kb.src.main import KnowledgeBase
from services.orchestrator.src.main import (
    DiscoverRunRequest,
    Orchestrator,
    RunState,
    ValidateRunRequest,
)
from services.storage.src.repository import InMemoryRepository, VersionedCache
from services.verdict.src.engine import compute_verdict, compute_whatif


class AuthRequest(BaseModel):
    email: str
    password: str = Field(min_length=4)


class AuthResponse(BaseModel):
    user_id: str
    token: str


class AnswerRequest(BaseModel):
    answer: str


class ApproveRequest(BaseModel):
    approved: bool


class ChallengeRequest(BaseModel):
    dimension: DimensionName
    objections_count: int = Field(default=1, ge=1, le=3)


class WhatIfInput(BaseModel):
    overrides: dict[DimensionName, float]


def _hash_pw(pw: str) -> str:
    return hashlib.sha256(pw.encode("utf-8")).hexdigest()


class GatewayState:
    def __init__(self) -> None:
        self.repo = InMemoryRepository()
        self.cache = VersionedCache(ttl_s=300.0)
        self.kb = KnowledgeBase()
        self.kb.upsert_cards(generate_seed_cards(1520))
        self.orchestrator = Orchestrator(self.kb)
        self.agentops = AgentOpsStore()
        self.tokens: dict[str, str] = {}
        self.pending_validate: dict[str, ValidateRunRequest] = {}
        self.last_requests: dict[str, VerdictRequest] = {}


state = GatewayState()
app = FastAPI(title="M1 Web UI & API Gateway", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _resolve_user(authorization: str | None) -> str:
    if authorization and authorization.startswith("Bearer "):
        tok = authorization.split(" ", 1)[1].strip()
        if tok in state.tokens:
            return state.tokens[tok]
    return "u_demo"


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    if state.kb.stats().total_cards == 0:
        raise HTTPException(status_code=503, detail="KB empty")
    return {"status": "ready"}


@app.post("/auth/register", response_model=AuthResponse)
def register(req: AuthRequest) -> AuthResponse:
    if req.email in state.repo.users:
        raise HTTPException(status_code=409, detail="Email already registered")
    uid = f"u_{uuid.uuid4().hex[:6]}"
    state.repo.register_user(uid, req.email, _hash_pw(req.password))
    tok = f"tok_{uuid.uuid4().hex[:12]}"
    state.tokens[tok] = uid
    return AuthResponse(user_id=uid, token=tok)


@app.post("/auth/login", response_model=AuthResponse)
def login(req: AuthRequest) -> AuthResponse:
    user = state.repo.users.get(req.email)
    if not user or user["password_hash"] != _hash_pw(req.password):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    tok = f"tok_{uuid.uuid4().hex[:12]}"
    state.tokens[tok] = user["user_id"]
    return AuthResponse(user_id=user["user_id"], token=tok)


@app.get("/profile")
def get_profile(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    uid = _resolve_user(authorization)
    prof, ver = state.repo.get_profile(uid)
    if prof is None:
        prof = StudentProfile(
            user_id=uid,
            skills=["python", "react"],
            hours_per_week=10,
            weeks_available=12,
            team_size=2,
            goal="portfolio",
            interests=["devtools"],
        )
        ver = state.repo.save_profile(prof)
    return {"profile": prof.model_dump(), "profile_version": ver}


@app.put("/profile")
def put_profile(
    profile: StudentProfile,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    uid = _resolve_user(authorization)
    updated = profile.model_copy(update={"user_id": uid})
    ver = state.repo.save_profile(updated)
    return {"profile": updated.model_dump(), "profile_version": ver}


@app.post("/discover", response_model=RunState)
def post_discover(
    req: DiscoverRunRequest,
    authorization: str | None = Header(default=None),
) -> RunState:
    uid = _resolve_user(authorization)
    run = state.orchestrator.run_discover(req)
    for t in run.traces:
        state.agentops.add_trace(t)
    for v in run.verdicts:
        state.repo.save_verdict(v.idea_id, uid, v.idea_id, v)
    return run


@app.post("/validate", response_model=RunState)
def post_validate(
    req: ValidateRunRequest,
    authorization: str | None = Header(default=None),
) -> RunState:
    uid = _resolve_user(authorization)
    _, pver = state.repo.get_profile(uid)
    cache_key = state.cache.build_key("verdict", req.idea_title, str(pver), "r1")
    cached, hit = state.cache.get(cache_key)
    if hit and cached is not None:
        return RunState.model_validate(cached)

    run = state.orchestrator.run_validate(req)
    for t in run.traces:
        state.agentops.add_trace(t)
    if run.status == "awaiting_approval":
        state.agentops.approvals_requested += 1
        state.pending_validate[run.run_id] = req
    for v in run.verdicts:
        state.repo.save_verdict(v.idea_id, uid, req.idea_title, v)
        state.last_requests[v.idea_id] = VerdictRequest(
            idea_id=v.idea_id,
            version=v.version,
            run_id=v.run_id,
            profile=req.profile,
            scores=v.scores,
            gate_inputs=GateInputs(
                independent_sources=max(3, len(v.scores[0].evidence_ids) + 2),
                distinct_platforms=2,
                estimated_hours=req.estimated_hours,
                risk_blocker=req.risk_blocker,
                duplicate_product_name=req.duplicate_product_name,
            ),
        )
    if run.status == "completed":
        state.cache.set(cache_key, run.model_dump())
    return run


@app.get("/runs/{run_id}", response_model=RunState)
def get_run(run_id: str) -> RunState:
    run = state.orchestrator.runs.get(run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    return run


@app.get("/runs/{run_id}/events")
def get_run_events(run_id: str) -> StreamingResponse:
    run = state.orchestrator.runs.get(run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")

    def event_stream() -> Iterator[str]:
        for t in run.traces:
            yield f"data: {json.dumps(t.model_dump())}\n\n"
        yield f"data: {json.dumps({'status': run.status, 'cost_usd': run.cost_usd})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@app.post("/runs/{run_id}/answer", response_model=RunState)
def post_answer(run_id: str, req: AnswerRequest) -> RunState:
    run = state.orchestrator.runs.get(run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    run.message = f"{run.message} | Clarified: {req.answer}"
    return run


@app.post("/runs/{run_id}/approve", response_model=RunState)
def post_approve(run_id: str, req: ApproveRequest) -> RunState:
    pending = state.pending_validate.get(run_id)
    if not pending:
        raise HTTPException(status_code=404, detail="No pending approval for run")
    if not req.approved:
        run = state.orchestrator.runs[run_id]
        run.status = "blocked"
        run.message = "User declined over-budget step."
        return run
    approved_req = pending.model_copy(update={"approved": True})
    return state.orchestrator.run_validate(approved_req)


@app.post("/ideas/{idea_id}/challenge", response_model=Verdict)
def post_challenge(idea_id: str, req: ChallengeRequest) -> Verdict:
    base = state.last_requests.get(idea_id)
    if not base:
        raise HTTPException(status_code=404, detail="Idea verdict not found")
    updated_req = base.model_copy(
        update={
            "version": base.version + 1,
            "critic_objections_per_dimension": {req.dimension: req.objections_count},
        }
    )
    v = compute_verdict(updated_req)
    state.last_requests[idea_id] = updated_req
    state.repo.save_verdict(idea_id, base.profile.user_id, idea_id, v)
    return v


@app.post("/ideas/{idea_id}/whatif", response_model=Verdict)
def post_whatif(idea_id: str, req: WhatIfInput) -> Verdict:
    base = state.last_requests.get(idea_id)
    if not base:
        raise HTTPException(status_code=404, detail="Idea verdict not found")
    v = compute_whatif(WhatIfRequest(base_request=base, overrides=req.overrides))
    state.last_requests[idea_id] = base.model_copy(update={"version": v.version, "scores": v.scores})
    state.repo.save_verdict(idea_id, base.profile.user_id, idea_id, v)
    return v


@app.get("/ideas")
def list_ideas(authorization: str | None = Header(default=None)) -> list[dict[str, Any]]:
    uid = _resolve_user(authorization)
    return state.repo.list_ideas(user_id=uid)


@app.get("/ideas/{idea_id}/versions", response_model=list[Verdict])
def get_versions(idea_id: str) -> list[Verdict]:
    return state.repo.get_idea_versions(idea_id)


@app.get("/compare")
def compare_ideas(
    a: str = Query(...),
    b: str = Query(...),
) -> dict[str, Any]:
    va = state.repo.get_idea_versions(a)
    vb = state.repo.get_idea_versions(b)
    if not va or not vb:
        raise HTTPException(status_code=404, detail="Both idea ids must have verdicts")
    return {"idea_a": va[-1].model_dump(), "idea_b": vb[-1].model_dump()}


@app.get("/metrics", response_class=PlainTextResponse)
def get_metrics() -> str:
    return state.agentops.prometheus_metrics()
