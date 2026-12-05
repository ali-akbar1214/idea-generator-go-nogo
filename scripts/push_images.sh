#!/usr/bin/env bash
set -euo pipefail

TAG="${1:-$(git rev-parse --short HEAD)}"
REGISTRY="${REGISTRY:-registry}"

SERVICES=(gateway ui verdict tools scouts kb analyst ideation validators scorer critic agentops orchestrator storage)

for svc in "${SERVICES[@]}"; do
  echo "[push_images] Building and tagging ${REGISTRY}/${svc}:${TAG}"
  docker build -f "services/${svc}/Dockerfile" -t "${REGISTRY}/${svc}:${TAG}" .
  if [[ -n "${PUSH_TO_REMOTE:-}" ]]; then
    docker push "${REGISTRY}/${svc}:${TAG}"
  elif command -v minikube >/dev/null 2>&1; then
    minikube image load "${REGISTRY}/${svc}:${TAG}"
  elif docker ps --format '{{.Names}}' | grep -qx minikube; then
    docker save "${REGISTRY}/${svc}:${TAG}" | docker exec -i minikube ctr -n k8s.io images import - >/dev/null
  fi
done
echo "[push_images] Completed all ${#SERVICES[@]} images for tag ${TAG}."
