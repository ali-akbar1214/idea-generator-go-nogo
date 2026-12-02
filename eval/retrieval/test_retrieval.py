from __future__ import annotations

import json
from pathlib import Path

from jobs.ingestion.seed_corpus import generate_seed_cards
from services.kb.src.main import KnowledgeBase, SearchRequest


def test_ingestion_dedupe_and_1500_cards() -> None:
    kb = KnowledgeBase()
    cards = generate_seed_cards(1520)
    res1 = kb.upsert_cards(cards)
    assert res1.added == 1520
    assert res1.total_cards >= 1500

    # Repeatable without duplicates
    res2 = kb.upsert_cards(cards[:50])
    assert res2.added == 0
    assert res2.dropped_duplicates == 50
    assert kb.stats().total_cards == 1520
    assert len(kb.stats().by_source) >= 3


def test_retrieval_quality_gate_on_20_queries() -> None:
    kb = KnowledgeBase()
    kb.upsert_cards(generate_seed_cards(1520))

    queries_path = Path(__file__).parent / "queries.json"
    queries = json.loads(queries_path.read_text(encoding="utf-8"))
    assert len(queries) >= 20

    hits = 0
    for q in queries:
        resp = kb.search(SearchRequest(query=q["query"], top_k=5))
        if any(q["expected_niche"] in r.niche_tags for r in resp.results):
            hits += 1

    recall_at_5 = hits / len(queries)
    assert recall_at_5 >= 0.85, f"Recall@5 dropped below baseline: {recall_at_5:.2f}"
