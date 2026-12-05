from __future__ import annotations

from pathlib import Path

from config.schemas import IdeaCard

SNAPSHOT_PATH = Path(__file__).resolve().parents[2] / "data" / "cards_snapshot.jsonl"


def load_snapshot_cards(path: Path | None = None, limit: int | None = None) -> list[IdeaCard]:
    """Load real fetched public startup/product cards from data/cards_snapshot.jsonl."""
    p = path or SNAPSHOT_PATH
    if not p.exists():
        raise FileNotFoundError(f"Real card snapshot missing at {p}; run fetch_real_corpus.py")
    cards: list[IdeaCard] = []
    with p.open("r", encoding="utf-8") as f:
        for line in f:
            raw = line.strip()
            if not raw:
                continue
            cards.append(IdeaCard.model_validate_json(raw))
            if limit is not None and len(cards) >= limit:
                break
    return cards


def generate_seed_cards(count: int = 1844) -> list[IdeaCard]:
    """Return real fetched cards from the committed snapshot (up to `count`)."""
    cards = load_snapshot_cards()
    return cards[:count] if count < len(cards) else cards
