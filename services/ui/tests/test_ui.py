from __future__ import annotations

from fastapi.testclient import TestClient

from services.ui.src.main import app


def test_ui_serves_html_and_runtime_config() -> None:
    client = TestClient(app)
    assert client.get("/health").status_code == 200
    assert client.get("/ready").status_code == 200

    cfg = client.get("/config.js")
    assert cfg.status_code == 200
    assert "apiBaseUrl" in cfg.text

    page = client.get("/")
    assert page.status_code == 200
    assert "Idea Generator with Go / No-Go" in page.text
    assert "Discover Ideas" in page.text
    assert "Validate Idea" in page.text
