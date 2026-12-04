import type { Evidence } from "../../api/types";

export const EVIDENCE_FIXTURES: Record<string, Evidence> = {
  ev_gh_01: {
    evidence_id: "ev_gh_01",
    card_id: "card_gh_412",
    quote:
      "Reviewers spend 20 minutes verifying test coverage and migration safety manually before reading logic on small pull requests.",
    source: "GitHub Discussions",
    url: "https://github.com/orgs/community/discussions/41200",
    retrieved_at: "2026-11-18T10:15:00Z",
  },
  ev_hn_02: {
    evidence_id: "ev_hn_02",
    card_id: "card_hn_881",
    quote:
      "At least 14 lightweight PR checklist and lint-comment tools launched on Show HN over the last 18 months with strong overlap.",
    source: "Hacker News",
    url: "https://news.ycombinator.com/item?id=41200881",
    retrieved_at: "2026-11-18T10:16:12Z",
  },
  ev_rd_03: {
    evidence_id: "ev_rd_03",
    card_id: "card_rd_204",
    quote:
      "University capstone teams report setup friction with enterprise CI suites when they only need deterministic PR rules.",
    source: "Reddit r/cscareerquestions",
    url: "https://www.reddit.com/r/cscareerquestions/comments/demo204/",
    retrieved_at: "2026-11-18T10:17:04Z",
  },
  ev_ph_04: {
    evidence_id: "ev_ph_04",
    card_id: "card_ph_519",
    quote:
      "Most open-source checklists stop at static regex checks and do not inspect schema migration diffs or local test timing.",
    source: "Product Hunt",
    url: "https://www.producthunt.com/posts/pr-checklist-demo",
    retrieved_at: "2026-11-18T10:18:30Z",
  },
  ev_gh_05: {
    evidence_id: "ev_gh_05",
    card_id: "card_gh_907",
    quote:
      "A two-student team shipped a GitHub Action + VS Code sidebar prototype in 75 hours using TypeScript and AST parsing.",
    source: "GitHub Repositories",
    url: "https://github.com/topics/pull-request-review",
    retrieved_at: "2026-11-18T10:19:15Z",
  },
  ev_rd_06: {
    evidence_id: "ev_rd_06",
    card_id: "card_rd_615",
    quote:
      "Read-only diff analysis avoids storing source repositories or customer secrets, keeping compliance surface minimal.",
    source: "Reddit r/devops",
    url: "https://www.reddit.com/r/devops/comments/demo615/",
    retrieved_at: "2026-11-18T10:20:00Z",
  },
  ev_untrusted_xss: {
    evidence_id: "ev_untrusted_xss",
    card_id: "card_xss_999",
    quote:
      'Untrusted payload <img src=x onerror=alert(1)><script>alert("xss")</script> must render strictly as plain text.',
    source: "Untrusted Web Snippet",
    url: "javascript:alert(1)",
    retrieved_at: "2026-11-19T08:00:00Z",
  },
  ev_thin_01: {
    evidence_id: "ev_thin_01",
    card_id: "card_thin_01",
    quote:
      "Single forum thread mentioning manual lab equipment booking spreadsheets in one department.",
    source: "Reddit r/labrats",
    url: "https://www.reddit.com/r/labrats/comments/demo001/",
    retrieved_at: "2026-11-20T12:00:00Z",
  },
  ev_thin_02: {
    evidence_id: "ev_thin_02",
    card_id: "card_thin_02",
    quote:
      "Follow-up comment in the same subreddit noting shared Google Sheets work for small labs.",
    source: "Reddit r/labrats",
    url: "https://www.reddit.com/r/labrats/comments/demo002/",
    retrieved_at: "2026-11-20T12:01:00Z",
  },
};
