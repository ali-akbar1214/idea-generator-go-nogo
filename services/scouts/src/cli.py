from __future__ import annotations

import argparse
import json

from services.scouts.src.main import ScoutRequest, run_scout


def main() -> None:
    parser = argparse.ArgumentParser(description="M4 Scout CronJob CLI")
    parser.add_argument("--source", required=True, choices=["hn", "github", "reddit"])
    parser.add_argument("--query", default="developer tools")
    parser.add_argument("--limit", type=int, default=10)
    args = parser.parse_args()

    result = run_scout(ScoutRequest(source=args.source, query=args.query, limit=args.limit))
    print(json.dumps(result.model_dump(), indent=2))


if __name__ == "__main__":
    main()
