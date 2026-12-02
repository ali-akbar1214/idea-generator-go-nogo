# DDR-002: Hybrid Search (Keyword + Vector) for M6 Knowledge Base

- **Title:** Use hybrid search with exact-name boost for the knowledge base
- **Status:** Accepted
- **Context:** Vector search alone missed exact product/tool names in test queries, while pure keyword search missed semantic paraphrases.
- **Options:** (1) vector only, (2) keyword only, (3) hybrid (keyword + vector + exact-name boost)
- **Decision:** Option 3 — Hybrid search.
- **Why:** Achieves >= 85% Recall@5 on the 20-query retrieval benchmark while keeping latency under 50 ms in-memory.
- **Cost:** Slightly more indexing state per chunk (token counter + vector).
- **AI use:** Drafted by AI; retrieval queries and Recall@5 threshold verified by us.
