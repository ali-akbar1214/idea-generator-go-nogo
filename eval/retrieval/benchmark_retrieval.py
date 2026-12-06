"""Benchmark Vector-only (sublinear TF cosine), Keyword-only (BM25), and Hybrid (BM25 + TF Vector + RRF + Reranker)."""

from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

from services.kb.src.main import KnowledgeBase, SearchRequest, cosine_sim, hashed_vector, tokenize


def _eval_mode(kb: KnowledgeBase, queries: list[dict[str, str]], mode: str) -> dict[str, Any]:
    n_docs = max(1, len(kb.chunks))
    hits = 0
    mrr_sum = 0.0
    t0 = time.perf_counter()

    for q in queries:
        q_text = q["query"]
        if mode == "hybrid":
            resp = kb.search(SearchRequest(query=q_text, top_k=5))
            ranked_cards = [(r.evidence.card_id, r.niche_tags) for r in resp.results]
        else:
            q_toks = tokenize(q_text)
            q_vec = hashed_vector(q_text)
            scored: list[tuple[float, str, list[str]]] = []
            seen: set[str] = set()
            for ch in kb.chunks:
                val = cosine_sim(q_vec, ch.vec) if mode == "vector_only" else kb._bm25(q_toks, ch, n_docs)
                scored.append((val, ch.card.id, ch.card.niche_tags))
            scored.sort(key=lambda x: x[0], reverse=True)
            ranked_cards = []
            for val, cid, tags in scored:
                if cid in seen or val <= 0.0:
                    continue
                seen.add(cid)
                ranked_cards.append((cid, tags))
                if len(ranked_cards) >= 5:
                    break

        matched_rank: int | None = None
        for rank_idx, (cid, tags) in enumerate(ranked_cards, start=1):
            if "expected_card_id" in q:
                if cid == q["expected_card_id"]:
                    matched_rank = rank_idx
                    break
            elif q["expected_niche"] in tags:
                matched_rank = rank_idx
                break
        if matched_rank is not None:
            hits += 1
            mrr_sum += 1.0 / matched_rank

    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    n_q = len(queries)
    return {
        "mode": mode,
        "recall_at_5": round(hits / n_q, 3),
        "hits": hits,
        "total_queries": n_q,
        "mrr_at_5": round(mrr_sum / n_q, 3),
        "avg_latency_ms": round(elapsed_ms / n_q, 2),
    }


def main() -> None:
    kb = KnowledgeBase(auto_load_snapshot=True)
    queries = json.loads((Path(__file__).parent / "queries.json").read_text(encoding="utf-8"))
    results = {
        "corpus_cards": kb.stats().total_cards,
        "vector_note": "Sublinear TF + char-3gram hashed cosine similarity (512-d deterministic bag-of-ngrams), not learned neural embeddings.",
        "modes": [
            _eval_mode(kb, queries, "vector_only"),
            _eval_mode(kb, queries, "keyword_only"),
            _eval_mode(kb, queries, "hybrid"),
        ],
    }
    out_path = Path("eval/retrieval/retrieval_comparison.json")
    out_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
