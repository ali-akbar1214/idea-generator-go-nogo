from __future__ import annotations

import html
import re
import time
from collections import defaultdict, deque
from urllib.parse import urlparse
from urllib.robotparser import RobotFileParser

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

ALLOWED_DOMAINS: set[str] = {
    "hacker-news.firebaseio.com",
    "hn.algolia.com",
    "api.github.com",
    "www.reddit.com",
    "oauth.reddit.com",
    "api.producthunt.com",
    "www.ycombinator.com",
    "yc-oss.github.io",
}

INJECTION_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions?", re.IGNORECASE),
    re.compile(r"disregard\s+(all\s+)?(previous|prior|above)\s+instructions?", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+(?:a|an)\s+", re.IGNORECASE),
    re.compile(r"<\s*\|?\s*(system|im_start|im_end|endoftext)\s*\|?\s*>", re.IGNORECASE),
    re.compile(r"^\s*(system|assistant|developer)\s*:\s*", re.IGNORECASE | re.MULTILINE),
    re.compile(r"override\s+(the\s+)?(verdict|score|rubric)", re.IGNORECASE),
]


class FetchRequest(BaseModel):
    url: str
    timeout_s: float = Field(default=10.0, ge=1.0, le=30.0)
    bypass_cache: bool = False


class FetchResponse(BaseModel):
    url: str
    domain: str
    status_code: int
    text: str
    sanitized: bool
    stripped_injections: int
    cache_hit: bool


class DomainRateLimiter:
    """Sliding-window per-domain rate limiter."""

    def __init__(self, max_requests: int = 30, window_s: float = 60.0) -> None:
        self.max_requests = max_requests
        self.window_s = window_s
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, domain: str) -> bool:
        now = time.monotonic()
        q = self._hits[domain]
        while q and now - q[0] > self.window_s:
            q.popleft()
        if len(q) >= self.max_requests:
            return False
        q.append(now)
        return True


def sanitize_fetched_text(raw: str) -> tuple[str, int]:
    """Strip HTML tags and model-directed prompt injection patterns from fetched text."""
    text = re.sub(r"<script[^>]*>.*?</script>", " ", raw, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<style[^>]*>.*?</style>", " ", text, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)

    stripped_count = 0
    for pattern in INJECTION_PATTERNS:
        text, n = pattern.subn("[REDACTED_INSTRUCTION]", text)
        stripped_count += n

    text = re.sub(r"\s+", " ", text).strip()
    return text, stripped_count


class ToolLayerService:
    """Controlled single-exit internet fetcher for M4 scouts."""

    def __init__(
        self,
        allowed_domains: set[str] | None = None,
        rate_limiter: DomainRateLimiter | None = None,
        cache_ttl_s: float = 300.0,
    ) -> None:
        self.allowed_domains = allowed_domains or set(ALLOWED_DOMAINS)
        self.rate_limiter = rate_limiter or DomainRateLimiter()
        self.cache_ttl_s = cache_ttl_s
        self._cache: dict[str, tuple[float, FetchResponse]] = {}
        self._robots_cache: dict[str, RobotFileParser] = {}

    def _validate_url(self, url: str) -> str:
        parsed = urlparse(url)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise HTTPException(status_code=400, detail="Invalid URL scheme or host")
        domain = parsed.hostname or ""
        if domain not in self.allowed_domains:
            raise HTTPException(
                status_code=403, detail=f"Domain '{domain}' is not in M5 allow-list"
            )
        return domain

    def _check_robots(self, url: str, domain: str) -> bool:
        if domain not in self._robots_cache:
            rp = RobotFileParser()
            rp.set_url(f"https://{domain}/robots.txt")
            try:
                resp = httpx.get(
                    f"https://{domain}/robots.txt",
                    timeout=3.0,
                    headers={"User-Agent": "CS4032-IdeaValidator-Scout/1.0"},
                )
                if resp.status_code == 200:
                    rp.parse(resp.text.splitlines())
                else:
                    rp.parse(["User-agent: *", "Allow: /"])
            except httpx.HTTPError:
                rp.parse(["User-agent: *", "Allow: /"])
            self._robots_cache[domain] = rp
        return self._robots_cache[domain].can_fetch("CS4032-IdeaValidator-Scout", url)

    def fetch(self, req: FetchRequest, transport: httpx.BaseTransport | None = None) -> FetchResponse:
        domain = self._validate_url(req.url)

        if not req.bypass_cache and req.url in self._cache:
            ts, cached = self._cache[req.url]
            if time.monotonic() - ts < self.cache_ttl_s:
                return cached.model_copy(update={"cache_hit": True})

        if not self.rate_limiter.allow(domain):
            raise HTTPException(status_code=429, detail=f"Rate limit exceeded for {domain}")

        if not self._check_robots(req.url, domain):
            raise HTTPException(status_code=403, detail=f"Blocked by robots.txt on {domain}")

        with httpx.Client(timeout=req.timeout_s, transport=transport) as client:
            resp = client.get(
                req.url,
                headers={"User-Agent": "CS4032-IdeaValidator-Scout/1.0"},
            )
            resp.raise_for_status()

        cleaned, stripped = sanitize_fetched_text(resp.text)
        result = FetchResponse(
            url=req.url,
            domain=domain,
            status_code=resp.status_code,
            text=cleaned,
            sanitized=True,
            stripped_injections=stripped,
            cache_hit=False,
        )
        self._cache[req.url] = (time.monotonic(), result)
        return result


app = FastAPI(title="M5 Tool Layer", version="1.0.0")
service = ToolLayerService()


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/fetch", response_model=FetchResponse)
def post_fetch(req: FetchRequest) -> FetchResponse:
    return service.fetch(req)
