#!/usr/bin/env bash
set -euo pipefail

NAMESPACE="${NAMESPACE:-idea-validator}"

echo "[check_eval] Waiting for Kubernetes Job eval-job in namespace ${NAMESPACE}..."
kubectl wait --for=condition=complete job/eval-job -n "${NAMESPACE}" --timeout=180s
kubectl logs job/eval-job -n "${NAMESPACE}"
echo "[check_eval] Nightly evaluation gate PASSED."
