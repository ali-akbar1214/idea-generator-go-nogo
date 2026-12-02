from __future__ import annotations

import hashlib
import json
import time
from typing import Any

from config.schemas import StudentProfile, Verdict


class VersionedCache:
    """Cache keyed by idea/query + profile_version + rubric_version with TTL."""

    def __init__(self, ttl_s: float = 300.0) -> None:
        self.ttl_s = ttl_s
        self._store: dict[str, tuple[float, Any]] = {}
        self.hits = 0
        self.misses = 0

    @staticmethod
    def build_key(
        namespace: str,
        subject: str,
        profile_version: str,
        rubric_version: str,
    ) -> str:
        raw = f"{namespace}:{subject}:p={profile_version}:r={rubric_version}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]

    def get(self, key: str) -> tuple[Any | None, bool]:
        item = self._store.get(key)
        if item is None:
            self.misses += 1
            return None, False
        ts, val = item
        if time.monotonic() - ts > self.ttl_s:
            del self._store[key]
            self.misses += 1
            return None, False
        self.hits += 1
        return val, True

    def set(self, key: str, value: Any) -> None:
        self._store[key] = (time.monotonic(), value)


class InMemoryRepository:
    """Layered M2 repository for users, profiles, ideas, versions, and verdicts."""

    def __init__(self) -> None:
        self.users: dict[str, dict[str, str]] = {}
        self.profiles: dict[str, tuple[StudentProfile, int]] = {}
        self.ideas: dict[str, dict[str, Any]] = {}
        self.verdicts: dict[str, list[Verdict]] = {}
        self.approvals: dict[str, bool] = {}

    def register_user(self, user_id: str, email: str, password_hash: str) -> None:
        self.users[email] = {"user_id": user_id, "email": email, "password_hash": password_hash}

    def save_profile(self, profile: StudentProfile) -> int:
        _, prev_ver = self.profiles.get(profile.user_id, (profile, 0))
        new_ver = prev_ver + 1
        self.profiles[profile.user_id] = (profile, new_ver)
        return new_ver

    def get_profile(self, user_id: str) -> tuple[StudentProfile | None, int]:
        if user_id not in self.profiles:
            return None, 0
        return self.profiles[user_id]

    def save_verdict(self, idea_id: str, user_id: str, title: str, verdict: Verdict) -> None:
        if idea_id not in self.ideas:
            self.ideas[idea_id] = {"idea_id": idea_id, "user_id": user_id, "title": title}
        self.verdicts.setdefault(idea_id, []).append(verdict)

    def get_idea_versions(self, idea_id: str) -> list[Verdict]:
        return list(self.verdicts.get(idea_id, []))

    def list_ideas(self, user_id: str | None = None) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        for idea_id, meta in self.ideas.items():
            if user_id and meta["user_id"] != user_id:
                continue
            versions = self.verdicts.get(idea_id, [])
            latest = versions[-1].model_dump() if versions else None
            out.append({**meta, "version_count": len(versions), "latest_verdict": latest})
        return out

    def export_snapshot(self) -> str:
        return json.dumps(
            {
                "ideas": self.ideas,
                "verdict_count": sum(len(v) for v in self.verdicts.values()),
            }
        )
