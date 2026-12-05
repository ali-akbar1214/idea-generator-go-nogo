from __future__ import annotations

import json
from pathlib import Path

from jobs.ingestion.seed_corpus import load_snapshot_cards
from services.kb.src.main import KnowledgeBase, SearchRequest


def test_ingestion_dedupe_and_1500_real_cards() -> None:
    kb = KnowledgeBase(auto_load_snapshot=False)
    cards = load_snapshot_cards()
    res1 = kb.upsert_cards(cards)
    assert res1.added >= 1500
    assert res1.total_cards >= 1500

    # Repeatable without duplicates
    res2 = kb.upsert_cards(cards[:100])
    assert res2.added == 0
    assert res2.dropped_duplicates == 100
    stats = kb.stats()
    assert stats.total_cards == res1.total_cards
    assert len(stats.by_source) >= 3
    # Verify real URLs (not example.org)
    sample = next(iter(kb.cards.values()))
    assert "example.org" not in sample.url


def test_retrieval_quality_gate_on_20_queries() -> None:
    kb = KnowledgeBase(auto_load_snapshot=True)
    assert kb.stats().total_cards >= 1500

    queries_path = Path(__file__).parent / "queries.json"
    queries = json.loads(queries_path.read_text(encoding="utf-8"))
    assert len(queries) >= 20

    hits = 0
    for q in queries:
        resp = kb.search(SearchRequest(query=q["query"], top_k=5))
        if "expected_card_id" in q:
            if any(r.evidence.card_id == q["expected_card_id"] for r in resp.results):
                hits += 1
        elif any(q["expected_niche"] in r.niche_tags for r in resp.results):
            hits += 1

    recall_at_5 = hits / len(queries)
    assert recall_at_5 >= 0.85, f"Recall@5 dropped below baseline: {recall_at_5:.2f}"
