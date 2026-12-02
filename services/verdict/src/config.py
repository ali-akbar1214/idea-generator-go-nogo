from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel

from config.schemas import DimensionName, GoalType


class ThresholdsConfig(BaseModel):
    T_go: float = 70.0
    T_no: float = 50.0
    floor: float = 1.5
    min_confidence: float = 0.5
    min_sources: int = 3
    min_platforms: int = 2
    duplicate_diff_override: float = 3.0
    sensitivity_weight_delta: float = 0.20
    sensitivity_score_delta: float = 1.0
    challenge_score_penalty: float = 0.5
    challenge_max_penalty: float = 1.0
    challenge_confidence_penalty: float = 0.1


class VerdictConfig(BaseModel):
    engine_version: str = "m11@v1"
    rubrics_version: str = "r1"
    profile_weights_version: str = "w1"
    thresholds: ThresholdsConfig
    weights_by_goal: dict[GoalType, dict[DimensionName, float]]


def _default_config_path() -> Path:
    env_path = os.getenv("VERDICT_CONFIG_PATH")
    if env_path:
        return Path(env_path)
    return Path(__file__).resolve().parents[3] / "config" / "verdict_config.yaml"


def load_verdict_config(path: Path | None = None) -> VerdictConfig:
    config_path = path or _default_config_path()
    with config_path.open("r", encoding="utf-8") as f:
        raw: dict[str, Any] = yaml.safe_load(f)
    return VerdictConfig.model_validate(raw)
