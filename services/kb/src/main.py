from __future__ import annotations

import hashlib
import math
import re
from collections import Counter
from datetime import UTC, datetime

from fastapi import FastAPI
from pydantic import BaseModel, Field

from config.schemas import EvidenceItem, IdeaCard

TOKEN_RE = re.compile(r"[a-z0-9]+")


def tokenize(text: str) -> list[str]:
    return TOKEN_RE.findall(text.lower())


def hashed_vector(text: str, dims: int = 128) -> list[float]:
    """Deterministic lightweight embedding vector (char-3gram + token hashing)."""
    vec = [0.0] * dims
    tokens = tokenize(text)
    for tok in tokens:
        idx = int(hashlib.md5(tok.encode("utf-8")).hexdigest(), 16) % dims
        vec[idx] += 1.0
        if len(tok) >= 3:
            for i in range(len(tok) - 2):
                gram = tok[i : i + 3]
                gidx = int(hashlib.md5(gram.encode("utf-8")).hexdigest(), 16) % dims
                vec[gidx] += 0.5
    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [v / norm for v in vec]
    return vec


def cosine_sim(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b, strict=False))


def chunk_card(card: IdeaCard, max_chars: int = 240) -> list[tuple[str, str]]:
    """Split card text into chunks while preserving card_id in evidence_id."""
    full_text = f"{card.name}. {card.summary}. {card.problem}. {card.text}".strip()
    words = full_text.split()
    chunks: list[tuple[str, str]] = []
    cur: list[str] = []
    cur_len = 0
    idx = 0
    for w in words:
        if cur_len + len(w) + 1 > max_chars and cur:
            chunks.append((f"{card.id}#c{idx}", " ".join(cur)))
            idx += 1
            cur = [w]
            cur_len = len(w)
        else:
            cur.append(w)
            cur_len += len(w) + 1
    if cur:
        chunks.append((f"{card.id}#c{idx}", " ".join(cur)))
    return chunks or [(f"{card.id}#c0", card.summary or card.name)]


class SearchRequest(BaseModel):
    query: str
    top_k: int = Field(default=5, ge=1, le=50)
    source: str | None = None
    niche: str | None = None
    date_from: str | None = None
    date_to: str | None = None


class SearchResultItem(BaseModel):
    evidence: EvidenceItem
    score: float
    niche_tags: list[str] = Field(default_factory=list)


class SearchResponse(BaseModel):
    query: str
    total_indexed_cards: int
    results: list[SearchResultItem]


class IngestRequest(BaseModel):
    cards: list[IdeaCard]


class IngestResponse(BaseModel):
    added: int
    dropped_duplicates: int
    total_cards: int
    total_chunks: int


class KBStats(BaseModel):
    total_cards: int
    total_chunks: int
    by_source: dict[str, int]
    by_niche: dict[str, int]
    latest_fetched_at: str | None


class _IndexedChunk:
    def __init__(self, evidence_id: str, card: IdeaCard, quote: str) -> None:
        self.evidence_id = evidence_id
        self.card = card
        self.quote = quote
        self.tokens = Counter(tokenize(f"{card.name} {' '.join(card.niche_tags)} {quote}"))
        self.vec = hashed_vector(f"{card.name} {quote}")


class KnowledgeBase:
    """In-memory + hybrid-retrieval Knowledge Base (vector + keyword + rerank)."""

    def __init__(self) -> None:
        self.cards: dict[str, IdeaCard] = {}
        self.url_index: set[str] = set()
        self.chunks: list[_IndexedChunk] = []

    def upsert_cards(self, cards: list[IdeaCard]) -> IngestResponse:
        added = 0
        dropped = 0
        for card in cards:
            norm_url = card.url.strip().lower()
            if card.id in self.cards or (norm_url and norm_url in self.url_index):
                dropped += 1
                continue
            self.cards[card.id] = card
            if norm_url:
                self.url_index.add(norm_url)
            for ev_id, quote in chunk_card(card):
                self.chunks.append(_IndexedChunk(ev_id, card, quote))
            added += 1
        return IngestResponse(
            added=added,
            dropped_duplicates=dropped,
            total_cards=len(self.cards),
            total_chunks=len(self.chunks),
        )

    def search(self, req: SearchRequest) -> SearchResponse:
        q_tokens = tokenize(req.query)
        q_vec = hashed_vector(req.query)
        now_iso = datetime.now(UTC).isoformat()

        scored: list[tuple[float, _IndexedChunk]] = []
        for ch in self.chunks:
            c = ch.card
            if req.source and c.source != req.source:
                continue
            if req.niche and req.niche.lower() not in [t.lower() for t in c.niche_tags]:
                continue
            if req.date_from and c.published_at < req.date_from:
                continue
            if req.date_to and c.published_at > req.date_to:
                continue

            # Hybrid score: keyword overlap + cosine similarity + exact phrase/name boost
            kw_hits = sum(min(2, ch.tokens[t]) for t in q_tokens)
            kw_score = kw_hits / max(1, len(q_tokens))
            vec_score = cosine_sim(q_vec, ch.vec)
            exact_boost = 0.35 if req.query.lower() in c.name.lower() else 0.0
            hybrid = 0.55 * kw_score + 0.45 * vec_score + exact_boost
            if (kw_hits > 0 or vec_score >= 0.75) and hybrid > 0:
                scored.append((hybrid, ch))

        scored.sort(key=lambda item: item[0], reverse=True)
        seen_cards: set[str] = set()
        results: list[SearchResultItem] = []
        for score, ch in scored:
            if ch.card.id in seen_cards:
                continue
            seen_cards.add(ch.card.id)
            results.append(
                SearchResultItem(
                    evidence=EvidenceItem(
                        evidence_id=ch.evidence_id,
                        card_id=ch.card.id,
                        quote=ch.quote,
                        source=ch.card.source,
                        url=ch.card.url,
                        retrieved_at=now_iso,
                    ),
                    score=round(score, 4),
                    niche_tags=ch.card.niche_tags,
                )
            )
            if len(results) >= req.top_k:
                break

        return SearchResponse(
            query=req.query,
            total_indexed_cards=len(self.cards),
            results=results,
        )

    def stats(self) -> KBStats:
        by_source: Counter[str] = Counter()
        by_niche: Counter[str] = Counter()
        latest: str | None = None
        for card in self.cards.values():
            by_source[card.source] += 1
            for tag in card.niche_tags:
                by_niche[tag] += 1
            if latest is None or card.fetched_at > latest:
                latest = card.fetched_at
        return KBStats(
            total_cards=len(self.cards),
            total_chunks=len(self.chunks),
            by_source=dict(by_source),
            by_niche=dict(by_niche),
            latest_fetched_at=latest,
        )


kb = KnowledgeBase()
app = FastAPI(title="M6 Knowledge Base (RAG)", version="1.0.0")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "alive"}


@app.get("/ready")
def ready() -> dict[str, str]:
    return {"status": "ready"}


@app.post("/cards", response_model=IngestResponse)
def post_cards(req: IngestRequest) -> IngestResponse:
    return kb.upsert_cards(req.cards)


@app.post("/search", response_model=SearchResponse)
def post_search(req: SearchRequest) -> SearchResponse:
    return kb.search(req)


@app.get("/stats", response_model=KBStats)
def get_stats() -> KBStats:
    return kb.stats()
