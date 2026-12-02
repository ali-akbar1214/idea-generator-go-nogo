from __future__ import annotations

import json

import httpx

from services.scouts.src.main import ScoutRequest, run_scout


def test_scouts_route_exclusively_through_m5() -> None:
    called_urls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        called_urls.append(str(request.url))
        body = json.loads(request.content.decode())
        target = body["url"]
        if "showstories" in target:
            return httpx.Response(200, json={"text": json.dumps([101, 102])})
        if "item/101" in target:
            return httpx.Response(
                200,
                json={
                    "text": json.dumps(
                        {"id": 101, "title": "Show HN: K8s Cost Watch", "text": "Track pod spend"}
                    )
                },
            )
        if "item/102" in target:
            return httpx.Response(500, text="upstream error")
        return httpx.Response(404)

    with httpx.Client(transport=httpx.MockTransport(handler)) as client:
        res = run_scout(
            ScoutRequest(source="hn", limit=2),
            tools_url="http://tools:8000",
            client=client,
        )
    assert all(u.startswith("http://tools:8000/fetch") for u in called_urls)
    assert len(res.cards) == 1
    assert res.cards[0].id == "hn_101"
    assert len(res.errors) == 1
