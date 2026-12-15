# Wayfarer Atlas — Global Travel & Transit Planner

A full-stack travel planning application supporting 1-day local picnics, state/region explorers, and multi-city 15–20 day country tours—backed by Node 22 SQLite (WAL mode), interactive Leaflet maps, structured-JSON LLM intent extraction, OSRM/Overpass discovery proxies, and shareable trip voting.

## Key Capabilities

- **Structured LLM Trip Concierge (`POST /api/ai/plan`):** Extracts country, duration, budget, currency, interests, route mode, and visitor type as strict JSON using **Google Gemini** (`gemini-2.0-flash`, `responseMimeType: 'application/json'`) or **Groq** (`llama-3.3-70b-versatile`, `response_format: { type: 'json_object' }`), with optional local Ollama support and deterministic client-side fallback.
- **Interactive Maps & Routing:** Leaflet maps with light/dark tiles, Street View modal, OSRM routing proxy, OpenStreetMap/Overpass discovery, Wikipedia photo proxy, live FX rates, and optional Amadeus / OpenTripPlanner / Transitland connectors.
- **Auth, Persistence & Collaboration:** `scrypt` password hashing, HMAC-SHA256 `HttpOnly` session cookies, invite-only `BETA_ACCESS_CODE` gate, SQLite WAL storage (`users`, `saved_trips`, `trip_votes`, `trip_voter_log`, `poi_cache` with per-entry TTL), CSV export with formula-injection protection, and shareable trip URLs with duplicate-guarded stop voting.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Leaflet, Lucide Icons
- **Backend:** Node 22 (`node:sqlite`, `node:crypto`), Express 5
- **Quality & Deployment:** `oxlint`, `node --test`, GitHub Actions CI, Docker, Render (`render.yaml`)

## Local Development & Verification

```bash
cp .env.example .env
npm install
npm run dev       # Express API (:4000) + Vite client (:5173)
```

Run checks:

```bash
npm run lint
npm test
npm run build
```

## Deployment Notes

Configured for Render via `render.yaml` (`npm install --include=dev && npm run build`, `node server/index.mjs`, health check `/api/health`) and Docker via `Dockerfile`.

> **Persistence caveat:** On Render’s free plan (`plan: free` without a mounted disk), local SQLite (`data/wayfarer.db`) is ephemeral across container restarts or redeploys, reverting to the seeded demo account (`demo@gmail.com`). Mount a persistent disk or external database for durable production storage.
