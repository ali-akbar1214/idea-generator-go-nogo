from __future__ import annotations

from config.schemas import IdeaCard

NICHES: list[tuple[str, str, str]] = [
    ("devtools", "CI log triage and flaky test diagnostics", "software engineers"),
    ("edtech", "Interactive CS lab grading and personalized feedback", "university students"),
    ("fintech", "Freelance invoice reconciliation and tax categorization", "freelancers"),
    ("healthtech", "Medication adherence reminders and symptom tracking", "patients"),
    ("ai-ops", "LLM prompt regression testing and cost observability", "ML engineers"),
    ("security", "Kubernetes NetworkPolicy auditing and RBAC drift alerts", "DevOps teams"),
    ("productivity", "Meeting action-item extraction into issue trackers", "product teams"),
    ("ecommerce", "Automated return-reason clustering for Shopify stores", "D2C merchants"),
    ("climate", "Local solar ROI estimator and utility tariff analyzer", "homeowners"),
    ("legaltech", "SaaS terms-of-service diffing and privacy clause alerts", "small startups"),
]

SOURCES = ["hackernews", "github", "reddit", "producthunt"]
MONTHS = [
    "2026-01",
    "2026-02",
    "2026-03",
    "2026-04",
    "2026-05",
    "2026-06",
    "2026-07",
    "2026-08",
    "2026-09",
    "2026-10",
    "2026-11",
]


def generate_seed_cards(count: int = 1520) -> list[IdeaCard]:
    """Generate >= 1,500 deterministic, diverse IdeaCards across 4 sources and 10 niches."""
    cards: list[IdeaCard] = []
    for i in range(count):
        niche, problem_base, customer = NICHES[i % len(NICHES)]
        source = SOURCES[i % len(SOURCES)]
        month = MONTHS[(i // len(NICHES)) % len(MONTHS)]
        day = (i % 27) + 1
        pub_date = f"{month}-{day:02d}"
        card_id = f"card_{i:04d}"
        name = f"{niche.title()}Helper-{i:04d}"
        summary = f"{problem_base} for {customer} (variant {i % 17})"
        problem = (
            f"Users report recurring friction in {problem_base.lower()}, "
            f"citing slow manual workflows and missing integrations."
        )
        cards.append(
            IdeaCard(
                id=card_id,
                name=name,
                summary=summary,
                problem=problem,
                customer=customer,
                niche_tags=[niche, source],
                stage="launched" if i % 3 == 0 else "seed",
                funding_usd=float((i % 5) * 250000) if i % 4 == 0 else None,
                source=source,
                url=f"https://example.org/{source}/{card_id}",
                published_at=pub_date,
                fetched_at="2026-11-28",
                text=f"{name}. {summary}. {problem} Niche: {niche}. Customer: {customer}.",
            )
        )
    return cards
