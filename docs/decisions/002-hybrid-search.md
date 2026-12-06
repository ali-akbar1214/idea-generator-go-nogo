# DDR-002: Hybrid Search (Keyword + Vector) for M6 Knowledge Base

- **Title:** Use hybrid search (BM25 + 512-d sublinear TF/char-3gram cosine + RRF + reranker) for the knowledge base
- **Status:** Accepted
- **Context:** Evaluated on **25 queries** across **1,844 real cards** (20 clean semantic/exact-product queries + 5 realistic typo queries such as `kubernets contaner netpol isolaton` and `flakky devloper debuggng`). Pure BM25 failed on all 5 typo queries (`Recall@5 = 0.800`, `MRR@5 = 0.780`), while 512-d TF + char-3gram cosine (deterministic bag-of-ngrams, *not* learned neural embeddings) hit `Recall@5 = 1.000` with lower top-rank precision (`MRR@5 = 0.769`).
- **Options:**
  1. Vector only (512-d TF + char-3gram cosine): `Recall@5 = 1.000` (`25/25`), `MRR@5 = 0.769`, `140.13 ms/query`
  2. Keyword only (Okapi BM25): `Recall@5 = 0.800` (`20/25`), `MRR@5 = 0.780`, `9.17 ms/query`
  3. Hybrid (BM25 + 512-d TF cosine + RRF + reranker + `>= 0.24` vector merge): `Recall@5 = 0.880` (`22/25`), `MRR@5 = 0.800` (highest MRR), `282.98 ms/query`
- **Decision:** Option 3 — Hybrid search (recall–precision trade-off).
- **Why:** Vector-only is *not* better overall because its `MRR@5` (`0.769`) is lowest due to char-3gram collisions pushing exact matches below rank 1. Hybrid achieves the **highest `MRR@5` (`0.800`)**, recovers typo queries where BM25 scores `0.0`, passes the `>= 0.85` Recall@5 gate (`0.880`), and keeps `0` false hits on ungrounded nonsense queries.
- **Cost:** Slightly more indexing state per chunk (token counter + 512-d vector) and ~2x latency vs vector-only (`283 ms` vs `140 ms`).
- **AI use:** Drafted by AI; retrieval queries and 3-way benchmark (`eval/retrieval/benchmark_retrieval.py`) verified by both team members.
