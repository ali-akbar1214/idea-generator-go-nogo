#!/usr/bin/env bash
set -euo pipefail

GATEWAY_URL="${GATEWAY_URL:-http://localhost:8000}"
PF_PID=""

cleanup() {
  if [[ -n "${PF_PID}" ]]; then
    kill "${PF_PID}" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

if ! curl -fsS "${GATEWAY_URL}/health" >/dev/null 2>&1 && command -v kubectl >/dev/null 2>&1; then
  kubectl port-forward -n idea-validator svc/gateway 18000:8000 >/tmp/pf_gateway.log 2>&1 &
  PF_PID=$!
  GATEWAY_URL="http://127.0.0.1:18000"
  for _ in $(seq 1 15); do
    if curl -fsS "${GATEWAY_URL}/health" >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done
fi

echo "[smoke_test] Checking ${GATEWAY_URL}/health, /ready, and /drift..."
curl -fsS "${GATEWAY_URL}/health" | grep -q "alive"
curl -fsS "${GATEWAY_URL}/ready" | grep -q "ready"
curl -fsS "${GATEWAY_URL}/drift" | grep -q "total_cards"
echo "[smoke_test] Smoke test PASSED."
