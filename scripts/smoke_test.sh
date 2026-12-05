#!/usr/bin/env bash
set -euo pipefail

GATEWAY_URL="${GATEWAY_URL:-http://localhost:8000}"

echo "[smoke_test] Checking ${GATEWAY_URL}/health and /ready..."
curl -fsS "${GATEWAY_URL}/health" | grep -q "alive"
curl -fsS "${GATEWAY_URL}/ready" | grep -q "ready"
curl -fsS "${GATEWAY_URL}/drift" | grep -q "total_cards"
echo "[smoke_test] Smoke test PASSED."
