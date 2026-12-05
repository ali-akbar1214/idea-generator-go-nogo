from __future__ import annotations

import hashlib
import uuid
from typing import Any

from config.schemas import StudentProfile, Verdict
from services.storage.src.repository import SqlRepository, VersionedCache


class StorageService:
    """Service layer sitting between M2 FastAPI routes and SqlRepository + VersionedCache."""

    def __init__(self, repo: SqlRepository | None = None, cache: VersionedCache | None = None) -> None:
        self.repo = repo or SqlRepository()
        self.cache = cache or VersionedCache()

    @staticmethod
    def _hash_pw(pw: str) -> str:
        return hashlib.sha256(pw.encode("utf-8")).hexdigest()

    def register(self, email: str, password: str) -> dict[str, str]:
        if self.repo.get_user_by_email(email) is not None:
            raise ValueError("Email already registered")
        uid = f"u_{uuid.uuid4().hex[:8]}"
        self.repo.register_user(uid, email, self._hash_pw(password))
        return {"user_id": uid, "email": email}

    def authenticate(self, email: str, password: str) -> dict[str, str] | None:
        user = self.repo.get_user_by_email(email)
        if not user or user["password_hash"] != self._hash_pw(password):
            return None
        return user

    def upsert_profile(self, profile: StudentProfile) -> tuple[StudentProfile, int]:
        ver = self.repo.save_profile(profile)
        return profile, ver

    def fetch_profile(self, user_id: str) -> tuple[StudentProfile | None, int]:
        return self.repo.get_profile(user_id)

    def record_verdict(self, idea_id: str, user_id: str, title: str, verdict: Verdict) -> None:
        self.repo.save_verdict(idea_id, user_id, title, verdict)

    def get_cached_verdict(
        self, subject: str, profile_version: int, rubric_version: str
    ) -> tuple[Any | None, bool]:
        key = self.cache.build_key("verdict", subject, str(profile_version), rubric_version)
        return self.cache.get(key)

    def set_cached_verdict(
        self, subject: str, profile_version: int, rubric_version: str, payload: Any
    ) -> None:
        key = self.cache.build_key("verdict", subject, str(profile_version), rubric_version)
        self.cache.set(key, payload)
