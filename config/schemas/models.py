from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

DimensionName = Literal[
    "demand_pain",
    "competition",
    "differentiation",
    "feasibility",
    "risk",
    "learning",
]

VerdictLabel = Literal["GO", "PIVOT", "NO-GO", "INSUFFICIENT_EVIDENCE"]
StabilityLabel = Literal["STABLE", "BORDERLINE"]
GateStatus = Literal["pass", "fail"]
GoalType = Literal["startup", "portfolio", "course_project"]
ComputeTier = Literal["laptop", "free_gpu", "paid"]


class IdeaCard(BaseModel):
    """Normalized idea/product card stored in M6 Knowledge Base."""

    id: str
    name: str
    summary: str
    problem: str
    customer: str
    niche_tags: list[str] = Field(default_factory=list)
    stage: str = "unknown"
    funding_usd: float | None = None
    source: str
    url: str
    published_at: str
    fetched_at: str
    text: str


class StudentProfile(BaseModel):
    """Student constraints and goals stored in M2."""

    user_id: str = "u_demo"
    skills: list[str] = Field(default_factory=list)
    hours_per_week: float = Field(gt=0)
    weeks_available: float = Field(gt=0)
    team_size: int = Field(ge=1)
    compute: ComputeTier = "laptop"
    goal: GoalType = "portfolio"
    interests: list[str] = Field(default_factory=list)

    @property
    def total_available_hours(self) -> float:
        return self.hours_per_week * self.weeks_available * self.team_size


class EvidenceItem(BaseModel):
    """Retrieved evidence chunk linked to a card in M6."""

    evidence_id: str
    card_id: str
    quote: str
    source: str
    url: str
    retrieved_at: str


class DimensionScore(BaseModel):
    """Score for one of the six dimensions produced by M9/M10."""

    dimension: DimensionName
    score: float = Field(ge=0.0, le=5.0)
    confidence: float = Field(ge=0.0, le=1.0)
    evidence_ids: list[str] = Field(default_factory=list)
    features: dict[str, float | int | str | bool] = Field(default_factory=dict)
    reason: str
    rubric_version: str
    model: str

    @field_validator("evidence_ids")
    @classmethod
    def require_non_empty_strings(cls, v: list[str]) -> list[str]:
        return [item.strip() for item in v if item and item.strip()]


class WhatIfSuggestion(BaseModel):
    """Smallest change predicted to flip the verdict to GO."""

    id: str | None = None
    change: str
    dimension: DimensionName | None = None
    target_score: float | None = None
    new_score: float
    new_verdict: VerdictLabel


class SensitivitySummary(BaseModel):
    """Result of weight and score perturbation analysis."""

    runs: int
    flipped: int
    flip_reasons: list[str] = Field(default_factory=list)
    note: str | None = None


class GateInputs(BaseModel):
    """Deterministic inputs for the four hard gates in M11."""

    independent_sources: int = Field(ge=0)
    distinct_platforms: int = Field(ge=0)
    estimated_hours: float = Field(ge=0.0)
    risk_blocker: str | None = None
    duplicate_product_name: str | None = None


class VerdictRequest(BaseModel):
    """Input payload for M11 POST /verdict."""

    idea_id: str
    idea_title: str | None = None
    version: int = Field(default=1, ge=1)
    run_id: str
    profile: StudentProfile
    scores: list[DimensionScore]
    gate_inputs: GateInputs
    critic_objections_per_dimension: dict[DimensionName, int] = Field(default_factory=dict)
    versions: dict[str, str] = Field(default_factory=dict)


class WhatIfRequest(BaseModel):
    """Input payload for M11 POST /whatif."""

    base_request: VerdictRequest
    overrides: dict[DimensionName, float] = Field(default_factory=dict)


class Verdict(BaseModel):
    """Deterministic verdict output from M11."""

    idea_id: str
    idea_title: str | None = None
    version: int
    run_id: str
    verdict: VerdictLabel
    stability: StabilityLabel
    score: float
    confidence: float
    reason: str | None = None
    gates: dict[str, GateStatus]
    gate_reasons: dict[str, str] = Field(default_factory=dict)
    weights: dict[DimensionName, float]
    thresholds: dict[str, float]
    scores: list[DimensionScore]
    weakest_dimension: DimensionName | None = None
    what_would_make_go: list[WhatIfSuggestion] = Field(default_factory=list)
    sensitivity: SensitivitySummary
    versions: dict[str, str] = Field(default_factory=dict)
    evidence: dict[str, EvidenceItem] = Field(default_factory=dict)
    reasons: list[str] = Field(default_factory=list)
    missing: list[str] = Field(default_factory=list)
    cache_hit: bool = False
    origin: Literal["own", "generated"] = "own"
    created_at: str | None = None


class TraceRecord(BaseModel):
    """Telemetry record written to M13 for every agent/tool/model step."""

    run_id: str
    step_id: int
    parent_step: int | None = None
    agent: str
    kind: Literal["tool_call", "llm_call", "decision", "agent_step"]
    tool: str | None = None
    input: Any = None
    output: Any = None
    tokens_in: int = 0
    tokens_out: int = 0
    cost_usd: float = 0.0
    latency_ms: float = 0.0
    retries: int = 0
    model: str | None = None
    cache_hit: bool = False
    error: str | None = None
    ts: str
