from __future__ import annotations

from fastapi import FastAPI, HTTPException

from config.schemas import Verdict, VerdictRequest, WhatIfRequest
from services.verdict.src.config import load_verdict_config
from services.verdict.src.engine import compute_verdict, compute_whatif

app = FastAPI(title="M11 Verdict Engine", version="1.0.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    try:
        load_verdict_config()
    except Exception as exc:  # pragma: no cover
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return {"status": "ready"}


@app.post("/verdict", response_model=Verdict)
def post_verdict(request: VerdictRequest) -> Verdict:
    try:
        return compute_verdict(request)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.post("/whatif", response_model=Verdict)
def post_whatif(request: WhatIfRequest) -> Verdict:
    try:
        return compute_whatif(request)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
