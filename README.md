# Wayfarer Atlas — Global Travel & Transit Planner

<p>
  <a href="https://wayfarer-atlas-97kc.onrender.com"><img src="https://img.shields.io/badge/Live%20Demo-Render-46E3B7?style=flat-square&logo=render&logoColor=black" alt="Live Demo" /></a>
  <a href="https://github.com/Nitin31804/wayfarer-atlas/actions/workflows/ci.yml"><img src="https://github.com/Nitin31804/wayfarer-atlas/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-7-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Express-5-000000?style=flat-square&logo=express&logoColor=white" alt="Express 5" />
  <img src="https://img.shields.io/badge/Node.js-22-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 22" />
  <img src="https://img.shields.io/badge/SQLite-WAL-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite WAL" />
  <img src="https://img.shields.io/badge/Docker-Multi--Stage-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-yellow?style=flat-square" alt="License: MIT" /></a>
</p>

> **Live Demo:** [wayfarer-atlas-97kc.onrender.com](https://wayfarer-atlas-97kc.onrender.com) *(hosted on Render free tier — first request may take a moment to wake up; open signup enabled, optional `BETA_ACCESS_CODE` enforces login invite gate)*

A full-stack travel planning PWA supporting 1-day local picnics, state/region explorers, and multi-city 15–20 day country tours—backed by Node 22 SQLite (WAL mode), interactive Leaflet maps, structured-JSON LLM intent extraction, OSRM/Overpass discovery proxies, and shareable trip voting.

## Key Capabilities

- **Structured LLM Trip Concierge (`POST /api/ai/plan`):** Extracts country, duration, budget, currency, interests, route mode, and visitor type as strict JSON using **Google Gemini** (`gemini-2.0-flash`, `responseMimeType: 'application/json'`) or **Groq** (`llama-3.3-70b-versatile`, `response_format: { type: 'json_object' }`), with optional local Ollama support and deterministic client-side fallback.
- **Interactive Maps & Routing:** Leaflet maps with light/dark tiles, Street View modal, OSRM routing proxy, OpenStreetMap/Overpass discovery, Wikipedia photo proxy, live FX rates, and optional Amadeus / OpenTripPlanner / Transitland connectors.
- **Auth, Persistence & Collaboration:** Async `scrypt` password hashing, HMAC-SHA256 `HttpOnly` session cookies, invite-only `BETA_ACCESS_CODE` gate, SQLite WAL storage (`users`, `saved_trips`, `trip_votes`, `trip_voter_log`, `poi_cache` with per-entry TTL), CSV export with formula-injection protection, CSP & per-bucket rate limiting, and shareable trip URLs with duplicate-guarded stop voting.

## Architecture

```mermaid
flowchart LR
  U["Browser / PWA (React 19 + Vite)"] -->|"Lazy-loaded Leaflet, StreetView, SharedTrip"| S["Express 5 API (server/app.mjs)"]
  S --> A["auth.mjs (async scrypt + HMAC cookies)"]
  S --> C["cache.mjs (memory + SQLite TTL + rate limits)"]
  S --> DB[("SQLite WAL (server/db.mjs)")]
  S --> P["routes/proxy.mjs (Overpass, OSRM, Photon, Wiki, FX)"]
  S --> AI["routes/ai.mjs (Gemini / Groq / Ollama)"]
  S --> L["routes/live.mjs (Amadeus, OTP, Transitland)"]
```

- **Frontend (`src/`):** React 19, TypeScript, Vite (lazy-loaded Leaflet map, Street View modal, and shared trip view), Lucide Icons
- **Backend (`server/`):** Express 5 + Node 22 (`node:sqlite`, `node:crypto`) split into focused modules:
  - `server/db.mjs` — SQLite WAL setup & transactional helper
  - `server/auth.mjs` — async `scrypt` auth, HMAC session/voter tokens, beta code gate
  - `server/cache.mjs` — bounded in-memory + SQLite TTL cache and per-bucket rate limiter
  - `server/routes/{auth,trips,proxy,ai,live}.mjs` — route handlers for auth, trips/voting/CSV, OSM/OSRM/Wikimedia proxies, LLM concierge, and Amadeus/GTFS connectors
  - `server/app.mjs` & `server/index.mjs` — Express middleware, CSP headers, static serving, and entrypoint
- **Quality & Deployment:** `oxlint`, `node --test`, GitHub Actions CI, non-root multi-stage `Dockerfile`, and Render (`render.yaml`)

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

Configured for Render via `render.yaml` (`npm install --include=dev && npm run build`, `node server/index.mjs`, health check `/api/health`) and Docker via a multi-stage, non-root `Dockerfile`.

- **Single-process runtime:** `npm start` runs `node server/index.mjs` directly so in-memory rate limits, SQLite WAL writes, and cache stay consistent.
- **Demo account safety:** In `NODE_ENV=production`, `demo@gmail.com` is only auto-seeded when `BETA_ACCESS_CODE` is set or `ALLOW_DEMO_USER=true`.
- **Persistence caveat:** On Render's free plan (`plan: free` without a mounted disk), local SQLite (`data/wayfarer.db`) is ephemeral and wiped on every restart/redeploy. Set `WAYFARER_DATA_DIR` to a mounted Render Disk (or migrate to Postgres/Turso) for durable production storage.

## License

MIT — see [LICENSE](LICENSE).
