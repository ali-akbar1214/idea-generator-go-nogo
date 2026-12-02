from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import HTMLResponse, Response

app = FastAPI(title="M1 Web UI", version="1.0.0")
STATIC_DIR = Path(__file__).parent / "static"


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.get("/config.js")
def config_js() -> Response:
    api_url = os.getenv("API_URL", "http://localhost:8000")
    return Response(
        content=f'window.APP_CONFIG = {{ apiBaseUrl: "{api_url}" }};\n',
        media_type="application/javascript",
    )


@app.get("/", response_class=HTMLResponse)
def index() -> str:
    return (STATIC_DIR / "index.html").read_text(encoding="utf-8")
