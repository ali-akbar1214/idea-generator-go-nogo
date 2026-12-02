from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import FastAPI
from pydantic import BaseModel, Field

from config.schemas import (
    GateInputs,
    StudentProfile,
    TraceRecord,
    Verdict,
    VerdictRequest,
)
from services.analyst.src.main import analyze_niches
from services.critic.src.main import GuardRequest, evaluate_guard
from services.ideation.src.main import GenerateRequest, generate_ideas
from services.kb.src.main import KnowledgeBase, SearchRequest
from services.validators.src.main import ValidateScoresRequest, run_parallel_scorers
from services.verdict.src.engine import compute_verdict


class DiscoverRunRequest(BaseModel):
    profile: StudentProfile
    niche_wish: str | None = None
    budget_limit_usd: float = 0.50
    approved: bool = False


class ValidateRunRequest(BaseModel):
    idea_id: str | None = None
    idea_title: str
    idea_summary: str
    estimated_hours: float = 80.0
    profile: StudentProfile
    budget_limit_usd: float = 0.50
    approved: bool = False
    risk_blocker: str | None = None
    duplicate_product_name: str | None = None


class RunState(BaseModel):
    run_id: str
    workflow: str
    status: str  # running | awaiting_approval | completed | blocked
    message: str = ""
    verdicts: list[Verdict] = Field(default_factory=list)
    traces: list[TraceRecord] = Field(default_factory=list)
    cost_usd: float = 0.0


def _now_iso() -> str:
    return datetime.now(UTC).isoformat()


class Orchestrator:
    """State-machine supervisor for Discover and Validate workflows."""

    def __init__(self, kb: KnowledgeBase) -> None:
        self.kb = kb
        self.runs: dict[str, RunState] = {}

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
    ) -> TraceRecord:
        return TraceRecord(
            run_id=run_id,
            step_id=step_id,
            parent_step=step_id - 1 if step_id > 1 else None,
            agent=agent,
            kind=kind,  # type: ignore[arg-type]
            tool=tool,
            input=inp,
            output=out,
            tokens_in=250,
            tokens_out=90,
            cost_usd=cost_usd,
            latency_ms=42.0,
            ts=_now_iso(),
        )

    def run_validate(self, req: ValidateRunRequest) -> RunState:
        run_id = f"run_{uuid.uuid4().hex[:8]}"
        traces: list[TraceRecord] = []

        # 1. Input rail & budget check (M12)
        guard = evaluate_guard(
            GuardRequest(
                user_input=f"{req.idea_title} {req.idea_summary}",
                estimated_cost_usd=0.05,
                budget_limit_usd=req.budget_limit_usd,
                approved=req.approved,
            )
        )
        traces.append(
            self._trace(
                run_id, 1, "critic_guard", "decision", "guard", req.idea_title, guard.model_dump()
            )
        )
        if not guard.allowed:
            status = "awaiting_approval" if guard.requires_approval else "blocked"
            state = RunState(
                run_id=run_id,
                workflow="validate",
                status=status,
                message=guard.blocked_reason or "Blocked by guardrails",
                traces=traces,
            )
            self.runs[run_id] = state
            return state

        # 2. Retrieve evidence from M6
        search_res = self.kb.search(SearchRequest(query=f"{req.idea_title} {req.idea_summary}", top_k=6))
        evidence = [r.evidence for r in search_res.results]
        traces.append(
            self._trace(
                run_id,
                2,
                "kb_retriever",
                "tool_call",
                "search_kb",
                req.idea_title,
                {"count": len(evidence)},
            )
        )

        # 3. Parallel scorers (M9 + M10)
        distinct_sources = len({e.source for e in evidence})
        features = {
            "n_sources": len(evidence),
            "n_platforms": distinct_sources,
            "estimated_hours": req.estimated_hours,
            "target_skills": req.profile.skills,
        }
        val_res = run_parallel_scorers(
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
            )
        )

        # 4. Deterministic Verdict Engine (M11)
        idea_id = req.idea_id or f"idea_{uuid.uuid4().hex[:6]}"
        verdict = compute_verdict(
            VerdictRequest(
                idea_id=idea_id,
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
        traces.append(
            self._trace(
                run_id,
                4,
                "verdict_engine",
                "decision",
                "m11_verdict",
                idea_id,
                {"verdict": verdict.verdict, "score": verdict.score},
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
        )
        self.runs[run_id] = state
        return state

    def run_discover(self, req: DiscoverRunRequest) -> RunState:
        run_id = f"run_{uuid.uuid4().hex[:8]}"
        traces: list[TraceRecord] = []

        # 1. Niche analysis (M7) + KB search (M6)
        niche_query = req.niche_wish or (req.profile.interests[0] if req.profile.interests else "devtools")
        search_res = self.kb.search(SearchRequest(query=niche_query, top_k=6))
        evidence = [r.evidence for r in search_res.results]
        analysis = analyze_niches(list(self.kb.cards.values())[:200])
        gaps = [g for n in analysis.niches[:2] for g in n.gaps]
        traces.append(
            self._trace(
                run_id, 1, "niche_analyst", "tool_call", "analyze_niches", niche_query, {"gaps": len(gaps)}
            )
        )

        # 2. Ideation debate (M8)
        gen_res = generate_ideas(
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

        # 3. Validate each surviving idea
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
                )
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
            traces=traces,
            cost_usd=total_cost,
        )
        self.runs[run_id] = state
        return state


app = FastAPI(title="M3 Orchestrator", version="1.0.0")
_default_kb = KnowledgeBase()
orchestrator = Orchestrator(_default_kb)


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
