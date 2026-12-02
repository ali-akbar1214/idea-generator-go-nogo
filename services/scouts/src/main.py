from __future__ import annotations

import json
import os
from datetime import UTC, datetime
from typing import Any

import httpx
from fastapi import FastAPI
from pydantic import BaseModel, Field

from config.schemas import IdeaCard

TOOLS_URL = os.getenv("TOOLS_URL", "http://tools:8000")


class ScoutRequest(BaseModel):
    source: str = Field(pattern="^(hn|github|reddit)$")
    query: str = "developer tools"
    limit: int = Field(default=10, ge=1, le=50)


class ScoutResponse(BaseModel):
    source: str
    cards: list[IdeaCard]
    errors: list[str] = Field(default_factory=list)


def _fetch_via_m5(
    url: str,
    tools_url: str = TOOLS_URL,
    client: httpx.Client | None = None,
) -> str:
    """All external internet requests from M4 MUST go through M5 POST /fetch."""
    if client is not None:
        resp = client.post(f"{tools_url}/fetch", json={"url": url}, timeout=15.0)
        resp.raise_for_status()
        return str(resp.json()["text"])
    with httpx.Client(timeout=15.0) as c:
        resp = c.post(f"{tools_url}/fetch", json={"url": url})
        resp.raise_for_status()
        return str(resp.json()["text"])


def _now_iso() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d")


def scout_hackernews(
    limit: int = 10,
    tools_url: str = TOOLS_URL,
    client: httpx.Client | None = None,
) -> tuple[list[IdeaCard], list[str]]:
    cards: list[IdeaCard] = []
    errors: list[str] = []
    try:
        raw_ids = _fetch_via_m5(
            "https://hacker-news.firebaseio.com/v0/showstories.json",
            tools_url=tools_url,
            client=client,
        )
        story_ids = json.loads(raw_ids)[:limit]
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        return [], [f"hn_index_error: {exc}"]

    today = _now_iso()
    for sid in story_ids:
        try:
            raw_item = _fetch_via_m5(
                f"https://hacker-news.firebaseio.com/v0/item/{sid}.json",
                tools_url=tools_url,
                client=client,
            )
            item: dict[str, Any] = json.loads(raw_item)
            title = str(item.get("title") or f"HN Show #{sid}")
            url = str(item.get("url") or f"https://news.ycombinator.com/item?id={sid}")
            text = str(item.get("text") or title)
            cards.append(
                IdeaCard(
                    id=f"hn_{sid}",
                    name=title[:80],
                    summary=title,
                    problem=text[:300],
                    customer="developers",
                    niche_tags=["hackernews", "show-hn"],
                    stage="launched",
                    source="hackernews",
                    url=url,
                    published_at=today,
                    fetched_at=today,
                    text=f"{title}. {text}",
                )
            )
        except (httpx.HTTPError, ValueError, KeyError) as exc:
            errors.append(f"hn_item_{sid}: {exc}")
    return cards, errors


def scout_github(
    query: str = "developer tools",
    limit: int = 10,
    tools_url: str = TOOLS_URL,
    client: httpx.Client | None = None,
) -> tuple[list[IdeaCard], list[str]]:
    cards: list[IdeaCard] = []
    errors: list[str] = []
    try:
        raw = _fetch_via_m5(
            f"https://api.github.com/search/repositories?q={query}&sort=stars&per_page={limit}",
            tools_url=tools_url,
            client=client,
        )
        payload = json.loads(raw)
        items = payload.get("items", [])[:limit]
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        return [], [f"github_search_error: {exc}"]

    today = _now_iso()
    for repo in items:
        rid = repo.get("id", "unknown")
        name = str(repo.get("full_name") or repo.get("name") or f"repo_{rid}")
        desc = str(repo.get("description") or "Open source repository")
        url = str(repo.get("html_url") or "https://github.com")
        topics = repo.get("topics") or ["opensource"]
        cards.append(
            IdeaCard(
                id=f"gh_{rid}",
                name=name,
                summary=desc[:160],
                problem=desc,
                customer="developers",
                niche_tags=[str(t) for t in topics[:4]],
                stage="launched",
                source="github",
                url=url,
                published_at=str(repo.get("created_at", today))[:10],
                fetched_at=today,
                text=f"{name}: {desc}",
            )
        )
    return cards, errors


def scout_reddit(
    query: str = "SaaS",
    limit: int = 10,
    tools_url: str = TOOLS_URL,
    client: httpx.Client | None = None,
) -> tuple[list[IdeaCard], list[str]]:
    cards: list[IdeaCard] = []
    errors: list[str] = []
    try:
        raw = _fetch_via_m5(
            f"https://www.reddit.com/r/{query}/top.json?limit={limit}&t=month",
            tools_url=tools_url,
            client=client,
        )
        payload = json.loads(raw)
        children = payload.get("data", {}).get("children", [])[:limit]
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        return [], [f"reddit_error: {exc}"]

    today = _now_iso()
    for child in children:
        data = child.get("data", {})
        pid = data.get("id", "unknown")
        title = str(data.get("title") or f"Reddit #{pid}")
        selftext = str(data.get("selftext") or title)
        permalink = str(data.get("permalink") or "")
        url = f"https://www.reddit.com{permalink}" if permalink else "https://www.reddit.com"
        cards.append(
            IdeaCard(
                id=f"rd_{pid}",
                name=title[:80],
                summary=title,
                problem=selftext[:400],
                customer="founders",
                niche_tags=[query.lower(), "reddit"],
                stage="unknown",
                source="reddit",
                url=url,
                published_at=today,
                fetched_at=today,
                text=f"{title}. {selftext}",
            )
        )
    return cards, errors


def run_scout(
    req: ScoutRequest,
    tools_url: str = TOOLS_URL,
    client: httpx.Client | None = None,
) -> ScoutResponse:
    if req.source == "hn":
        cards, errors = scout_hackernews(limit=req.limit, tools_url=tools_url, client=client)
    elif req.source == "github":
        cards, errors = scout_github(
            query=req.query, limit=req.limit, tools_url=tools_url, client=client
        )
    else:
        cards, errors = scout_reddit(
            query=req.query, limit=req.limit, tools_url=tools_url, client=client
        )
    return ScoutResponse(source=req.source, cards=cards, errors=errors)


app = FastAPI(title="M4 Scout Agents", version="1.0.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/scout", response_model=ScoutResponse)
def post_scout(req: ScoutRequest) -> ScoutResponse:
    return run_scout(req)
