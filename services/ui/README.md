# Decision Dossier UI (`services/ui`)

Frontend application (Module M1) for **Idea Generator with Go / No-Go** (CS4032).

Core principle: language models produce evidence-backed scores; deterministic backend code decides the verdict. The UI never computes, adjusts, or guesses a verdict, score, gate, or threshold.

## Running locally with MSW mocks

Development mode enables Mock Service Worker (`src/mocks/`) automatically when `VITE_ENABLE_MOCKS` is not `"false"`. A `"Mock data"` badge appears in the navigation rail whenever MSW is active.

```sh
cd services/ui
npm install
npm run dev
```

Available mock fixtures include:

- **Worked example (v1 & v2):** `goal: portfolio`, weights `15 / 15 / 15 / 25 / 10 / 20`, score `70.5` (`GO`, `BORDERLINE`, flipped in 4 of 20 runs), what-if v2 (`73.5`, `GO`, `STABLE`).
- **Validate edge triggers:** Enter phrases such as `clarify`, `deep search`, `timeout`, `fallback`, `injection`, `thin evidence`, `low confidence`, `fpga`, `clinical`, `linear`, `bookmark`, `syllabus`, or `rate limit` in `/validate` to exercise each scenario.
- **Styleguide:** Visit `/styleguide` for typography, colour tokens, inline SVG verdict marks, the verdict ruler, and UI primitives.

## Running against a live gateway

Disable MSW and point `public/config.js` (or the container runtime environment) at the gateway origin:

```sh
VITE_ENABLE_MOCKS=false npm run dev
```

Update `public/config.js` for local non-container testing against a live gateway:

```js
window.__CONFIG__ = {
  API_BASE_URL: "http://127.0.0.1:8000",
};
```

## Scripts (CI / GitHub Actions)

All commands run from `services/ui/`:

| Command | Purpose |
|---|---|
| `npm run dev` | Start Vite dev server with MSW enabled by default |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint across `src/` |
| `npm run test` | Run Vitest unit, integration, SSE, and `vitest-axe` tests |
| `npm run build` | Typecheck and build production assets into `dist/` |

## Container build and runtime configuration

The multi-stage `Dockerfile` builds the static bundle with `VITE_ENABLE_MOCKS=false` (excluding MSW from production assets) and serves it via `nginxinc/nginx-unprivileged` as non-root UID `101` on port `8000`.

Build from the repository root (matching `.github/workflows/pr-checks.yml`):

```sh
docker build -f services/ui/Dockerfile -t ui:local .
```

Run with runtime API injection:

```sh
docker run --rm -p 8000:8000 -e API_BASE_URL=https://gateway.example.edu ui:local
```

### Environment variables

| Variable | Default | Description |
|---|---|---|
| `API_BASE_URL` | `""` (falls back to `API_URL`) | Gateway base URL written into `/tmp/config.js` at container startup and added to the `Content-Security-Policy` `connect-src` directive. |
| `API_URL` | `""` | Secondary fallback read if `API_BASE_URL` is unset (matches `k8s/10-configmap.yaml`). |
| `VITE_ENABLE_MOCKS` | `"true"` in dev | Set to `"false"` at dev or build time to disable MSW completely. |

### Container endpoints

- `GET /health` -> `200 {"status":"alive"}`
- `GET /ready` -> `200 {"status":"ready"}`
- `GET /config.js` -> `window.__CONFIG__ = { API_BASE_URL: "..." };` (`Cache-Control: no-store`)

## Assumed API contracts (`src/api/`)

All gateway assumptions are isolated in `services/ui/src/api/schemas.ts`, `src/api/contracts.ts`, `src/api/client.ts`, `src/api/sse.ts`, and `src/api/metricsAdapter.ts` for backend confirmation:

1. **Session authentication:** `POST /auth/login` and `POST /auth/register` set an `httpOnly`, `SameSite` session cookie; requests use `credentials: "include"`. No tokens are stored in `localStorage` or `sessionStorage`.
2. **Verdict evidence map:** Verdict responses include `evidence: Record<evidence_id, Evidence>` alongside `scores[].evidence_ids`.
3. **Abstention & failed-gate optional fields:** `INSUFFICIENT_EVIDENCE` or failed-gate responses may omit `score`, `scores`, `stability`, and `sensitivity` while providing `reasons[]` and `missing[]`.
4. **SSE run progress:** `GET /runs/{id}/events` emits `id`, `run_id`, `ts`, and `type` matching Section 4.2 (`agent_started`, `agent_finished`, `tool_call`, `spend`, `question`, `approval_required`, `retry`, `fallback`, `injection_blocked`, `completed`, `failed`), supporting `Last-Event-ID` resume and falling back to `GET /runs/{id}` polling.
5. **Metrics endpoint:** `GET /metrics` may return Prometheus exposition text or JSON; `metricsAdapter.ts` normalizes both.
6. **Run trace endpoint:** `GET /runs/{id}/trace` is exposed through the gateway returning `TraceStep[]` with `parent_step` references.
7. **Drift report:** Ops queries `GET /drift`; if the gateway returns `404`, Ops displays a clearly flagged mocked drift baseline.
