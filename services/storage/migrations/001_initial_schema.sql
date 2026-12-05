-- M2 Application & M6/M7 Knowledge Base Schema (Project_Guide.pdf Section 2)

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id),
    skills_json TEXT NOT NULL,
    hours_per_week REAL NOT NULL,
    weeks_available REAL NOT NULL,
    team_size INTEGER NOT NULL,
    compute TEXT NOT NULL,
    goal TEXT NOT NULL,
    interests_json TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ideas (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'own',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS idea_versions (
    id TEXT PRIMARY KEY,
    idea_id TEXT NOT NULL REFERENCES ideas(id),
    version INTEGER NOT NULL,
    summary_text TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS verdicts (
    id TEXT PRIMARY KEY,
    idea_id TEXT NOT NULL REFERENCES ideas(id),
    version INTEGER NOT NULL,
    run_id TEXT NOT NULL,
    verdict TEXT NOT NULL,
    stability TEXT NOT NULL,
    score REAL NOT NULL,
    confidence REAL NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dimension_scores (
    id TEXT PRIMARY KEY,
    verdict_id TEXT NOT NULL REFERENCES verdicts(id),
    dimension TEXT NOT NULL,
    score REAL NOT NULL,
    confidence REAL NOT NULL,
    evidence_ids_json TEXT NOT NULL,
    rubric_version TEXT NOT NULL,
    model TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS approvals (
    run_id TEXT PRIMARY KEY,
    action TEXT NOT NULL,
    decision TEXT NOT NULL,
    decided_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS traces_index (
    run_id TEXT PRIMARY KEY,
    cost_usd REAL NOT NULL,
    latency_ms REAL NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conversations (
    idea_id TEXT PRIMARY KEY,
    turns_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cards (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    one_liner TEXT NOT NULL,
    problem TEXT NOT NULL,
    customer TEXT NOT NULL,
    niche TEXT NOT NULL,
    payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS card_sources (
    card_id TEXT PRIMARY KEY REFERENCES cards(id),
    platform TEXT NOT NULL,
    url TEXT NOT NULL,
    fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS niches (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    size INTEGER NOT NULL,
    trend_slope REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS niche_stats (
    niche_id TEXT NOT NULL,
    month TEXT NOT NULL,
    launches INTEGER NOT NULL,
    mentions INTEGER NOT NULL,
    PRIMARY KEY (niche_id, month)
);

CREATE TABLE IF NOT EXISTS ingestion_runs (
    run_id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    added INTEGER NOT NULL,
    dropped INTEGER NOT NULL,
    ran_at TEXT NOT NULL
);
