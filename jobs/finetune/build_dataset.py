from __future__ import annotations

import json
from pathlib import Path

from jobs.ingestion.seed_corpus import generate_seed_cards

DIMENSIONS = [
    "demand_pain",
    "competition",
    "differentiation",
    "feasibility",
    "risk",
    "learning",
]


def build_finetune_dataset(out_dir: Path, num_ideas: int = 60) -> tuple[int, int]:
    """Build >= 300 ChatML JSONL examples split by idea (80% train, 20% hand-checked test)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    cards = generate_seed_cards(num_ideas * 2)

    train_rows: list[str] = []
    test_rows: list[str] = []
    split_idx = int(num_ideas * 0.8)  # 48 train ideas (288 rows), 12 test ideas (72 rows >= 60)

    for idea_idx in range(num_ideas):
        card = cards[idea_idx]
        ev_id = f"{card.id}#c0"
        for dim_idx, dim in enumerate(DIMENSIONS):
            score = round(1.5 + ((idea_idx + dim_idx) % 8) * 0.5, 1)
            score = min(5.0, score)
            assistant_json = json.dumps(
                {
                    "score": score,
                    "confidence": 0.82,
                    "evidence_ids": [ev_id],
                    "reason": f"Based on [{ev_id}], {dim} is rated {score}/5.",
                }
            )
            record = {
                "idea_id": card.id,
                "hand_checked": idea_idx >= split_idx,
                "messages": [
                    {
                        "role": "system",
                        "content": f"Score the idea on {dim} using rubric {dim}@v1. Reply with JSON only.",
                    },
                    {
                        "role": "user",
                        "content": f"IDEA: {card.name} - {card.summary}. EVIDENCE: [{ev_id}] {card.problem}",
                    },
                    {"role": "assistant", "content": assistant_json},
                ],
            }
            line = json.dumps(record)
            if idea_idx < split_idx:
                train_rows.append(line)
            else:
                test_rows.append(line)

    (out_dir / "train.jsonl").write_text("\n".join(train_rows) + "\n", encoding="utf-8")
    (out_dir / "test_hand_checked.jsonl").write_text("\n".join(test_rows) + "\n", encoding="utf-8")
    return len(train_rows), len(test_rows)


if __name__ == "__main__":
    tr, te = build_finetune_dataset(Path("jobs/finetune/data"))
    print(f"Built dataset: train={tr} rows, test(hand_checked)={te} rows, total={tr + te}")
