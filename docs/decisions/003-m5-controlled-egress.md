# DDR-003: Single Controlled Internet Exit via M5 Tool Layer

- **Title:** Route all external HTTP requests exclusively through M5 Tool Layer
- **Status:** Accepted
- **Context:** Scouts fetch untrusted public text that can contain prompt injections, and unrestricted pod egress risks SSRF, rate-limit bans, and `robots.txt` violations.
- **Options:** (1) Scouts fetch directly, (2) Shared library only, (3) Dedicated M5 service enforced by Kubernetes NetworkPolicy
- **Decision:** Option 3 — Dedicated M5 service + NetworkPolicy default-deny egress.
- **Why:** Enforces domain allow-listing, per-domain rate limits, `robots.txt`, caching, and prompt-injection sanitization at one auditable choke point.
- **Cost:** One extra network hop between M4 and M5.
- **AI use:** Drafted by AI; NetworkPolicy CIDR rules verified by us.
