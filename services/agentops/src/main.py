from __future__ import annotations

from collections import Counter, defaultdict

from fastapi import FastAPI, HTTPException
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from config.schemas import TraceRecord


class DriftReport(BaseModel):
    total_cards: int
    latest_fetched_at: str | None
    niche_counts: dict[str, int]
    verdict_distribution: dict[str, int]
    drift_detected: bool
    notes: str


class AgentOpsStore:
    """Traces, replay, drift reports, and metrics for M13."""

    def __init__(self) -> None:
        self.traces: dict[str, list[TraceRecord]] = defaultdict(list)
        self.verdict_counts: Counter[str] = Counter()
        self.cache_hits = 0
        self.fallbacks = 0
        self.blocked_injections = 0
        self.approvals_requested = 0

    def add_trace(self, rec: TraceRecord) -> None:
        self.traces[rec.run_id].append(rec)
        if rec.cache_hit:
            self.cache_hits += 1

    def get_run_traces(self, run_id: str) -> list[TraceRecord]:
        if run_id not in self.traces:
            raise HTTPException(status_code=404, detail=f"Run '{run_id}' not found")
        return self.traces[run_id]

    def replay_run(self, run_id: str) -> dict[str, object]:
        steps = self.get_run_traces(run_id)
        return {
            "run_id": run_id,
            "replayed_steps": len(steps),
            "total_cost_usd": round(sum(s.cost_usd for s in steps), 6),
            "agents": [s.agent for s in steps],
        }

    def prometheus_metrics(self) -> str:
        total_runs = len(self.traces)
        total_cost = sum(s.cost_usd for steps in self.traces.values() for s in steps)
        avg_cost = total_cost / max(1, total_runs)
        lines = [
            "# HELP agentops_runs_total Total traced runs",
            "# TYPE agentops_runs_total counter",
            f"agentops_runs_total {total_runs}",
            "# HELP agentops_cost_per_verdict_usd Average cost per run",
            "# TYPE agentops_cost_per_verdict_usd gauge",
            f"agentops_cost_per_verdict_usd {avg_cost:.6f}",
            f"agentops_cache_hits_total {self.cache_hits}",
            f"agentops_fallbacks_total {self.fallbacks}",
            f"agentops_blocked_injections_total {self.blocked_injections}",
            f"agentops_approvals_requested_total {self.approvals_requested}",
        ]
        return "\n".join(lines) + "\n"


store = AgentOpsStore()
app = FastAPI(title="M13 AgenticOps", version="1.0.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/trace")
def post_trace(rec: TraceRecord) -> dict[str, str]:
    store.add_trace(rec)
    return {"status": "recorded"}


@app.get("/runs/{run_id}/trace", response_model=list[TraceRecord])
def get_trace(run_id: str) -> list[TraceRecord]:
    return store.get_run_traces(run_id)


@app.post("/replay/{run_id}")
def post_replay(run_id: str) -> dict[str, object]:
    return store.replay_run(run_id)


class DriftInput(BaseModel):
    total_cards: int
    latest_fetched_at: str | None = None
    niche_counts: dict[str, int] = Field(default_factory=dict)
    verdicts: list[str] = Field(default_factory=list)


@app.post("/drift", response_model=DriftReport)
def post_drift(inp: DriftInput) -> DriftReport:
    dist = Counter(inp.verdicts)
    go_share = dist.get("GO", 0) / max(1, len(inp.verdicts))
    drift = go_share > 0.85 or inp.total_cards < 100
    return DriftReport(
        total_cards=inp.total_cards,
        latest_fetched_at=inp.latest_fetched_at,
        niche_counts=inp.niche_counts,
        verdict_distribution=dict(dist),
        drift_detected=drift,
        notes="High GO skew or low card coverage" if drift else "Distribution within expected bounds",
    )


@app.get("/metrics", response_class=PlainTextResponse)
def get_metrics() -> str:
    return store.prometheus_metrics()
