from __future__ import annotations

import os
import time
import uuid
from datetime import UTC, datetime
from typing import Any

import httpx
from fastapi import FastAPI
from pydantic import BaseModel, Field

from config.schemas import (
    EvidenceItem,
    GateInputs,
    StudentProfile,
    TraceRecord,
    Verdict,
    VerdictRequest,
)
from services.analyst.src.main import AnalyzeResponse, analyze_niches
from services.critic.src.main import GuardRequest, GuardResponse, evaluate_guard
from services.ideation.src.main import GenerateRequest, GenerateResponse, generate_ideas
from services.kb.src.main import KnowledgeBase, SearchRequest, SearchResponse
from services.validators.src.main import (
    ValidateScoresRequest,
    ValidateScoresResponse,
    run_parallel_scorers,
)
from services.verdict.src.engine import compute_verdict


class QuestionPayload(BaseModel):
    question_id: str
    text: str
    why_it_matters: str
    input_type: str = "text"
    options: list[str] = Field(default_factory=list)


class ApprovalPayload(BaseModel):
    approval_id: str
    action: str
    estimated_cost_usd: float
    spent_usd: float
    budget_usd: float


class DefeatedIdea(BaseModel):
    idea_id: str
    title: str
    objection: str
    round: int = 1
    evidence_ids: list[str] = Field(default_factory=list)


class DiscoverRunRequest(BaseModel):
    profile: StudentProfile
    niche_wish: str | None = None
    budget_limit_usd: float = 0.50
    approved: bool = False


class ValidateRunRequest(BaseModel):
    idea_id: str | None = None
    idea_title: str = "Untitled Idea"
    idea_summary: str
    estimated_hours: float = 80.0
    profile: StudentProfile
    budget_limit_usd: float = 0.50
    approved: bool = False
    clarified: bool = False
    deeper_search: bool = False
    risk_blocker: str | None = None
    duplicate_product_name: str | None = None


class RunState(BaseModel):
    run_id: str
    workflow: str
    status: str  # running | awaiting_question | awaiting_approval | completed | blocked | failed
    message: str = ""
    verdicts: list[Verdict] = Field(default_factory=list)
    defeated_ideas: list[DefeatedIdea] = Field(default_factory=list)
    traces: list[TraceRecord] = Field(default_factory=list)
    cost_usd: float = 0.0
    budget_usd: float = 0.50
    tokens_in: int = 0
    tokens_out: int = 0
    elapsed_ms: float = 0.0
    debate_round: int = 1
    debate_max_rounds: int = 3
    pending_question: QuestionPayload | None = None
    pending_approval: ApprovalPayload | None = None
    result_ref: str | None = None


def _now_iso() -> str:
    return datetime.now(UTC).isoformat()


class Orchestrator:
    """Supervisor state machine that calls M6, M7, M8, M9, M11, M12, M13 over HTTP when configured."""

    def __init__(self, kb: KnowledgeBase | None = None) -> None:
        self.kb = kb or KnowledgeBase(auto_load_snapshot=True)
        self.runs: dict[str, RunState] = {}

    def _emit_trace_http(self, rec: TraceRecord) -> None:
        agentops_url = os.getenv("AGENTOPS_URL", "").strip()
        if agentops_url:
            try:
                httpx.post(f"{agentops_url}/trace", json=rec.model_dump(), timeout=3.0)
            except httpx.HTTPError:
                pass

    def _trace(
        self,
        run_id: str,
        step_id: int,
        agent: str,
        kind: str,
        tool: str | None,
        inp: Any,
        out: Any,
        cost_usd: float = 0.0002,
        latency_ms: float = 35.0,
    ) -> TraceRecord:
        rec = TraceRecord(
            run_id=run_id,
            step_id=step_id,
            parent_step=step_id - 1 if step_id > 1 else None,
            agent=agent,
            kind=kind,  # type: ignore[arg-type]
            tool=tool,
            input=inp,
            output=out,
            tokens_in=280,
            tokens_out=110,
            cost_usd=cost_usd,
            latency_ms=round(latency_ms, 2),
            ts=_now_iso(),
        )
        self._emit_trace_http(rec)
        return rec

    def _call_guard(self, req: GuardRequest) -> GuardResponse:
        critic_url = os.getenv("CRITIC_URL", "").strip()
        if critic_url:
            try:
                r = httpx.post(f"{critic_url}/guard", json=req.model_dump(), timeout=5.0)
                r.raise_for_status()
                return GuardResponse.model_validate(r.json())
            except httpx.HTTPError:
                pass
        return evaluate_guard(req)

    def _call_kb_search(self, query: str, top_k: int = 6) -> list[EvidenceItem]:
        kb_url = os.getenv("KB_URL", "").strip()
        sreq = SearchRequest(query=query, top_k=top_k)
        if kb_url:
            try:
                r = httpx.post(f"{kb_url}/search", json=sreq.model_dump(), timeout=8.0)
                r.raise_for_status()
                parsed = SearchResponse.model_validate(r.json())
                return [item.evidence for item in parsed.results]
            except httpx.HTTPError:
                pass
        return [item.evidence for item in self.kb.search(sreq).results]

    def _call_validators(self, vreq: ValidateScoresRequest) -> ValidateScoresResponse:
        val_url = os.getenv("VALIDATORS_URL", "").strip()
        if val_url:
            try:
                r = httpx.post(f"{val_url}/validate_scores", json=vreq.model_dump(), timeout=20.0)
                r.raise_for_status()
                return ValidateScoresResponse.model_validate(r.json())
            except httpx.HTTPError:
                pass
        return run_parallel_scorers(vreq)

    def _call_verdict(self, vreq: VerdictRequest) -> Verdict:
        verdict_url = os.getenv("VERDICT_URL", "").strip()
        if verdict_url:
            try:
                r = httpx.post(f"{verdict_url}/verdict", json=vreq.model_dump(), timeout=8.0)
                r.raise_for_status()
                return Verdict.model_validate(r.json())
            except httpx.HTTPError:
                pass
        return compute_verdict(vreq)

    def _call_analyst(self) -> list[str]:
        analyst_url = os.getenv("ANALYST_URL", "").strip()
        sample_cards = list(self.kb.cards.values())[:250]
        if analyst_url and sample_cards:
            try:
                r = httpx.post(
                    f"{analyst_url}/analyze",
                    json={"cards": [c.model_dump() for c in sample_cards]},
                    timeout=10.0,
                )
                r.raise_for_status()
                parsed = AnalyzeResponse.model_validate(r.json())
                return [g for n in parsed.niches[:3] for g in n.gaps]
            except httpx.HTTPError:
                pass
        analysis = analyze_niches(sample_cards)
        return [g for n in analysis.niches[:3] for g in n.gaps]

    def _call_ideation(self, greq: GenerateRequest) -> GenerateResponse:
        ideation_url = os.getenv("IDEATION_URL", "").strip()
        if ideation_url:
            try:
                r = httpx.post(f"{ideation_url}/generate", json=greq.model_dump(), timeout=15.0)
                r.raise_for_status()
                return GenerateResponse.model_validate(r.json())
            except httpx.HTTPError:
                pass
        return generate_ideas(greq)

    def run_validate(self, req: ValidateRunRequest, origin: str = "own") -> RunState:
        t0 = time.perf_counter()
        run_id = f"run_{uuid.uuid4().hex[:8]}"
        traces: list[TraceRecord] = []
        est_cost = 0.65 if req.deeper_search else 0.05

        # 1. Input rail & budget check (M12)
        ts0 = time.perf_counter()
        guard = self._call_guard(
            GuardRequest(
                user_input=f"{req.idea_title} {req.idea_summary}",
                estimated_cost_usd=est_cost,
                budget_limit_usd=req.budget_limit_usd,
                approved=req.approved,
            )
        )
        traces.append(
            self._trace(
                run_id,
                1,
                "critic_guard",
                "decision",
                "guard",
                req.idea_title,
                guard.model_dump(),
                latency_ms=(time.perf_counter() - ts0) * 1000,
            )
        )
        if not guard.allowed:
            status = "awaiting_approval" if guard.requires_approval else "blocked"
            pending_app = (
                ApprovalPayload(
                    approval_id=f"app_{run_id}",
                    action="Deep multi-source scout & rubric scoring",
                    estimated_cost_usd=est_cost,
                    spent_usd=0.0002,
                    budget_usd=req.budget_limit_usd,
                )
                if guard.requires_approval
                else None
            )
            state = RunState(
                run_id=run_id,
                workflow="validate",
                status=status,
                message=guard.blocked_reason or "Blocked by guardrails",
                traces=traces,
                cost_usd=0.0002,
                budget_usd=req.budget_limit_usd,
                pending_approval=pending_app,
            )
            self.runs[run_id] = state
            return state

        # Optional clarifying question check (U5) if summary is ambiguous/requests clarify
        if "clarify" in req.idea_summary.lower() and not req.clarified:
            q = QuestionPayload(
                question_id=f"q_{run_id}",
                text="Who is the primary target user (solo developer vs enterprise DevOps team)?",
                why_it_matters="Changes Competition, Differentiation, and Feasibility hours estimate.",
                input_type="choice",
                options=["Solo developer / student team", "SMB engineering team", "Enterprise DevOps"],
            )
            state = RunState(
                run_id=run_id,
                workflow="validate",
                status="awaiting_question",
                message="Clarifying question needed before scoring.",
                traces=traces,
                cost_usd=0.0002,
                budget_usd=req.budget_limit_usd,
                pending_question=q,
            )
            self.runs[run_id] = state
            return state

        # 2. Retrieve evidence from M6
        ts1 = time.perf_counter()
        evidence = self._call_kb_search(f"{req.idea_title} {req.idea_summary}", top_k=6)
        traces.append(
            self._trace(
                run_id,
                2,
                "kb_retriever",
                "tool_call",
                "search_kb",
                req.idea_title,
                {"count": len(evidence)},
                latency_ms=(time.perf_counter() - ts1) * 1000,
            )
        )

        # 3. Parallel scorers (M9 + M10)
        distinct_sources = len({e.source for e in evidence})
        features: dict[str, float | int | str | bool] = {
            "n_sources": len(evidence),
            "n_platforms": distinct_sources,
            "estimated_hours": req.estimated_hours,
            "skill_count": len(req.profile.skills),
        }
        ts2 = time.perf_counter()
        val_res = self._call_validators(
            ValidateScoresRequest(
                idea_title=req.idea_title,
                idea_summary=req.idea_summary,
                profile=req.profile,
                evidence=evidence,
                computed_features=features,
            )
        )
        traces.append(
            self._trace(
                run_id,
                3,
                "validation_scorers",
                "llm_call",
                "m10_score",
                req.idea_title,
                {"fallbacks": val_res.fallbacks_used},
                cost_usd=0.0012,
                latency_ms=(time.perf_counter() - ts2) * 1000,
            )
        )

        # 4. Deterministic Verdict Engine (M11)
        idea_id = req.idea_id or f"idea_{uuid.uuid4().hex[:6]}"
        ts3 = time.perf_counter()
        verdict = self._call_verdict(
            VerdictRequest(
                idea_id=idea_id,
                idea_title=req.idea_title,
                version=1,
                run_id=run_id,
                profile=req.profile,
                scores=val_res.scores,
                gate_inputs=GateInputs(
                    independent_sources=len(evidence),
                    distinct_platforms=distinct_sources,
                    estimated_hours=req.estimated_hours,
                    risk_blocker=req.risk_blocker,
                    duplicate_product_name=req.duplicate_product_name,
                ),
            )
        )
        ev_map = {e.evidence_id: e for e in evidence}
        reasons_list = list(verdict.gate_reasons.values())
        missing_list = (
            ["Need >= 3 independent sources across >= 2 platforms in M6 Knowledge Base"]
            if verdict.verdict == "INSUFFICIENT_EVIDENCE"
            else []
        )
        verdict = verdict.model_copy(
            update={
                "idea_title": req.idea_title,
                "reason": reasons_list[0] if reasons_list else f"Weighted score {verdict.score}/100 ({verdict.stability}).",
                "evidence": ev_map,
                "reasons": reasons_list,
                "missing": missing_list,
                "origin": "generated" if origin == "generated" else "own",
                "created_at": _now_iso(),
            }
        )
        traces.append(
            self._trace(
                run_id,
                4,
                "verdict_engine",
                "decision",
                "m11_verdict",
                idea_id,
                {"verdict": verdict.verdict, "score": verdict.score},
                latency_ms=(time.perf_counter() - ts3) * 1000,
            )
        )

        total_cost = round(sum(t.cost_usd for t in traces), 6)
        state = RunState(
            run_id=run_id,
            workflow="validate",
            status="completed",
            message=f"Verdict: {verdict.verdict} ({verdict.score})",
            verdicts=[verdict],
            traces=traces,
            cost_usd=total_cost,
            budget_usd=req.budget_limit_usd,
            tokens_in=sum(t.tokens_in for t in traces),
            tokens_out=sum(t.tokens_out for t in traces),
            elapsed_ms=round((time.perf_counter() - t0) * 1000, 2),
            result_ref=idea_id,
        )
        self.runs[run_id] = state
        return state

    def run_discover(self, req: DiscoverRunRequest) -> RunState:
        t0 = time.perf_counter()
        run_id = f"run_{uuid.uuid4().hex[:8]}"
        traces: list[TraceRecord] = []

        niche_query = req.niche_wish or (
            req.profile.interests[0] if req.profile.interests else "devtools"
        )
        evidence = self._call_kb_search(niche_query, top_k=6)
        gaps = self._call_analyst()
        traces.append(
            self._trace(
                run_id,
                1,
                "niche_analyst",
                "tool_call",
                "analyze_niches",
                niche_query,
                {"gaps": len(gaps)},
            )
        )

        gen_res = self._call_ideation(
            GenerateRequest(
                profile=req.profile,
                niche_wish=niche_query,
                evidence=evidence,
                gaps=gaps,
                max_rounds=3,
            )
        )
        traces.append(
            self._trace(
                run_id,
                2,
                "ideation_agents",
                "llm_call",
                "m8_debate",
                niche_query,
                {"survivors": len(gen_res.ideas), "dropped": len(gen_res.dropped_ideas)},
                cost_usd=0.001,
            )
        )

        defeated = [
            DefeatedIdea(
                idea_id=d.get("idea_id", "dropped"),
                title=d.get("title", "Dropped Idea"),
                objection=d.get("reason", "Defeated by Skeptic"),
                round=gen_res.rounds_run or 1,
                evidence_ids=[e.evidence_id for e in evidence[:1]],
            )
            for d in gen_res.dropped_ideas
        ]

        verdicts: list[Verdict] = []
        for idea in gen_res.ideas:
            v_state = self.run_validate(
                ValidateRunRequest(
                    idea_id=idea.idea_id,
                    idea_title=idea.title,
                    idea_summary=idea.summary,
                    estimated_hours=idea.estimated_hours,
                    profile=req.profile,
                    budget_limit_usd=req.budget_limit_usd,
                    approved=req.approved,
                ),
                origin="generated",
            )
            verdicts.extend(v_state.verdicts)

        verdicts.sort(key=lambda v: v.score, reverse=True)
        total_cost = round(sum(t.cost_usd for t in traces), 6)
        state = RunState(
            run_id=run_id,
            workflow="discover",
            status="completed",
            message=f"Discovered {len(verdicts)} validated idea(s).",
            verdicts=verdicts,
            defeated_ideas=defeated,
            traces=traces,
            cost_usd=total_cost,
            budget_usd=req.budget_limit_usd,
            tokens_in=sum(t.tokens_in for t in traces),
            tokens_out=sum(t.tokens_out for t in traces),
            elapsed_ms=round((time.perf_counter() - t0) * 1000, 2),
            debate_round=gen_res.rounds_run,
            debate_max_rounds=3,
        )
        self.runs[run_id] = state
        return state


app = FastAPI(title="M3 Orchestrator", version="2.0.0")
orchestrator = Orchestrator()


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/discover", response_model=RunState)
def post_discover(req: DiscoverRunRequest) -> RunState:
    return orchestrator.run_discover(req)


@app.post("/validate", response_model=RunState)
def post_validate(req: ValidateRunRequest) -> RunState:
    return orchestrator.run_validate(req)
