from __future__ import annotations

from fastapi.testclient import TestClient

from services.gateway.src.main import app


def test_gateway_end_to_end_u1_to_u10() -> None:
    client = TestClient(app)
    assert client.get("/health").status_code == 200
    assert client.get("/ready").status_code == 200

    # U1: Register (cookie + token), login, update profile
    reg = client.post("/auth/register", json={"email": "s1@nu.edu.pk", "password": "secret"})
    assert reg.status_code == 200
    assert "session_token" in reg.cookies
    token = reg.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    prof_put = client.put(
        "/profile",
        headers=headers,
        json={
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

    # U5: Clarifying question pause + answer
    clarify_run = client.post(
        "/validate",
        headers=headers,
        json={
            "idea_id": "idea_u5",
            "idea_title": "Kubernetes Cost Helper",
            "idea_summary": "Please clarify target user for cluster spend alerts",
            "estimated_hours": 85,
            "profile": profile,
        },
    )
    assert clarify_run.status_code == 200
    assert clarify_run.json()["status"] == "awaiting_question"
    answered = client.post(
        f"/runs/{clarify_run.json()['run_id']}/answer",
        headers=headers,
        json={"question_id": "q1", "answer": "Solo developer"},
    )
    assert answered.status_code == 200
    assert answered.json()["status"] == "completed"

    # U6 + U3: Validate + typed SSE stream + Trace + Drift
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
    assert len(val.json()["verdicts"][0]["evidence"]) >= 1

    sse = client.get(f"/runs/{val.json()['run_id']}/events")
    assert sse.status_code == 200
    assert '"type": "agent_started"' in sse.text
    assert '"type": "completed"' in sse.text

    trace_resp = client.get(f"/runs/{val.json()['run_id']}/trace")
    assert trace_resp.status_code == 200
    assert len(trace_resp.json()) >= 3

    drift_resp = client.get("/drift")
    assert drift_resp.status_code == 200
    assert drift_resp.json()["total_cards"] >= 1500

    # U7/U8: What-if & Challenge
    whatif = client.post(
        "/ideas/idea_u6/whatif",
        headers=headers,
        json={"change": "Narrow to K8s CNI segment", "overrides": {"competition": 4.5}},
    )
    assert whatif.status_code == 200
    assert whatif.json()["version"] == 2

    chal = client.post(
        "/ideas/idea_u6/challenge",
        headers=headers,
        json={"claim_id": "c1", "dimension": "demand_pain", "objections_count": 1},
    )
    assert chal.status_code == 200
    assert chal.json()["updated_verdict"]["version"] == 3
    assert chal.json()["status"] == "removed"

    # U9: History & Compare
    ideas = client.get("/ideas", headers=headers)
    assert ideas.status_code == 200
    assert len(ideas.json()) >= 2
    comp = client.get("/compare?a=idea_u6&b=idea_u5", headers=headers)
    assert comp.status_code == 200
    assert "idea_a" in comp.json() and "idea_b" in comp.json()
    assert client.get("/metrics").status_code == 200
