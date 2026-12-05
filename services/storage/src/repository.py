from __future__ import annotations

import hashlib
import importlib
import json
import os
import sqlite3
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from config.schemas import StudentProfile, Verdict
from services.storage.src.migrations import apply_postgres_migrations, apply_sqlite_migrations


class VersionedCache:
    """Redis-backed (with in-memory fallback) cache keyed by profile_version + rubric_version."""

    def __init__(self, ttl_s: float = 300.0, redis_url: str | None = None) -> None:
        self.ttl_s = ttl_s
        self._store: dict[str, tuple[float, Any]] = {}
        self.hits = 0
        self.misses = 0
        self._redis: Any = None
        url = redis_url if redis_url is not None else os.getenv("REDIS_URL", "")
        if url.startswith("redis://"):
            try:
                # importlib keeps mypy stable whether or not redis/stubs are installed.
                redis: Any = importlib.import_module("redis")

                client = redis.Redis.from_url(url, decode_responses=True, socket_connect_timeout=1.5)
                client.ping()
                self._redis = client
            except (ImportError, OSError, RuntimeError, ValueError):
                self._redis = None

    @staticmethod
    def build_key(
        namespace: str,
        subject: str,
        profile_version: str,
        rubric_version: str,
    ) -> str:
        raw = f"{namespace}:{subject}:p={profile_version}:r={rubric_version}"
        return f"m2:{hashlib.sha256(raw.encode('utf-8')).hexdigest()[:24]}"

    def get(self, key: str) -> tuple[Any | None, bool]:
        if self._redis is not None:
            try:
                raw = self._redis.get(key)
                if raw is not None:
                    self.hits += 1
                    return json.loads(raw), True
                self.misses += 1
                return None, False
            except (OSError, RuntimeError, ValueError):
                self._redis = None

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
        if self._redis is not None:
            try:
                self._redis.setex(key, int(self.ttl_s), json.dumps(value))
                return
            except (OSError, RuntimeError, TypeError):
                self._redis = None
        self._store[key] = (time.monotonic(), value)


class SqlRepository:
    """SQL-backed M2 repository supporting PostgreSQL (psycopg) and SQLite with migrations."""

    def __init__(self, db_url: str | None = None) -> None:
        self.db_url = db_url if db_url is not None else os.getenv("DATABASE_URL", "")
        self._pg_conn: Any = None
        self._sqlite_conn: sqlite3.Connection | None = None

        if self.db_url.startswith("postgresql"):
            try:
                psycopg: Any = importlib.import_module("psycopg")

                dsn = self.db_url.replace("postgresql+psycopg://", "postgresql://")
                self._pg_conn = psycopg.connect(dsn, connect_timeout=3)
                apply_postgres_migrations(self._pg_conn)
                return
            except (ImportError, OSError, RuntimeError, ValueError):
                self._pg_conn = None

        db_path = os.getenv("SQLITE_PATH", ":memory:")
        if db_path != ":memory:":
            Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._sqlite_conn = sqlite3.connect(db_path, check_same_thread=False)
        apply_sqlite_migrations(self._sqlite_conn)

    def _exec(self, sql: str, params: tuple[Any, ...] = ()) -> list[tuple[Any, ...]]:
        if self._pg_conn is not None:
            pg_sql = sql.replace("?", "%s")
            with self._pg_conn.cursor() as cur:
                cur.execute(pg_sql, params)
                rows = cur.fetchall() if cur.description else []
            self._pg_conn.commit()
            return list(rows)
        assert self._sqlite_conn is not None
        cur = self._sqlite_conn.execute(sql, params)
        sqlite_rows: list[tuple[Any, ...]] = cur.fetchall()
        self._sqlite_conn.commit()
        return sqlite_rows

    def register_user(self, user_id: str, email: str, password_hash: str) -> None:
        now = datetime.now(UTC).isoformat()
        self._exec(
            "INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
            (user_id, email, password_hash, now),
        )

    def get_user_by_email(self, email: str) -> dict[str, str] | None:
        rows = self._exec(
            "SELECT id, email, password_hash FROM users WHERE email = ?", (email,)
        )
        if not rows:
            return None
        return {"user_id": str(rows[0][0]), "email": str(rows[0][1]), "password_hash": str(rows[0][2])}

    @property
    def users(self) -> dict[str, dict[str, str]]:
        rows = self._exec("SELECT id, email, password_hash FROM users")
        return {str(r[1]): {"user_id": str(r[0]), "email": str(r[1]), "password_hash": str(r[2])} for r in rows}

    def save_profile(self, profile: StudentProfile) -> int:
        now = datetime.now(UTC).isoformat()
        # Ensure parent user row exists for foreign-key integrity
        existing_u = self._exec("SELECT id FROM users WHERE id = ?", (profile.user_id,))
        if not existing_u:
            self._exec(
                "INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
                (profile.user_id, f"{profile.user_id}@local", "auto", now),
            )

        rows = self._exec("SELECT version FROM profiles WHERE user_id = ?", (profile.user_id,))
        if not rows:
            new_ver = 1
            self._exec(
                "INSERT INTO profiles (user_id, skills_json, hours_per_week, weeks_available, "
                "team_size, compute, goal, interests_json, version, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    profile.user_id,
                    json.dumps(profile.skills),
                    profile.hours_per_week,
                    profile.weeks_available,
                    profile.team_size,
                    profile.compute,
                    profile.goal,
                    json.dumps(profile.interests),
                    new_ver,
                    now,
                ),
            )
        else:
            new_ver = int(rows[0][0]) + 1
            self._exec(
                "UPDATE profiles SET skills_json=?, hours_per_week=?, weeks_available=?, "
                "team_size=?, compute=?, goal=?, interests_json=?, version=?, updated_at=? "
                "WHERE user_id=?",
                (
                    json.dumps(profile.skills),
                    profile.hours_per_week,
                    profile.weeks_available,
                    profile.team_size,
                    profile.compute,
                    profile.goal,
                    json.dumps(profile.interests),
                    new_ver,
                    now,
                    profile.user_id,
                ),
            )
        return new_ver

    def get_profile(self, user_id: str) -> tuple[StudentProfile | None, int]:
        rows = self._exec(
            "SELECT skills_json, hours_per_week, weeks_available, team_size, compute, "
            "goal, interests_json, version FROM profiles WHERE user_id = ?",
            (user_id,),
        )
        if not rows:
            return None, 0
        r = rows[0]
        prof = StudentProfile(
            user_id=user_id,
            skills=json.loads(r[0]),
            hours_per_week=float(r[1]),
            weeks_available=float(r[2]),
            team_size=int(r[3]),
            compute=r[4],
            goal=r[5],
            interests=json.loads(r[6]),
        )
        return prof, int(r[7])

    def save_verdict(self, idea_id: str, user_id: str, title: str, verdict: Verdict) -> None:
        now = datetime.now(UTC).isoformat()
        existing = self._exec("SELECT id FROM ideas WHERE id = ?", (idea_id,))
        if not existing:
            self._exec(
                "INSERT INTO ideas (id, user_id, title, source, created_at) VALUES (?, ?, ?, ?, ?)",
                (idea_id, user_id, title, "own", now),
            )
        vid = f"{idea_id}_v{verdict.version}_{verdict.run_id}"
        self._exec(
            "INSERT INTO idea_versions (id, idea_id, version, summary_text, created_at) VALUES (?, ?, ?, ?, ?)",
            (f"iv_{vid}", idea_id, verdict.version, title, now),
        )
        self._exec(
            "INSERT INTO verdicts (id, idea_id, version, run_id, verdict, stability, score, confidence, payload_json, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                vid,
                idea_id,
                verdict.version,
                verdict.run_id,
                verdict.verdict,
                verdict.stability,
                verdict.score,
                verdict.confidence,
                verdict.model_dump_json(),
                now,
            ),
        )
        for ds in verdict.scores:
            self._exec(
                "INSERT INTO dimension_scores (id, verdict_id, dimension, score, confidence, evidence_ids_json, rubric_version, model) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    f"{vid}_{ds.dimension}",
                    vid,
                    ds.dimension,
                    ds.score,
                    ds.confidence,
                    json.dumps(ds.evidence_ids),
                    ds.rubric_version,
                    ds.model,
                ),
            )

    def get_idea_versions(self, idea_id: str) -> list[Verdict]:
        rows = self._exec(
            "SELECT payload_json FROM verdicts WHERE idea_id = ? ORDER BY version ASC",
            (idea_id,),
        )
        return [Verdict.model_validate_json(r[0]) for r in rows]

    def list_ideas(self, user_id: str | None = None) -> list[dict[str, Any]]:
        if user_id:
            rows = self._exec("SELECT id, user_id, title FROM ideas WHERE user_id = ?", (user_id,))
        else:
            rows = self._exec("SELECT id, user_id, title FROM ideas")
        out: list[dict[str, Any]] = []
        for r in rows:
            iid = str(r[0])
            versions = self.get_idea_versions(iid)
            out.append(
                {
                    "idea_id": iid,
                    "user_id": str(r[1]),
                    "title": str(r[2]),
                    "version_count": len(versions),
                    "latest_verdict": versions[-1].model_dump() if versions else None,
                }
            )
        return out

    def record_approval(self, run_id: str, action: str, decision: str) -> None:
        now = datetime.now(UTC).isoformat()
        existing = self._exec("SELECT run_id FROM approvals WHERE run_id = ?", (run_id,))
        if existing:
            self._exec(
                "UPDATE approvals SET decision = ?, decided_at = ? WHERE run_id = ?",
                (decision, now, run_id),
            )
        else:
            self._exec(
                "INSERT INTO approvals (run_id, action, decision, decided_at) VALUES (?, ?, ?, ?)",
                (run_id, action, decision, now),
            )

    def record_trace_index(self, run_id: str, cost_usd: float, latency_ms: float, status: str) -> None:
        now = datetime.now(UTC).isoformat()
        existing = self._exec("SELECT run_id FROM traces_index WHERE run_id = ?", (run_id,))
        if existing:
            self._exec(
                "UPDATE traces_index SET cost_usd=?, latency_ms=?, status=? WHERE run_id=?",
                (cost_usd, latency_ms, status, run_id),
            )
        else:
            self._exec(
                "INSERT INTO traces_index (run_id, cost_usd, latency_ms, status, created_at) VALUES (?, ?, ?, ?, ?)",
                (run_id, cost_usd, latency_ms, status, now),
            )


# Backwards-compatible alias
InMemoryRepository = SqlRepository
