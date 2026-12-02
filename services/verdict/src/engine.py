from __future__ import annotations

from copy import deepcopy

from config.schemas import (
    DimensionName,
    DimensionScore,
    GateInputs,
    GateStatus,
    SensitivitySummary,
    StabilityLabel,
    StudentProfile,
    Verdict,
    VerdictLabel,
    VerdictRequest,
    WhatIfRequest,
    WhatIfSuggestion,
)
from services.verdict.src.config import ThresholdsConfig, VerdictConfig, load_verdict_config

FIRST_FIVE_DIMENSIONS: tuple[DimensionName, ...] = (
    "demand_pain",
    "competition",
    "differentiation",
    "feasibility",
    "risk",
)

ALL_DIMENSIONS: tuple[DimensionName, ...] = (
    "demand_pain",
    "competition",
    "differentiation",
    "feasibility",
    "risk",
    "learning",
)


def _apply_challenges(
    scores: list[DimensionScore],
    objections: dict[DimensionName, int],
    cfg: ThresholdsConfig,
) -> list[DimensionScore]:
    adjusted: list[DimensionScore] = []
    for item in scores:
        count = max(0, objections.get(item.dimension, 0))
        if count == 0:
            adjusted.append(item)
            continue
        score_drop = min(cfg.challenge_max_penalty, count * cfg.challenge_score_penalty)
        conf_drop = count * cfg.challenge_confidence_penalty
        updated = item.model_copy(
            update={
                "score": round(max(0.0, item.score - score_drop), 4),
                "confidence": round(max(0.0, item.confidence - conf_drop), 4),
            }
        )
        adjusted.append(updated)
    return adjusted


def _evaluate_gates(
    gate_inputs: GateInputs,
    profile: StudentProfile,
    score_map: dict[DimensionName, DimensionScore],
    cfg: ThresholdsConfig,
) -> tuple[dict[str, GateStatus], dict[str, str], VerdictLabel | None]:
    gates: dict[str, GateStatus] = {
        "evidence": "pass",
        "feasibility": "pass",
        "risk": "pass",
        "duplicate": "pass",
    }
    reasons: dict[str, str] = {}

    if (
        gate_inputs.independent_sources < cfg.min_sources
        or gate_inputs.distinct_platforms < cfg.min_platforms
    ):
        gates["evidence"] = "fail"
        reasons["evidence"] = (
            f"Found {gate_inputs.independent_sources} independent source(s) across "
            f"{gate_inputs.distinct_platforms} platform(s); need >= {cfg.min_sources} "
            f"sources on >= {cfg.min_platforms} platforms."
        )
        return gates, reasons, "INSUFFICIENT_EVIDENCE"

    available = profile.total_available_hours
    if gate_inputs.estimated_hours > available:
        gates["feasibility"] = "fail"
        gap = round(gate_inputs.estimated_hours - available, 1)
        reasons["feasibility"] = (
            f"Estimated {gate_inputs.estimated_hours}h exceeds available {available}h "
            f"(gap: {gap}h)."
        )
        return gates, reasons, "NO-GO"

    if gate_inputs.risk_blocker:
        gates["risk"] = "fail"
        reasons["risk"] = f"Legal/safety blocker: {gate_inputs.risk_blocker}."
        return gates, reasons, "NO-GO"

    diff_score = score_map["differentiation"].score
    if gate_inputs.duplicate_product_name and diff_score < cfg.duplicate_diff_override:
        gates["duplicate"] = "fail"
        reasons["duplicate"] = (
            f"Duplicate of '{gate_inputs.duplicate_product_name}' with "
            f"differentiation {diff_score} < {cfg.duplicate_diff_override}."
        )
        return gates, reasons, "NO-GO"

    return gates, reasons, None


def _weighted_score(
    score_map: dict[DimensionName, float],
    weights: dict[DimensionName, float],
) -> float:
    total = sum(weights[dim] * score_map[dim] for dim in ALL_DIMENSIONS)
    return round(total / 5.0, 2)


def _overall_confidence(
    score_map: dict[DimensionName, DimensionScore],
    independent_sources: int,
) -> float:
    mean_conf = sum(score_map[d].confidence for d in ALL_DIMENSIONS) / len(ALL_DIMENSIONS)
    source_factor = min(1.0, independent_sources / 5.0)
    return round(0.7 * mean_conf + 0.3 * source_factor, 4)


def _classify_score(
    weighted: float,
    raw_scores: dict[DimensionName, float],
    confidence: float,
    cfg: ThresholdsConfig,
) -> tuple[VerdictLabel, DimensionName | None]:
    if confidence < cfg.min_confidence:
        return "INSUFFICIENT_EVIDENCE", None

    weakest_first_five = min(FIRST_FIVE_DIMENSIONS, key=lambda d: raw_scores[d])
    weakest_overall = min(ALL_DIMENSIONS, key=lambda d: raw_scores[d])
    floor_breached = any(raw_scores[d] < cfg.floor for d in FIRST_FIVE_DIMENSIONS)

    if weighted >= cfg.T_go and not floor_breached:
        return "GO", weakest_overall
    if weighted >= cfg.T_no or floor_breached:
        # If score is below T_no AND floor is breached, score < T_no is NO-GO per spec:
        # "A score between T_no and T_go, or a floor breach, gives PIVOT... Below T_no is NO-GO."
        if weighted < cfg.T_no:
            return "NO-GO", weakest_first_five
        return "PIVOT", weakest_first_five
    return "NO-GO", weakest_overall


def _redistribute_weights(
    weights: dict[DimensionName, float],
    target_dim: DimensionName,
    factor: float,
) -> dict[DimensionName, float]:
    new_target = weights[target_dim] * factor
    diff = weights[target_dim] - new_target
    other_sum = sum(w for d, w in weights.items() if d != target_dim)
    updated: dict[DimensionName, float] = {}
    for d, w in weights.items():
        if d == target_dim:
            updated[d] = new_target
        else:
            updated[d] = w + diff * (w / other_sum) if other_sum > 0 else w
    return updated


def _run_sensitivity(
    base_verdict: VerdictLabel,
    raw_scores: dict[DimensionName, float],
    score_map: dict[DimensionName, DimensionScore],
    weights: dict[DimensionName, float],
    confidence: float,
    cfg: ThresholdsConfig,
) -> tuple[StabilityLabel, SensitivitySummary]:
    runs = 0
    flipped = 0
    flip_reasons: list[str] = []

    for dim in ALL_DIMENSIONS:
        for direction, factor in (
            ("+", 1.0 + cfg.sensitivity_weight_delta),
            ("-", 1.0 - cfg.sensitivity_weight_delta),
        ):
            runs += 1
            pert_weights = _redistribute_weights(weights, dim, factor)
            w_score = _weighted_score(raw_scores, pert_weights)
            verdict, _ = _classify_score(w_score, raw_scores, confidence, cfg)
            if verdict != base_verdict:
                flipped += 1
                pct = int(cfg.sensitivity_weight_delta * 100)
                flip_reasons.append(
                    f"Weight {dim} {direction}{pct}% -> {verdict} (score {w_score})"
                )

    least_conf_dim = min(ALL_DIMENSIONS, key=lambda d: score_map[d].confidence)
    for sign, label in ((1.0, "+1"), (-1.0, "-1")):
        runs += 1
        pert_scores = dict(raw_scores)
        pert_scores[least_conf_dim] = max(
            0.0, min(5.0, pert_scores[least_conf_dim] + sign * cfg.sensitivity_score_delta)
        )
        w_score = _weighted_score(pert_scores, weights)
        verdict, _ = _classify_score(w_score, pert_scores, confidence, cfg)
        if verdict != base_verdict:
            flipped += 1
            flip_reasons.append(
                f"Score {least_conf_dim} {label} -> {verdict} (score {w_score})"
            )

    stability: StabilityLabel = "BORDERLINE" if flipped > 0 else "STABLE"
    return stability, SensitivitySummary(runs=runs, flipped=flipped, flip_reasons=flip_reasons)


def _find_what_would_make_go(
    base_verdict: VerdictLabel,
    base_stability: StabilityLabel,
    raw_scores: dict[DimensionName, float],
    score_map: dict[DimensionName, DimensionScore],
    weights: dict[DimensionName, float],
    confidence: float,
    cfg: ThresholdsConfig,
) -> list[WhatIfSuggestion]:
    if base_verdict == "GO" and base_stability == "STABLE":
        return []
    if base_verdict == "INSUFFICIENT_EVIDENCE":
        return []

    candidates: list[tuple[float, WhatIfSuggestion]] = []
    for dim in ALL_DIMENSIONS:
        current = raw_scores[dim]
        step = 0.5
        candidate_val = current + step
        while candidate_val <= 5.0 + 1e-9:
            test_val = min(5.0, round(candidate_val, 2))
            test_scores = dict(raw_scores)
            test_scores[dim] = test_val
            w_score = _weighted_score(test_scores, weights)
            verdict, _ = _classify_score(w_score, test_scores, confidence, cfg)
            if verdict == "GO":
                delta = round(test_val - current, 2)
                candidates.append(
                    (
                        delta,
                        WhatIfSuggestion(
                            change=f"Raise {dim} from {current} to {test_val}",
                            dimension=dim,
                            target_score=test_val,
                            new_score=w_score,
                            new_verdict=verdict,
                        ),
                    )
                )
                break
            candidate_val += step

    candidates.sort(key=lambda item: (item[0], -item[1].new_score))
    return [item[1] for item in candidates[:3]]


def compute_verdict(
    request: VerdictRequest,
    config: VerdictConfig | None = None,
) -> Verdict:
    """Compute a deterministic verdict from six dimension scores and hard gates."""
    cfg = config or load_verdict_config()
    t = cfg.thresholds

    adjusted_scores = _apply_challenges(
        request.scores, request.critic_objections_per_dimension, t
    )
    score_map: dict[DimensionName, DimensionScore] = {
        s.dimension: s for s in adjusted_scores
    }
    missing = [d for d in ALL_DIMENSIONS if d not in score_map]
    if missing:
        raise ValueError(f"Missing dimension scores: {missing}")

    weights = dict(cfg.weights_by_goal[request.profile.goal])
    raw_scores: dict[DimensionName, float] = {d: score_map[d].score for d in ALL_DIMENSIONS}

    gates, gate_reasons, gate_verdict = _evaluate_gates(
        request.gate_inputs, request.profile, score_map, t
    )
    weighted = _weighted_score(raw_scores, weights)
    confidence = _overall_confidence(score_map, request.gate_inputs.independent_sources)

    versions = {
        "engine": cfg.engine_version,
        "rubrics": cfg.rubrics_version,
        "profile_weights": cfg.profile_weights_version,
        **request.versions,
    }
    threshold_summary = {"T_go": t.T_go, "T_no": t.T_no, "floor": t.floor}

    if gate_verdict is not None:
        weakest_gate = min(ALL_DIMENSIONS, key=raw_scores.__getitem__)
        return Verdict(
            idea_id=request.idea_id,
            version=request.version,
            run_id=request.run_id,
            verdict=gate_verdict,
            stability="STABLE",
            score=weighted,
            confidence=confidence,
            gates=gates,
            gate_reasons=gate_reasons,
            weights=weights,
            thresholds=threshold_summary,
            scores=adjusted_scores,
            weakest_dimension=weakest_gate,
            what_would_make_go=[],
            sensitivity=SensitivitySummary(runs=0, flipped=0),
            versions=versions,
        )

    verdict_label, weakest = _classify_score(weighted, raw_scores, confidence, t)
    if verdict_label == "INSUFFICIENT_EVIDENCE":
        return Verdict(
            idea_id=request.idea_id,
            version=request.version,
            run_id=request.run_id,
            verdict=verdict_label,
            stability="STABLE",
            score=weighted,
            confidence=confidence,
            gates=gates,
            gate_reasons={"confidence": f"Confidence {confidence} < {t.min_confidence}."},
            weights=weights,
            thresholds=threshold_summary,
            scores=adjusted_scores,
            weakest_dimension=weakest,
            what_would_make_go=[],
            sensitivity=SensitivitySummary(runs=0, flipped=0),
            versions=versions,
        )

    stability, sensitivity = _run_sensitivity(
        verdict_label, raw_scores, score_map, weights, confidence, t
    )
    what_if = _find_what_would_make_go(
        verdict_label, stability, raw_scores, score_map, weights, confidence, t
    )

    return Verdict(
        idea_id=request.idea_id,
        version=request.version,
        run_id=request.run_id,
        verdict=verdict_label,
        stability=stability,
        score=weighted,
        confidence=confidence,
        gates=gates,
        gate_reasons=gate_reasons,
        weights=weights,
        thresholds=threshold_summary,
        scores=adjusted_scores,
        weakest_dimension=weakest,
        what_would_make_go=what_if,
        sensitivity=sensitivity,
        versions=versions,
    )


def compute_whatif(
    request: WhatIfRequest,
    config: VerdictConfig | None = None,
) -> Verdict:
    """Apply score overrides to a base VerdictRequest and return a new versioned Verdict."""
    base_copy = deepcopy(request.base_request)
    base_copy.version += 1
    for item in base_copy.scores:
        if item.dimension in request.overrides:
            item.score = max(0.0, min(5.0, request.overrides[item.dimension]))
    return compute_verdict(base_copy, config=config)
