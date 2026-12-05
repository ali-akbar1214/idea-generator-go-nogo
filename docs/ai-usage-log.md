# AI-Usage Log

| Date | Tool | What you asked for | What you changed | Why |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-02 | Antigravity | Scaffold initial schemas, rubrics, and M11 Verdict Engine | Verified gate order, weighted score math, 14-run sensitivity, and Section 5.4 worked example; expanded rubrics to v2 with 0–5 worked examples per level | Guarantee deterministic repeatability and full rubric anchor coverage |
| 2026-12-04 | Cursor / AI | Scaffold React + Vite + TypeScript Decision Dossier UI (`services/ui`) | Authored Zod boundary schemas, MSW edge-case fixtures, SVG `VerdictRuler`, `vitest-axe` accessibility suite, and non-root `nginx-unprivileged` (UID 101) container | Ensure UI never computes verdicts and passes strict a11y/XSS/SSE tests |
| 2026-12-05 | Antigravity | Upgrade M2 SQL/Redis, M6 real ingestion + BM25/RRF RAG, HTTP microservice calls, and M10t LoRA training/eval | Replaced synthetic seed cards with 1,844 real YC/HN/GitHub cards (`data/cards_snapshot.jsonl`), added SQL migrations (`001_initial_schema.sql`), trained real `Qwen2.5-1.5B-Instruct` LoRA adapter, and ran live 3-way evaluation | Eliminate in-memory/synthetic shortcuts and report measured model metrics |
