from __future__ import annotations

from typing import Any

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from config.schemas import StudentProfile, Verdict
from services.storage.src.service import StorageService

app = FastAPI(title="M2 Profile, Session and Cache", version="1.0.0")
svc = StorageService()


class RegisterPayload(BaseModel):
    email: str
    password: str = Field(min_length=4)


class SaveVerdictPayload(BaseModel):
    idea_id: str
    user_id: str
    title: str
    verdict: Verdict


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    _ = svc.repo.list_ideas()
    return {"status": "ready"}


@app.post("/users/register")
def register_route(payload: RegisterPayload) -> dict[str, str]:
    try:
        return svc.register(payload.email, payload.password)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.put("/profiles/{user_id}")
def put_profile_route(user_id: str, profile: StudentProfile) -> dict[str, Any]:
    updated = profile.model_copy(update={"user_id": user_id})
    prof, ver = svc.upsert_profile(updated)
    return {"profile": prof.model_dump(), "profile_version": ver}


@app.get("/profiles/{user_id}")
def get_profile_route(user_id: str) -> dict[str, Any]:
    prof, ver = svc.fetch_profile(user_id)
    if prof is None:
        raise HTTPException(status_code=404, detail="Profile not found")
    return {"profile": prof.model_dump(), "profile_version": ver}


@app.post("/verdicts")
def post_verdict_route(payload: SaveVerdictPayload) -> dict[str, str]:
    svc.record_verdict(payload.idea_id, payload.user_id, payload.title, payload.verdict)
    return {"status": "saved"}
