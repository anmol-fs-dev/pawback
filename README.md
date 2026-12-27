# Pawback — Pet QR Recovery Platform

A digital pet identification and recovery platform built for India: **Scan → Identify → Contact → Reunite**.

> Pawback is a digital identification and recovery platform — **not** a GPS tracking device or service.

- **Architecture & Full Plan:** [docs/ARCHITECTURE_AND_PLAN.md](docs/ARCHITECTURE_AND_PLAN.md)
- **Live Progress Tracker:** [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md)
- **Deployment Guide:** [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- **MVP Acceptance & Security Audit:** [docs/MVP_ACCEPTANCE_AND_SECURITY.md](docs/MVP_ACCEPTANCE_AND_SECURITY.md)

## Implemented Phases (1–6)

| Phase | Scope | Status |
|---|---|---|
| **1 — Foundation** | FastAPI modular monolith, React 19 + TS + Vite, Supabase PostgreSQL + Alembic + RLS, Argon2id/JWT/rotating refresh cookie + CSRF auth, RBAC | **Complete & Verified** |
| **2 — Pet Management** | Pet CRUD, soft-archive, Pillow EXIF-stripped WebP pipeline → **Supabase Storage** (`pet-photos`), emergency contacts, live owner dashboard | **Complete & Verified** |
| **3 — QR Management** | 128-bit CSPRNG tokens, Level-H PNG/SVG/print-ready artwork, revocation, transaction-safe replacement, sanitized `/p/:token` lookup | **Complete & Verified** |
| **4 — Recovery** | Mobile-first `/p/:token` & `/p/:token/found`, opt-in Call/WhatsApp & one-time GPS consent, Lost Mode / Mark Recovered history, deduplicated scans, idempotent email notifications | **Complete & Verified** |
| **5 — Admin & Catalogue** | Public `/products` (seeded ₹99–₹399 in paise), full Admin/Support console (Overview, Users, Pets, QR Tags w/ masked tokens, Reports moderation, Products CRUD, Analytics, Audit Logs). *Orders/Razorpay deferred.* | **Complete & Verified** |
| **6 — Polish & Deploy** | `React.lazy` route splitting, `vercel.json`, `backend/Dockerfile`, Playwright E2E spec, deployment guide & 24-item MVP acceptance audit | **Complete & Verified** |

---

## Local Quick Start

### 1. Backend
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
# Configure backend/.env (see backend/.env.example)
alembic upgrade head
python -m app.db.init_db   # optional: seeds ADMIN if SEED_ADMIN_* set
uvicorn app.main:app --reload --port 8000
```
- API Docs (non-production): `http://localhost:8000/api/v1/docs`
- Health Checks: `GET /api/v1/health` and `GET /api/v1/health/ready`

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev
```
- App runs at `http://localhost:5173` (proxies `/api/*` → `http://localhost:8000`).

---

## Running Verification Suites

### Backend
```powershell
cd backend
.\.venv\Scripts\ruff.exe check app tests
.\.venv\Scripts\pytest.exe    # Runs against isolated `pawback_test` schema
```

### Frontend
```powershell
cd frontend
npm run typecheck
npm run test
npm run build
```

### Playwright E2E (optional browser install)
```powershell
cd frontend
npm i -D @playwright/test && npx playwright install chromium
npx playwright test
```
