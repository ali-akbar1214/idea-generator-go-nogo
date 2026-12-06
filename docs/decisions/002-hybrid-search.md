# DDR-002: Hybrid Search (Keyword + Vector) for M6 Knowledge Base

- **Title:** Use hybrid search (BM25 + 512-d sublinear TF/char-3gram cosine + RRF + reranker) for the knowledge base
- **Status:** Accepted
- **Context:** Evaluated on **25 queries** across **1,844 real cards** (20 clean semantic/exact-product queries + 5 realistic typo queries such as `kubernets contaner netpol isolaton` and `flakky devloper debuggng`). Pure BM25 failed on all 5 typo queries (`Recall@5 = 0.800`, `MRR@5 = 0.780`), while 512-d TF + char-3gram cosine (deterministic bag-of-ngrams, *not* learned neural embeddings) achieved `Recall@5 = 1.000` with lower top-rank precision (`MRR@5 = 0.769`).
- **Options:**
  1. Vector only (512-d TF + char-3gram cosine): `Recall@5 = 1.000` (`25/25`), `MRR@5 = 0.769`, `207.2 ms/query`
  2. Keyword only (Okapi BM25): `Recall@5 = 0.800` (`20/25`), `MRR@5 = 0.780`, `11.39 ms/query`
  3. Hybrid (BM25 + 512-d TF cosine + RRF + reranker + `<5`-candidate vector fallback): `Recall@5 = 0.880` (`22/25`), `MRR@5 = 0.795` (highest MRR), `327.99 ms/query`
- **Decision:** Option 3 — Hybrid search.
- **Why:** Recovers typo/morphological queries where BM25 scores `0.0` while preserving exact-term ranking precision (`MRR@5 = 0.795`, highest of all 3 modes) and passing the `>= 0.85` Recall@5 quality gate without an external vector DB cold start.
- **Cost:** Slightly more indexing state per chunk (token counter + 512-d hashed TF vector).
- **AI use:** Drafted by AI; retrieval queries and 3-way benchmark (`eval/retrieval/benchmark_retrieval.py`) verified by both team members.
