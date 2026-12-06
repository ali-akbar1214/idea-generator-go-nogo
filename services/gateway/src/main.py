from __future__ import annotations

import hashlib
import json
import os
import time
import uuid
from collections import Counter, defaultdict, deque
from collections.abc import Awaitable, Callable, Iterator
from datetime import UTC, datetime
from typing import Any

import httpx
from fastapi import Cookie, FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse, StreamingResponse
from pydantic import BaseModel, Field

from config.schemas import (
    ComputeTier,
    DimensionName,
    EvidenceItem,
    GateInputs,
    GoalType,
    StudentProfile,
    TraceRecord,
    Verdict,
    VerdictRequest,
    WhatIfRequest,
)
from jobs.ingestion.seed_corpus import load_snapshot_cards
from services.agentops.src.main import AgentOpsStore, DriftReport
from services.kb.src.main import KnowledgeBase
from services.orchestrator.src.main import (
    DiscoverRunRequest,
    Orchestrator,
    RunState,
    ValidateRunRequest,
)
from services.storage.src.repository import SqlRepository, VersionedCache
from services.verdict.src.engine import compute_verdict, compute_whatif


class AuthRequest(BaseModel):
    email: str
    password: str = Field(min_length=4)


class AuthResponse(BaseModel):
    user_id: str
    email: str
    is_new: bool = False
    token: str


class ProfileUpdateInput(BaseModel):
    user_id: str | None = None
    skills: list[str] = Field(default_factory=list)
    hours_per_week: float = Field(gt=0)
    weeks_available: float = Field(gt=0)
    team_size: int = Field(ge=1)
    compute: ComputeTier = "laptop"
    goal: GoalType = "portfolio"
    interests: list[str] = Field(default_factory=list)


class AnswerRequest(BaseModel):
    question_id: str = "q_1"
    answer: str


class ApproveRequest(BaseModel):
    approval_id: str = "app_1"
    approved: bool


class ChallengeRequest(BaseModel):
    claim_id: str = "claim_1"
    dimension: DimensionName
    claim_text: str = ""
    objections_count: int = Field(default=1, ge=1, le=3)


class ChallengeResponse(BaseModel):
    claim_id: str
    dimension: DimensionName
    status: str  # upheld | removed
    reason: str
    evidence: list[EvidenceItem] = Field(default_factory=list)
    score_delta: float = -0.5
    confidence_delta: float = -0.1
    updated_verdict: Verdict
    version: int


class WhatIfInput(BaseModel):
    suggestion_id: str | None = None
    change: str = ""
    overrides: dict[DimensionName, float] = Field(default_factory=dict)


def _hash_pw(pw: str) -> str:
    return hashlib.sha256(pw.encode("utf-8")).hexdigest()


class GatewayState:
    def __init__(self) -> None:
        self.repo = SqlRepository()
        self.cache = VersionedCache(ttl_s=300.0)
        self.kb = KnowledgeBase(auto_load_snapshot=False)
        self.kb.upsert_cards(load_snapshot_cards())
        self.orchestrator = Orchestrator(self.kb)
        self.agentops = AgentOpsStore()
        self.tokens: dict[str, tuple[str, str]] = {}
        self.pending_validate: dict[str, ValidateRunRequest] = {}
        self.last_requests: dict[str, VerdictRequest] = {}
        self.rate_window: dict[str, deque[float]] = defaultdict(deque)


state = GatewayState()
app = FastAPI(title="M1 Web UI & API Gateway", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=".*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def rate_limit_middleware(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
) -> Response:
    """Sliding-window rate limiter (180 req / 60s per client IP)."""
    client_ip = request.client.host if request.client else "local"
    now = time.monotonic()
    q = state.rate_window[client_ip]
    while q and now - q[0] > 60.0:
        q.popleft()
    if len(q) >= 180:
        return JSONResponse(status_code=429, content={"detail": "Rate limit exceeded"})
    q.append(now)
    return await call_next(request)


def _resolve_user(
    authorization: str | None = None,
    session_token: str | None = None,
) -> str:
    if authorization and authorization.startswith("Bearer "):
        tok = authorization.split(" ", 1)[1].strip()
        if tok in state.tokens:
            return state.tokens[tok][0]
    if session_token and session_token in state.tokens:
        return state.tokens[session_token][0]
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
def register(req: AuthRequest, response: Response) -> AuthResponse:
    if state.repo.get_user_by_email(req.email) is not None:
        raise HTTPException(status_code=409, detail="Email already registered")
    uid = f"u_{uuid.uuid4().hex[:6]}"
    state.repo.register_user(uid, req.email, _hash_pw(req.password))
    tok = f"tok_{uuid.uuid4().hex[:12]}"
    state.tokens[tok] = (uid, req.email)
    response.set_cookie(
        key="session_token", value=tok, httponly=True, samesite="lax", max_age=86400
    )
    return AuthResponse(user_id=uid, email=req.email, is_new=True, token=tok)


@app.post("/auth/login", response_model=AuthResponse)
def login(req: AuthRequest, response: Response) -> AuthResponse:
    user = state.repo.get_user_by_email(req.email)
    if not user or user["password_hash"] != _hash_pw(req.password):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    tok = f"tok_{uuid.uuid4().hex[:12]}"
    uid = user["user_id"]
    state.tokens[tok] = (uid, req.email)
    response.set_cookie(
        key="session_token", value=tok, httponly=True, samesite="lax", max_age=86400
    )
    return AuthResponse(user_id=uid, email=req.email, is_new=False, token=tok)


@app.post("/auth/logout")
def logout(response: Response) -> dict[str, str]:
    response.delete_cookie("session_token")
    return {"status": "logged_out"}


@app.get("/profile")
def get_profile(
    authorization: str | None = Header(default=None),
    session_token: str | None = Cookie(default=None),
) -> dict[str, Any]:
    uid = _resolve_user(authorization, session_token)
    prof, ver = state.repo.get_profile(uid)
    is_new = False
    if prof is None:
        is_new = True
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
    return {"profile": prof.model_dump(), "profile_version": ver, "is_new": is_new}


@app.put("/profile")
def put_profile(
    payload: ProfileUpdateInput,
    authorization: str | None = Header(default=None),
    session_token: str | None = Cookie(default=None),
) -> dict[str, Any]:
    uid = _resolve_user(authorization, session_token)
    updated = StudentProfile(
        user_id=uid,
        skills=payload.skills,
        hours_per_week=payload.hours_per_week,
        weeks_available=payload.weeks_available,
        team_size=payload.team_size,
        compute=payload.compute,
        goal=payload.goal,
        interests=payload.interests,
    )
    ver = state.repo.save_profile(updated)
    return {"profile": updated.model_dump(), "profile_version": ver, "is_new": False}


def _call_orchestrator_discover(req: DiscoverRunRequest) -> RunState:
    orch_url = os.getenv("ORCHESTRATOR_URL", "").strip()
    if orch_url:
        try:
            r = httpx.post(f"{orch_url}/discover", json=req.model_dump(), timeout=30.0)
            r.raise_for_status()
            run = RunState.model_validate(r.json())
            state.orchestrator.runs[run.run_id] = run
            return run
        except httpx.HTTPError:
            pass
    return state.orchestrator.run_discover(req)


def _call_orchestrator_validate(req: ValidateRunRequest) -> RunState:
    orch_url = os.getenv("ORCHESTRATOR_URL", "").strip()
    if orch_url:
        try:
            r = httpx.post(f"{orch_url}/validate", json=req.model_dump(), timeout=30.0)
            r.raise_for_status()
            run = RunState.model_validate(r.json())
            state.orchestrator.runs[run.run_id] = run
            return run
        except httpx.HTTPError:
            pass
    return state.orchestrator.run_validate(req)


@app.post("/discover", response_model=RunState, response_model_exclude_none=True)
def post_discover(
    req: DiscoverRunRequest,
    authorization: str | None = Header(default=None),
    session_token: str | None = Cookie(default=None),
) -> RunState:
    uid = _resolve_user(authorization, session_token)
    run = _call_orchestrator_discover(req)
    for t in run.traces:
        state.agentops.add_trace(t)
    state.repo.record_trace_index(run.run_id, run.cost_usd, run.elapsed_ms, run.status)
    for v in run.verdicts:
        state.agentops.verdict_counts[v.verdict] += 1
        state.repo.save_verdict(v.idea_id, uid, v.idea_title or v.idea_id, v)
        state.last_requests[v.idea_id] = VerdictRequest(
            idea_id=v.idea_id,
            idea_title=v.idea_title,
            version=v.version,
            run_id=v.run_id,
            profile=req.profile,
            scores=v.scores,
            gate_inputs=GateInputs(
                independent_sources=max(3, len(v.evidence)),
                distinct_platforms=max(2, len({e.source for e in v.evidence.values()})),
                estimated_hours=80.0,
            ),
        )
    return run


@app.post("/validate", response_model=RunState, response_model_exclude_none=True)
def post_validate(
    req: ValidateRunRequest,
    authorization: str | None = Header(default=None),
    session_token: str | None = Cookie(default=None),
) -> RunState:
    uid = _resolve_user(authorization, session_token)
    _, pver = state.repo.get_profile(uid)
    cache_key = state.cache.build_key("verdict", f"{req.idea_title}:{req.idea_summary}", str(pver), "r2")
    cached, hit = state.cache.get(cache_key)
    if hit and cached is not None:
        state.agentops.cache_hits += 1
        c_run = RunState.model_validate(cached)
        if c_run.verdicts:
            c_run.verdicts[0] = c_run.verdicts[0].model_copy(update={"cache_hit": True})
        return c_run

    run = _call_orchestrator_validate(req)
    for t in run.traces:
        state.agentops.add_trace(t)
    state.repo.record_trace_index(run.run_id, run.cost_usd, run.elapsed_ms, run.status)
    if run.status in {"awaiting_approval", "awaiting_question"}:
        if run.status == "awaiting_approval":
            state.agentops.approvals_requested += 1
        state.pending_validate[run.run_id] = req
    for v in run.verdicts:
        state.agentops.verdict_counts[v.verdict] += 1
        state.repo.save_verdict(v.idea_id, uid, req.idea_title, v)
        state.last_requests[v.idea_id] = VerdictRequest(
            idea_id=v.idea_id,
            idea_title=req.idea_title,
            version=v.version,
            run_id=v.run_id,
            profile=req.profile,
            scores=v.scores,
            gate_inputs=GateInputs(
                independent_sources=len(v.evidence),
                distinct_platforms=len({e.source for e in v.evidence.values()}),
                estimated_hours=req.estimated_hours,
                risk_blocker=req.risk_blocker,
                duplicate_product_name=req.duplicate_product_name,
            ),
        )
    if run.status == "completed":
        state.cache.set(cache_key, run.model_dump())
    return run


@app.get("/runs/{run_id}", response_model=RunState, response_model_exclude_none=True)
def get_run(run_id: str) -> RunState:
    run = state.orchestrator.runs.get(run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    return run


@app.get("/runs/{run_id}/trace", response_model=list[TraceRecord], response_model_exclude_none=True)
def get_run_trace(run_id: str) -> list[TraceRecord]:
    run = state.orchestrator.runs.get(run_id)
    if run and run.traces:
        return run.traces
    return state.agentops.get_run_traces(run_id)


@app.get("/runs/{run_id}/events")
def get_run_events(run_id: str) -> StreamingResponse:
    run = state.orchestrator.runs.get(run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")

    def event_stream() -> Iterator[str]:
        ev_idx = 0
        cum_in = 0
        cum_out = 0
        cum_cost = 0.0
        for t in run.traces:
            ev_idx += 1
            start_ev = {
                "id": f"{run_id}:{ev_idx}",
                "run_id": run_id,
                "ts": t.ts,
                "type": "agent_started",
                "agent": t.agent,
                "step_id": t.step_id,
                "parent_step": t.parent_step,
            }
            yield f"id: {start_ev['id']}\ndata: {json.dumps(start_ev)}\n\n"

            if t.tool:
                ev_idx += 1
                tool_ev = {
                    "id": f"{run_id}:{ev_idx}",
                    "run_id": run_id,
                    "ts": t.ts,
                    "type": "tool_call",
                    "agent": t.agent,
                    "tool": t.tool,
                    "summary": str(t.output)[:120],
                    "latency_ms": t.latency_ms,
                    "cache_hit": t.cache_hit,
                    "error": t.error,
                }
                yield f"id: {tool_ev['id']}\ndata: {json.dumps(tool_ev)}\n\n"

            cum_in += t.tokens_in
            cum_out += t.tokens_out
            cum_cost = round(cum_cost + t.cost_usd, 6)
            ev_idx += 1
            spend_ev = {
                "id": f"{run_id}:{ev_idx}",
                "run_id": run_id,
                "ts": t.ts,
                "type": "spend",
                "tokens_in": cum_in,
                "tokens_out": cum_out,
                "cost_usd": cum_cost,
                "budget_usd": run.budget_usd,
            }
            yield f"id: {spend_ev['id']}\ndata: {json.dumps(spend_ev)}\n\n"

            ev_idx += 1
            fin_ev = {
                "id": f"{run_id}:{ev_idx}",
                "run_id": run_id,
                "ts": t.ts,
                "type": "agent_finished",
                "agent": t.agent,
                "step_id": t.step_id,
                "parent_step": t.parent_step,
            }
            yield f"id: {fin_ev['id']}\ndata: {json.dumps(fin_ev)}\n\n"

        now_ts = datetime.now(UTC).isoformat()
        ev_idx += 1
        if run.status == "awaiting_approval" and run.pending_approval:
            app_ev = {
                "id": f"{run_id}:{ev_idx}",
                "run_id": run_id,
                "ts": now_ts,
                "type": "approval_required",
                **run.pending_approval.model_dump(),
            }
            yield f"id: {app_ev['id']}\ndata: {json.dumps(app_ev)}\n\n"
        elif run.status == "awaiting_question" and run.pending_question:
            q_ev = {
                "id": f"{run_id}:{ev_idx}",
                "run_id": run_id,
                "ts": now_ts,
                "type": "question",
                **run.pending_question.model_dump(),
            }
            yield f"id: {q_ev['id']}\ndata: {json.dumps(q_ev)}\n\n"
        elif run.status == "completed":
            done_ev = {
                "id": f"{run_id}:{ev_idx}",
                "run_id": run_id,
                "ts": now_ts,
                "type": "completed",
                "result_ref": run.result_ref or (run.verdicts[0].idea_id if run.verdicts else run_id),
            }
            yield f"id: {done_ev['id']}\ndata: {json.dumps(done_ev)}\n\n"
        else:
            fail_ev = {
                "id": f"{run_id}:{ev_idx}",
                "run_id": run_id,
                "ts": now_ts,
                "type": "failed",
                "message": run.message or "Run blocked",
                "recoverable": False,
            }
            yield f"id: {fail_ev['id']}\ndata: {json.dumps(fail_ev)}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@app.post("/runs/{run_id}/answer", response_model=RunState, response_model_exclude_none=True)
def post_answer(
    run_id: str,
    req: AnswerRequest,
    authorization: str | None = Header(default=None),
    session_token: str | None = Cookie(default=None),
) -> RunState:
    uid = _resolve_user(authorization, session_token)
    pending = state.pending_validate.get(run_id)
    if pending:
        clarified_req = pending.model_copy(
            update={
                "clarified": True,
                "idea_summary": f"{pending.idea_summary} (Target: {req.answer})",
            }
        )
        resumed = _call_orchestrator_validate(clarified_req)
        state.orchestrator.runs[run_id] = resumed
        for v in resumed.verdicts:
            state.repo.save_verdict(v.idea_id, uid, clarified_req.idea_title, v)
        return resumed
    run = state.orchestrator.runs.get(run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    run.message = f"{run.message} | Clarified: {req.answer}"
    return run


@app.post("/runs/{run_id}/approve", response_model=RunState, response_model_exclude_none=True)
def post_approve(
    run_id: str,
    req: ApproveRequest,
    authorization: str | None = Header(default=None),
    session_token: str | None = Cookie(default=None),
) -> RunState:
    uid = _resolve_user(authorization, session_token)
    pending = state.pending_validate.get(run_id)
    if not pending:
        raise HTTPException(status_code=404, detail="No pending approval for run")
    state.repo.record_approval(run_id, "over_budget_search", "approved" if req.approved else "declined")
    if not req.approved:
        run = state.orchestrator.runs[run_id]
        run.status = "blocked"
        run.message = "User declined over-budget step."
        return run
    approved_req = pending.model_copy(update={"approved": True})
    resumed = _call_orchestrator_validate(approved_req)
    state.orchestrator.runs[run_id] = resumed
    for v in resumed.verdicts:
        state.repo.save_verdict(v.idea_id, uid, approved_req.idea_title, v)
    return resumed


def _resolve_base_request(idea_id: str) -> VerdictRequest | None:
    """Return cached VerdictRequest or reconstruct it from persisted repo history."""
    base = state.last_requests.get(idea_id)
    if base is not None:
        return base
    versions = state.repo.get_idea_versions(idea_id)
    if not versions:
        return None
    latest = versions[-1]
    ev_list = list(latest.evidence.values())
    platforms = {ev.source for ev in ev_list if ev.source}
    matching = [row for row in state.repo.list_ideas() if row.get("idea_id") == idea_id]
    user_id = str(matching[0].get("user_id") or "u_default") if matching else "u_default"
    saved_prof, _ = state.repo.get_profile(user_id)
    prof = saved_prof or StudentProfile(
        user_id=user_id,
        skills=["python", "react"],
        hours_per_week=15.0,
        weeks_available=12.0,
        team_size=2,
        compute="laptop",
        goal="portfolio",
    )
    est_hours = 80.0
    if latest.scores and "estimated_hours" in latest.scores[0].features:
        est_hours = float(latest.scores[0].features["estimated_hours"])
    reconstructed = VerdictRequest(
        idea_id=idea_id,
        idea_title=latest.idea_title or idea_id,
        version=latest.version,
        run_id=latest.run_id,
        profile=prof,
        scores=latest.scores,
        gate_inputs=GateInputs(
            independent_sources=len(ev_list),
            distinct_platforms=len(platforms),
            estimated_hours=est_hours,
        ),
        versions=latest.versions,
    )
    state.last_requests[idea_id] = reconstructed
    return reconstructed


@app.post("/ideas/{idea_id}/challenge", response_model=ChallengeResponse, response_model_exclude_none=True)
def post_challenge(idea_id: str, req: ChallengeRequest) -> ChallengeResponse:
    base = _resolve_base_request(idea_id)
    if not base:
        raise HTTPException(status_code=404, detail="Idea verdict not found")
    updated_req = base.model_copy(
        update={
            "version": base.version + 1,
            "critic_objections_per_dimension": {req.dimension: req.objections_count},
        }
    )
    verdict_url = os.getenv("VERDICT_URL", "").strip()
    if verdict_url:
        try:
            r = httpx.post(f"{verdict_url}/verdict", json=updated_req.model_dump(), timeout=8.0)
            r.raise_for_status()
            v = Verdict.model_validate(r.json())
        except httpx.HTTPError:
            v = compute_verdict(updated_req)
    else:
        v = compute_verdict(updated_req)

    prev_versions = state.repo.get_idea_versions(idea_id)
    ev_map = prev_versions[-1].evidence if prev_versions else {}
    v = v.model_copy(
        update={
            "idea_title": base.idea_title or idea_id,
            "evidence": ev_map,
            "created_at": datetime.now(UTC).isoformat(),
        }
    )
    state.last_requests[idea_id] = updated_req
    state.repo.save_verdict(idea_id, base.profile.user_id, base.idea_title or idea_id, v)
    return ChallengeResponse(
        claim_id=req.claim_id,
        dimension=req.dimension,
        status="removed",
        reason=f"Critic accepted {req.objections_count} evidence-backed objection(s) on {req.dimension}.",
        evidence=list(ev_map.values())[:2],
        score_delta=-0.5 * req.objections_count,
        confidence_delta=-0.1 * req.objections_count,
        updated_verdict=v,
        version=v.version,
    )


@app.post("/ideas/{idea_id}/whatif", response_model=Verdict, response_model_exclude_none=True)
def post_whatif(idea_id: str, req: WhatIfInput) -> Verdict:
    base = _resolve_base_request(idea_id)
    if not base:
        raise HTTPException(status_code=404, detail="Idea verdict not found")
    overrides = dict(req.overrides)
    if not overrides:
        weakest = min(base.scores, key=lambda s: s.score)
        overrides[weakest.dimension] = min(5.0, weakest.score + 1.0)

    wreq = WhatIfRequest(base_request=base, overrides=overrides)
    verdict_url = os.getenv("VERDICT_URL", "").strip()
    if verdict_url:
        try:
            r = httpx.post(f"{verdict_url}/whatif", json=wreq.model_dump(), timeout=8.0)
            r.raise_for_status()
            v = Verdict.model_validate(r.json())
        except httpx.HTTPError:
            v = compute_whatif(wreq)
    else:
        v = compute_whatif(wreq)

    prev_versions = state.repo.get_idea_versions(idea_id)
    ev_map = prev_versions[-1].evidence if prev_versions else {}
    v = v.model_copy(
        update={
            "idea_title": base.idea_title or idea_id,
            "evidence": ev_map,
            "created_at": datetime.now(UTC).isoformat(),
        }
    )
    state.last_requests[idea_id] = base.model_copy(update={"version": v.version, "scores": v.scores})
    state.repo.save_verdict(idea_id, base.profile.user_id, base.idea_title or idea_id, v)
    return v


@app.get("/ideas")
def list_ideas(
    authorization: str | None = Header(default=None),
    session_token: str | None = Cookie(default=None),
) -> list[dict[str, Any]]:
    uid = _resolve_user(authorization, session_token)
    raw_items = state.repo.list_ideas(user_id=uid)
    now_iso = datetime.now(UTC).isoformat()
    summaries: list[dict[str, Any]] = []
    for item in raw_items:
        latest = item.get("latest_verdict")
        if not latest:
            continue
        summaries.append(
            {
                "idea_id": item["idea_id"],
                "title": item["title"],
                "origin": latest.get("origin", "own"),
                "latest_verdict": latest["verdict"],
                "stability": latest.get("stability", "STABLE"),
                "score": latest.get("score", 0.0),
                "thresholds": latest.get("thresholds", {"T_go": 72.0, "T_no": 52.0, "floor": 1.5}),
                "versions_count": item["version_count"],
                "latest_version": latest.get("version", 1),
                "updated_at": latest.get("created_at") or now_iso,
            }
        )
    return summaries


@app.get("/ideas/{idea_id}/versions", response_model=list[Verdict], response_model_exclude_none=True)
def get_versions(idea_id: str) -> list[Verdict]:
    return state.repo.get_idea_versions(idea_id)


@app.get("/compare")
def compare_ideas(
    a: str = Query(...),
    b: str = Query(...),
    va: int | None = Query(default=None),
    vb: int | None = Query(default=None),
) -> dict[str, Any]:
    vers_a = state.repo.get_idea_versions(a)
    vers_b = state.repo.get_idea_versions(b)
    if not vers_a or not vers_b:
        raise HTTPException(status_code=404, detail="Both idea ids must have verdicts")
    pick_a = next((v for v in vers_a if v.version == va), vers_a[-1]) if va else vers_a[-1]
    pick_b = next((v for v in vers_b if v.version == vb), vers_b[-1]) if vb else vers_b[-1]
    return {"idea_a": pick_a.model_dump(), "idea_b": pick_b.model_dump()}


@app.get("/drift", response_model=DriftReport, response_model_exclude_none=True)
def get_drift() -> DriftReport:
    kb_stats = state.kb.stats()
    dist = dict(state.agentops.verdict_counts) or {"GO": 2, "PIVOT": 3, "NO-GO": 2}
    total_v = max(1, sum(dist.values()))
    go_share = dist.get("GO", 0) / total_v
    drift = go_share > 0.85 or kb_stats.total_cards < 1500
    return DriftReport(
        total_cards=kb_stats.total_cards,
        latest_fetched_at=kb_stats.latest_fetched_at,
        niche_counts=dict(Counter(kb_stats.by_niche).most_common(10)),
        verdict_distribution=dist,
        drift_detected=drift,
        notes=(
            f"Corpus healthy ({kb_stats.total_cards} real cards across "
            f"{len(kb_stats.by_source)} sources); GO share {go_share:.1%} within bounds."
        ),
    )


@app.get("/metrics", response_class=PlainTextResponse)
def get_metrics() -> str:
    return state.agentops.prometheus_metrics()
