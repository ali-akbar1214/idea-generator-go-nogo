from __future__ import annotations

from fastapi.testclient import TestClient

from services.gateway.src.main import app


def test_gateway_end_to_end_u1_to_u10() -> None:
    client = TestClient(app)
    assert client.get("/health").status_code == 200
    assert client.get("/ready").status_code == 200

    # U1: Register, login, update profile
    reg = client.post("/auth/register", json={"email": "s1@nu.edu.pk", "password": "secret"})
    assert reg.status_code == 200
    token = reg.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    prof_put = client.put(
        "/profile",
        headers=headers,
        json={
            "user_id": "ignored",
            "skills": ["python", "docker"],
            "hours_per_week": 12,
            "weeks_available": 12,
            "team_size": 2,
            "compute": "laptop",
            "goal": "portfolio",
            "interests": ["devtools"],
        },
    )
    assert prof_put.status_code == 200
    profile = prof_put.json()["profile"]

    # U2: Discover
    disc = client.post("/discover", headers=headers, json={"profile": profile, "niche_wish": "devtools"})
    assert disc.status_code == 200
    assert disc.json()["status"] == "completed"
    assert len(disc.json()["verdicts"]) >= 1

    # U4: Budget approval pause + approve
    over_budget = client.post(
        "/validate",
        headers=headers,
        json={
            "idea_id": "idea_u4",
            "idea_title": "CI Log Triage Copilot",
            "idea_summary": "Diagnose flaky CI tests",
            "estimated_hours": 80,
            "profile": profile,
            "budget_limit_usd": 0.01,
        },
    )
    assert over_budget.status_code == 200
    assert over_budget.json()["status"] == "awaiting_approval"
    run_id = over_budget.json()["run_id"]

    approved = client.post(f"/runs/{run_id}/approve", headers=headers, json={"approved": True})
    assert approved.status_code == 200
    assert approved.json()["status"] == "completed"

    # U5/U6: Validate + SSE stream
    val = client.post(
        "/validate",
        headers=headers,
        json={
            "idea_id": "idea_u6",
            "idea_title": "K8s NetworkPolicy Auditor",
            "idea_summary": "Audit cluster egress policies",
            "estimated_hours": 90,
            "profile": profile,
        },
    )
    assert val.status_code == 200
    assert val.json()["status"] == "completed"
    sse = client.get(f"/runs/{val.json()['run_id']}/events")
    assert sse.status_code == 200
    assert "data:" in sse.text

    # U7/U8: What-if & Challenge
    whatif = client.post(
        "/ideas/idea_u6/whatif",
        headers=headers,
        json={"overrides": {"competition": 4.5}},
    )
    assert whatif.status_code == 200
    assert whatif.json()["version"] == 2

    chal = client.post(
        "/ideas/idea_u6/challenge",
        headers=headers,
        json={"dimension": "demand_pain", "objections_count": 1},
    )
    assert chal.status_code == 200
    assert chal.json()["version"] == 3

    # U9: History & Compare
    ideas = client.get("/ideas", headers=headers)
    assert ideas.status_code == 200
    assert len(ideas.json()) >= 1
    assert client.get("/metrics").status_code == 200
