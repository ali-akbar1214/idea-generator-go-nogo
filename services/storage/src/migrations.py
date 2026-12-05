from __future__ import annotations

import sqlite3
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

MIGRATIONS_DIR = Path(__file__).resolve().parents[1] / "migrations"


def apply_sqlite_migrations(conn: sqlite3.Connection) -> list[str]:
    conn.execute(
        "CREATE TABLE IF NOT EXISTS schema_migrations ("
        "version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)"
    )
    applied = {
        row[0] for row in conn.execute("SELECT version FROM schema_migrations").fetchall()
    }
    newly_applied: list[str] = []
    for sql_file in sorted(MIGRATIONS_DIR.glob("*.sql")):
        ver = sql_file.name
        if ver in applied:
            continue
        conn.executescript(sql_file.read_text(encoding="utf-8"))
        conn.execute(
            "INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)",
            (ver, datetime.now(UTC).isoformat()),
        )
        conn.commit()
        newly_applied.append(ver)
    return newly_applied


def apply_postgres_migrations(pg_conn: Any) -> list[str]:
    with pg_conn.cursor() as cur:
        cur.execute(
            "CREATE TABLE IF NOT EXISTS schema_migrations ("
            "version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)"
        )
        cur.execute("SELECT version FROM schema_migrations")
        applied = {row[0] for row in cur.fetchall()}
        newly_applied: list[str] = []
        for sql_file in sorted(MIGRATIONS_DIR.glob("*.sql")):
            ver = sql_file.name
            if ver in applied:
                continue
            cur.execute(sql_file.read_text(encoding="utf-8"))
            cur.execute(
                "INSERT INTO schema_migrations (version, applied_at) VALUES (%s, %s)",
                (ver, datetime.now(UTC).isoformat()),
            )
            newly_applied.append(ver)
    pg_conn.commit()
    return newly_applied
