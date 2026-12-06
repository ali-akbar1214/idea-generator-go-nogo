# DDR-002: Hybrid Search (Keyword + Vector) for M6 Knowledge Base

- **Title:** Use hybrid search (BM25 + sublinear TF vector cosine + RRF + reranker) for the knowledge base
- **Status:** Accepted
- **Context:** Sublinear TF hashed cosine similarity alone (384-d bag-of-ngrams, *not* learned neural embeddings) missed an exact repository query (`Recall@5 = 0.950`, `MRR@5 = 0.812`, `54.20 ms`), while pure BM25 keyword search had `Recall@5 = 1.000`, `MRR@5 = 0.975`, `3.61 ms`.
- **Options:**
  1. Vector only (TF cosine): `Recall@5 = 0.950`, `MRR@5 = 0.812`, `54.20 ms/query`
  2. Keyword only (Okapi BM25): `Recall@5 = 1.000`, `MRR@5 = 0.975`, `3.61 ms/query`
  3. Hybrid (BM25 + TF cosine + RRF + exact-name/coverage reranker): `Recall@5 = 1.000`, `MRR@5 = 1.000`, `50.13 ms/query`
- **Decision:** Option 3 — Hybrid search.
- **Why:** Achieves `1.000` Recall@5 and `1.000` MRR@5 on the 20-query benchmark across 1,844 cards (exceeding the `>= 0.85` gate) while keeping latency ~50 ms in-memory without an external vector DB cold start.
- **Cost:** Slightly more indexing state per chunk (token counter + 384-d hashed TF vector).
- **AI use:** Drafted by AI; retrieval queries and 3-way benchmark (`eval/retrieval/benchmark_retrieval.py`) verified by both team members.
