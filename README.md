# Idea Generator with Go / No-Go (CS4032)

An interactive multi-agent system that collects startup ideas, products, and niches from public sources, organizes them into a niche/trend map, and helps students **Discover** or **Validate** project ideas with deterministic, evidence-backed verdicts (`GO`, `PIVOT`, `NO-GO`, `INSUFFICIENT_EVIDENCE`).

## Repository Layout

- `services/` — Independent containerized microservices (`gateway`, `ui`, `orchestrator`, `scouts`, `tools`, `kb`, `analyst`, `ideation`, `validators`, `scorer`, `verdict`, `critic`, `agentops`)
- `jobs/` — Batch/offline jobs (`ingestion`, `finetune`, `evaluation`)
- `config/` — Shared JSON/Pydantic schemas (`config/schemas/`) and verdict weights/thresholds
- `rubrics/` — Versioned dimension rubrics (0–5 anchors and worked examples)
- `eval/` — Retrieval test queries, labelled verdict sets, and evaluation harnesses
- `k8s/` — Kubernetes manifests (`idea-validator` namespace, NetworkPolicy, HPA, CronJobs, Jobs)
- `docs/` — Report, Design Decision Records (`docs/decisions/`), AI-usage log, contribution table, and screenshots
- `.github/workflows/` — Pull request CI checks
- `Jenkinsfile` — Post-merge delivery and nightly evaluation pipeline

## Quick Start (Local Development)

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Create a virtual environment and run unit tests:
   ```bash
   python -m venv .venv
   # Windows PowerShell: .venv\Scripts\Activate.ps1
   # Linux/macOS: source .venv/bin/activate
   pip install -r requirements-dev.txt
   pytest services/verdict -q
   ```
3. Run the Verdict Engine locally:
   ```bash
   uvicorn src.main:app --app-dir services/verdict --host 0.0.0.0 --port 8000
   ```
4. Start the full stack with Docker Compose (development only):
   ```bash
   docker compose up --build
   ```

- Live CI verification PR.
