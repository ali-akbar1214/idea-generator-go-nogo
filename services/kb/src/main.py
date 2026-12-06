from __future__ import annotations

import hashlib
import math
import re
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

from fastapi import FastAPI
from pydantic import BaseModel, Field

from config.schemas import EvidenceItem, IdeaCard

TOKEN_RE = re.compile(r"[a-z0-9]+")
DEFAULT_SNAPSHOT = Path(__file__).resolve().parents[3] / "data" / "cards_snapshot.jsonl"


def tokenize(text: str) -> list[str]:
    return TOKEN_RE.findall(text.lower())


def hashed_vector(text: str, dims: int = 512) -> list[float]:
    """Sublinear TF + char-3gram dense projection vector for semantic similarity."""
    vec = [0.0] * dims
    counts = Counter(tokenize(text))
    for tok, tf in counts.items():
        w = 1.0 + math.log(tf)
        idx = int(hashlib.md5(tok.encode("utf-8")).hexdigest(), 16) % dims
        vec[idx] += w
        if len(tok) >= 3:
            for i in range(len(tok) - 2):
                gram = tok[i : i + 3]
                gidx = int(hashlib.md5(gram.encode("utf-8")).hexdigest(), 16) % dims
                vec[gidx] += 0.35 * w
    norm = math.sqrt(sum(v * v for v in vec))
    if norm > 0:
        vec = [v / norm for v in vec]
    return vec


def cosine_sim(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b, strict=False))


def chunk_card(card: IdeaCard, max_chars: int = 280) -> list[tuple[str, str]]:
    """Split card text into chunks while preserving card_id in evidence_id."""
    full_text = f"{card.name}. {card.summary}. {card.problem}".strip()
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
        doc_text = f"{card.name} {' '.join(card.niche_tags)} {quote}"
        toks = tokenize(doc_text)
        self.tokens = Counter(toks)
        self.doc_len = max(1, len(toks))
        self.vec = hashed_vector(doc_text)


class KnowledgeBase:
    """Hybrid Knowledge Base: Okapi BM25 + Vector Cosine + Reciprocal Rank Fusion + Reranking."""

    def __init__(self, auto_load_snapshot: bool = False) -> None:
        self.cards: dict[str, IdeaCard] = {}
        self.url_index: set[str] = set()
        self.chunks: list[_IndexedChunk] = []
        self.df: Counter[str] = Counter()
        self.avg_dl: float = 1.0
        if auto_load_snapshot and DEFAULT_SNAPSHOT.exists():
            cards = [
                IdeaCard.model_validate_json(ln)
                for ln in DEFAULT_SNAPSHOT.read_text(encoding="utf-8").splitlines()
                if ln.strip()
            ]
            self.upsert_cards(cards)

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
                ch = _IndexedChunk(ev_id, card, quote)
                self.chunks.append(ch)
                for term in ch.tokens:
                    self.df[term] += 1
            added += 1
        if self.chunks:
            self.avg_dl = sum(c.doc_len for c in self.chunks) / len(self.chunks)
        return IngestResponse(
            added=added,
            dropped_duplicates=dropped,
            total_cards=len(self.cards),
            total_chunks=len(self.chunks),
        )

    def _bm25(self, q_tokens: list[str], ch: _IndexedChunk, n_docs: int) -> float:
        k1 = 1.5
        b = 0.75
        score = 0.0
        for t in q_tokens:
            tf = ch.tokens.get(t, 0)
            if tf == 0:
                continue
            df = self.df.get(t, 0)
            idf = math.log(1.0 + (n_docs - df + 0.5) / (df + 0.5))
            denom = tf + k1 * (1.0 - b + b * (ch.doc_len / max(1.0, self.avg_dl)))
            score += idf * (tf * (k1 + 1.0)) / denom
        return score

    def search(self, req: SearchRequest) -> SearchResponse:
        q_tokens = tokenize(req.query)
        q_vec = hashed_vector(req.query)
        now_iso = datetime.now(UTC).isoformat()
        n_docs = max(1, len(self.chunks))

        candidates: list[tuple[int, float, float, _IndexedChunk]] = []
        filtered_pool: list[tuple[int, float, float, _IndexedChunk]] = []
        for idx, ch in enumerate(self.chunks):
            c = ch.card
            if req.source and c.source != req.source:
                continue
            if req.niche and req.niche.lower() not in [t.lower() for t in c.niche_tags]:
                continue
            if req.date_from and c.published_at < req.date_from:
                continue
            if req.date_to and c.published_at > req.date_to:
                continue

            bm25 = self._bm25(q_tokens, ch, n_docs)
            v_sim = cosine_sim(q_vec, ch.vec)
            filtered_pool.append((idx, bm25, v_sim, ch))
            if bm25 > 0.0 or v_sim >= 0.35:
                candidates.append((idx, bm25, v_sim, ch))

        # When exact BM25 finds few/no matches (e.g. typos), admit top char-3gram vector hits >= 0.26
        if len(candidates) < 5:
            seen_idx = {item[0] for item in candidates}
            vec_fallback = sorted(
                (it for it in filtered_pool if it[0] not in seen_idx and it[2] >= 0.26),
                key=lambda x: x[2],
                reverse=True,
            )[:20]
            candidates.extend(vec_fallback)

        if not candidates:
            return SearchResponse(query=req.query, total_indexed_cards=len(self.cards), results=[])

        # Stage 1: Reciprocal Rank Fusion (RRF) over BM25 rank and Vector rank
        by_bm25 = sorted(candidates, key=lambda x: x[1], reverse=True)
        by_vec = sorted(candidates, key=lambda x: x[2], reverse=True)
        bm25_rank = {item[0]: r for r, item in enumerate(by_bm25, start=1)}
        vec_rank = {item[0]: r for r, item in enumerate(by_vec, start=1)}

        # Sort by RRF across all candidates before truncating to top 120 so later platforms
        # (HN, GitHub) are not starved by insertion order.
        candidates.sort(
            key=lambda item: 1.0 / (60.0 + bm25_rank[item[0]]) + 1.0 / (60.0 + vec_rank[item[0]]),
            reverse=True,
        )

        # Stage 2: Cross-feature Reranker (RRF + exact title/phrase coverage + niche match)
        q_lower = req.query.strip().lower()
        q_set = set(q_tokens)
        reranked: list[tuple[float, _IndexedChunk]] = []
        for idx, bm25, v_sim, ch in candidates[:120]:
            rrf = 1.0 / (60.0 + bm25_rank[idx]) + 1.0 / (60.0 + vec_rank[idx])
            coverage = len(q_set & set(ch.tokens)) / max(1, len(q_set))
            title_boost = 0.25 if q_lower in ch.card.name.lower() else 0.0
            final_score = (
                rrf * 20.0 + 0.35 * coverage + 0.15 * v_sim + title_boost + 0.02 * min(bm25, 10.0)
            )
            reranked.append((final_score, ch))

        reranked.sort(key=lambda item: item[0], reverse=True)
        seen_cards: set[str] = set()
        results: list[SearchResultItem] = []

        def _append_chunk(score: float, ch: _IndexedChunk) -> None:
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

        # First pick top hit per distinct matching platform (up to top_k) for multi-platform proof.
        if req.top_k >= 3:
            seen_sources: set[str] = set()
            for score, ch in reranked:
                if ch.card.id in seen_cards or ch.card.source in seen_sources:
                    continue
                seen_sources.add(ch.card.source)
                _append_chunk(score, ch)
                if len(results) >= req.top_k:
                    break

        for score, ch in reranked:
            if len(results) >= req.top_k:
                break
            if ch.card.id in seen_cards:
                continue
            _append_chunk(score, ch)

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


kb = KnowledgeBase(auto_load_snapshot=True)
app = FastAPI(title="M6 Knowledge Base (RAG)", version="2.0.0")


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
