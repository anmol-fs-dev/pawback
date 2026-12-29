# Pawback — Developer Setup & Deployment Guide

This guide covers everything a new developer needs to run **Pawback** locally, run the test suite, configure external services (Supabase PostgreSQL, Supabase Storage, Razorpay, SMTP), and deploy to staging or production.

> **Never commit `.env` files or real credentials.** Always copy from `.env.example` and keep secrets in your local environment or your host's secret manager.

---

## 1. Architecture Overview

| Layer | Technology | Default Local URL |
|---|---|---|
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, TanStack Query, React Router, Zod | `http://localhost:5173` |
| **Backend API** | Python 3.12+, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, Argon2id | `http://127.0.0.1:8000` |
| **API Docs (non-prod)** | OpenAPI / Swagger UI | `http://127.0.0.1:8000/api/v1/docs` |
| **Health Check** | FastAPI health endpoint | `http://127.0.0.1:8000/api/v1/health` |
| **Database** | PostgreSQL 16 (Supabase Session Pooler recommended, or local Docker) | Port `5432` |
| **Object Storage** | Supabase Storage (`pet-photos` public + `medical-documents` **private**) or local disk | — |
| **Payments** | Razorpay Standard Checkout (**Test Mode enforced in code**) | — |

In development, Vite proxies `/api/*` requests from `http://localhost:5173` to `http://localhost:8000` (see `frontend/vite.config.ts`).

### Key Repository Layout

```text
Pawback/
├── backend/
│   ├── alembic/versions/      # Database migrations (0001 → 0012_pet_profile_fields)
│   ├── app/
│   │   ├── api/v1/            # FastAPI route modules
│   │   ├── core/              # Config, security, rate limiting, deps, exceptions
│   │   ├── db/                # Session, Base, init_db.py admin seeder
│   │   ├── models/            # SQLAlchemy 2.0 models
│   │   ├── repositories/      # Data access helpers
│   │   ├── schemas/           # Pydantic v2 schemas
│   │   └── services/          # Business logic, storage, payments, emails, QR
│   ├── tests/                 # pytest test suite
│   ├── Dockerfile             # Production backend container
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/        # Shared UI & editorial components
│   │   ├── features/          # Domain API clients & feature components
│   │   ├── lib/               # axios apiClient, validation schemas, utils
│   │   ├── pages/             # Public, auth, dashboard & admin pages
│   │   ├── test/              # Vitest test suite
│   │   └── types/             # TypeScript API types
│   ├── package.json
│   └── .env.example
├── docs/                      # Architecture, roadmap & audit docs
└── docker-compose.yml         # Local PostgreSQL 16 container (optional)
```

---

## 2. Prerequisites

Install these before starting:

- **Git**
- **Python 3.12+** (`python --version`)
- **Node.js 20 LTS+** and **npm 10+** (`node -v`, `npm -v`)
- **Database** (choose one):
  - Shared/personal **Supabase** project (PostgreSQL + Storage) — *recommended if you want parity with staging/prod*, **or**
  - **Docker Desktop** (for local PostgreSQL via `docker-compose.yml`)

---

## 3. Quick Start (Local Development)

### Step 1 — Clone the repository

```bash
git clone https://github.com/anmol-fs-dev/pawback.git
cd pawback
```

### Step 2 — Choose your Database

#### Option A: Supabase PostgreSQL (Recommended)
1. In the Supabase Dashboard, go to **Connect → Connection String → Session pooler** (port `5432`, IPv4 compatible — avoid the IPv6-only Direct Connection URL on standard home networks).
2. **Important:** If your database password contains special characters (`@`, `:`, `/`, `#`, `%`, `?`, `[`, `]`, `!`, etc.), **URL-encode the password** and remove the literal `[` `]` brackets around the placeholder.
   - Example with Python:
     ```bash
     python -c "from urllib.parse import quote; print(quote('your-raw-password', safe=''))"
     ```
3. Append `?sslmode=require` to the connection string. Standard `postgresql://` or `postgres://` URLs are automatically normalized to `postgresql+psycopg://` by `backend/app/core/config.py`.

#### Option B: Local PostgreSQL via Docker
```bash
docker compose up -d postgres
```
Default local connection URL:
```env
DATABASE_URL=postgresql+psycopg://pawback:pawback_dev_password@localhost:5432/pawback
TEST_DATABASE_URL=postgresql+psycopg://pawback:pawback_dev_password@localhost:5432/pawback
```

---

### Step 3 — Configure & Run the Backend

#### macOS / Linux (bash/zsh)
```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env
# Edit backend/.env with your DB URL, SECRET_KEY, and storage settings
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

#### Windows (PowerShell 5.1)
```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend\.env with your DB URL, SECRET_KEY, and storage settings
alembic upgrade head
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

> **Windows tip:** PowerShell 5.1 does not support `&&` / `||` chaining — use `;` between commands.

Generate a strong `SECRET_KEY` (32+ bytes):
```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Verify the backend is running:
- Health: `http://127.0.0.1:8000/api/v1/health` → `200 OK`
- Swagger docs: `http://127.0.0.1:8000/api/v1/docs`

---

### Step 4 — Configure & Run the Frontend

Open a second terminal:

```bash
cd frontend
npm install
cp .env.example .env          # On Windows PowerShell: Copy-Item .env.example .env
npm run dev -- --port 5173
```

Open `http://localhost:5173` in your browser.

---

## 4. Environment Variables Reference

### Backend (`backend/.env`)

| Variable | Required | Default / Example | Notes |
|---|---|---|---|
| `APP_NAME` | No | `Pawback API` | Shown in OpenAPI docs |
| `ENVIRONMENT` | Yes | `development` | `development` \| `staging` \| `production` \| `test` |
| `DEBUG` | No | `false` (`true` in dev) | Enables debug logging |
| `API_V1_PREFIX` | No | `/api/v1` | Base prefix for all API routes |
| `FRONTEND_URL` | Yes | `http://localhost:5173` | Used in QR URLs, email links & activation links |
| `ALLOWED_ORIGINS` | Yes | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated exact CORS origins (no wildcards with cookies) |
| `DATABASE_URL` | Yes | `postgresql+psycopg://...` | Session pooler URL with `?sslmode=require` on Supabase |
| `TEST_DATABASE_URL` | For tests | Same as `DATABASE_URL` or dedicated test DB | `pytest` isolates inside `TEST_DB_SCHEMA` and drops it cleanly |
| `TEST_DB_SCHEMA` | No | `pawback_test` | Isolated schema used by automated tests |
| `STORAGE_PROVIDER` | Yes | `local` (or `supabase`) | Use `supabase` in staging/prod; `local` works offline in dev |
| `SUPABASE_URL` | If `supabase` | `https://<project-ref>.supabase.co` | Project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Optional | `sb_publishable_...` | Public key (unused by server-only flows) |
| `SUPABASE_SECRET_KEY` | If `supabase` | `sb_secret_...` | **Server-side only.** Never expose to frontend or git |
| `SUPABASE_STORAGE_BUCKET` | No | `pet-photos` | Public bucket for pet photographs |
| `LOCAL_STORAGE_DIR` | No | `storage` | Local directory when `STORAGE_PROVIDER=local` |
| `MAX_PHOTO_SIZE_MB` | No | `5` | Max uploaded pet photo size |
| `SECRET_KEY` | Yes | 32+ char random string | App **refuses to start** in `production` with dev/short values |
| `JWT_ALGORITHM` | No | `HS256` | JWT signing algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `15` | Short-lived in-memory access token |
| `REFRESH_TOKEN_EXPIRE_DAYS` | No | `7` | Rotating HttpOnly refresh cookie |
| `COOKIE_SECURE` | Prod: `true` | `false` (dev) | Must be `true` on HTTPS in staging/production |
| `COOKIE_SAMESITE` | No | `lax` | Use `none` (+ `COOKIE_SECURE=true`) only if API & SPA are cross-site |
| `COOKIE_DOMAIN` | Optional | empty | Set only when sharing cookies across subdomains |
| `EMAIL_PROVIDER` | Yes | `console` \| `smtp` | `console` prints verification/reset/alert links to logs |
| `EMAIL_FROM` | No | `noreply@pawback.in` | Sender email |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_USE_TLS` | If `smtp` | Port `587`, TLS `true` | Production transactional email |
| `RAZORPAY_KEY_ID` | For payments | `rzp_test_...` | **Test Mode only** — `rzp_live_` keys raise a `ValueError` |
| `RAZORPAY_KEY_SECRET` | For payments | — | **Server-side only.** Never put in frontend |
| `RAZORPAY_WEBHOOK_SECRET` | For webhooks | — | Used for HMAC-SHA256 webhook signature verification |
| `RAZORPAY_MODE` | No | `test` | Locked to `"test"` in `config.py` |
| `SEED_ADMIN_EMAIL` | Optional | empty | Used by `python -m app.db.init_db` |
| `SEED_ADMIN_PASSWORD` | Optional | empty | Use a strong unique password; rotate before prod |
| `SEED_ADMIN_NAME` | No | `Platform Admin` | Default admin display name |
| `SEED_ADMIN_PHONE` | No | `+919876543210` | E.164 format |

### Frontend (`frontend/.env`)

| Variable | Required | Default | Notes |
|---|---|---|---|
| `VITE_API_BASE_URL` | Yes | `/api/v1` | Use full URL (e.g. `https://api.yourdomain.com/api/v1`) in production builds if not proxied |
| `VITE_RAZORPAY_KEY_ID` | For payments | empty | Public `rzp_test_...` Key ID **only**. Never put `KEY_SECRET` in `VITE_*` |

---

## 5. Supabase Storage Setup (Public vs Private Buckets)

When `STORAGE_PROVIDER=supabase`, Pawback uses **two separate buckets**:

1. **`pet-photos` (Public bucket)**
   - Stores resized, EXIF-stripped WebP pet photographs (max 5 MB).
   - Configured via `SUPABASE_STORAGE_BUCKET`.
2. **`medical-documents` (Private bucket — `public=false`)**
   - Stores private medical PDF, JPG, and PNG files (max 10 MB, verified by magic bytes + SHA-256 checksum).
   - **Must stay private (`public=false`).** `SupabasePrivateDocumentStorage` explicitly refuses uploads if the bucket is marked public (`STORAGE_BUCKET_NOT_PRIVATE`).
   - Files are served only via short-lived 5-minute signed URLs or the authenticated proxy endpoint (`/api/v1/pets/{pet_id}/medical-documents/{doc_id}/download`).
   - Auto-created as private on first upload if missing, provided `SUPABASE_SECRET_KEY` has storage permissions; verify in the Supabase Dashboard before launch.

### Row Level Security (RLS)
Every migration enables PostgreSQL RLS on all domain tables (currently **31/31** public domain tables protected; only `alembic_version` is excluded). Because the backend connects using the privileged DB role, FastAPI enforces ownership, RBAC, and caregiver permissions directly.

---

## 6. Database Migrations & Admin Seeding

### Run migrations
```bash
cd backend
alembic current         # Check current revision (expected head: 0012_pet_profile_fields)
alembic upgrade head    # Apply all pending migrations
alembic history         # View migration chain
```

### Creating a new migration
- **Revision ID limit:** PostgreSQL `alembic_version.version_num` is **`varchar(32)`**. Always keep revision IDs **≤ 32 characters**!
- Always enable RLS on any newly created public table:
  ```python
  op.execute("ALTER TABLE your_table ENABLE ROW LEVEL SECURITY")
  ```
- Make migrations additive and reversible where possible. Never drop existing customer/pet data.

### Seed the initial Admin account
Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME`, and `SEED_ADMIN_PHONE` in `backend/.env`, then run:

```bash
cd backend
python -m app.db.init_db
```
This script is idempotent — it skips creating the user if the email already exists. Remove or rotate temporary credentials after bootstrapping staging/production.

---

## 7. Razorpay Test Mode & Webhooks

- `backend/app/core/config.py` intentionally rejects live keys (`rzp_live_...`) and restricts `RAZORPAY_MODE=test`.
- Add your **Test Mode** `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` to `backend/.env`, and only the public `VITE_RAZORPAY_KEY_ID` to `frontend/.env`.
- **Webhooks in local dev:** Webhooks cannot reach `localhost` directly. Use a tunnel (e.g., `ngrok http 8000`) and point Razorpay Test Mode webhooks to:
  `https://<your-tunnel-url>/api/v1/payments/webhook`
  and set `RAZORPAY_WEBHOOK_SECRET` to match. Note that standard Checkout verification (`POST /api/v1/payments/verify`) works locally even without webhooks.

---

## 8. Running Tests & Code Quality Checks

### Backend
```bash
cd backend
ruff check app tests
ruff format --check app tests
pytest -v
```
To run targeted suites faster (especially against remote Supabase):
```bash
pytest tests/test_pet_profile_fields.py tests/test_pets.py tests/test_qr.py tests/test_pet_identity.py -v
pytest tests/test_medical.py tests/test_health.py -v
pytest tests/test_activation.py tests/test_payments.py -v
```

> **Test isolation:** `pytest` creates and drops the schema named in `TEST_DB_SCHEMA` (`pawback_test`) so it does not pollute `public`.

### Frontend
```bash
cd frontend
npm run typecheck
npm run test
npm run build
```

All checks should pass before opening a pull request or deploying.

---

## 9. Deployment Guide

### A. Backend Deployment (Docker — Render / Railway / Fly.io / Cloud Run)

A production-ready container already exists at `backend/Dockerfile`:
- Uses `python:3.12-slim` with a non-root `app` user.
- Exposes port `8000` (honors `$PORT`).
- Built-in `HEALTHCHECK` against `/api/v1/health`.
- On startup, automatically runs:
  ```sh
  alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
  ```

Build & run locally to verify the container:
```bash
docker build -t pawback-api ./backend
docker run --rm -p 8000:8000 --env-file ./backend/.env pawback-api
```

**Required Production Backend Settings:**
- `ENVIRONMENT=production` (disables `/docs`, `/redoc`, `/openapi.json`, and enforces strong `SECRET_KEY`)
- `DEBUG=false`
- `SECRET_KEY=<64+ char random value>`
- `FRONTEND_URL=https://app.yourdomain.com`
- `ALLOWED_ORIGINS=https://app.yourdomain.com,https://yourdomain.com`
- `COOKIE_SECURE=true`
- `COOKIE_SAMESITE=lax` (or `none` if frontend & backend are on different root domains)
- `STORAGE_PROVIDER=supabase` with valid `SUPABASE_URL` & `SUPABASE_SECRET_KEY`
- `EMAIL_PROVIDER=smtp` with real SMTP credentials
- Confirm the Supabase `medical-documents` bucket is **`public=false`**
- Confirm RLS is enabled on all public domain tables (`31/32` excluding `alembic_version`)

> **Before going live with real payments:** Switching Razorpay from Test Mode to Live Mode requires an explicit founder/security review and intentional removal of the `rzp_live_` safeguard in `backend/app/core/config.py`.

### B. Frontend Deployment (Vercel / Netlify / Cloudflare Pages)

- **Root directory:** `frontend`
- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Environment variables:**
  - `VITE_API_BASE_URL=https://api.yourdomain.com/api/v1` (or proxy `/api/*` to your backend origin on the same domain so cookies stay first-party `SameSite=Lax`!)
  - `VITE_RAZORPAY_KEY_ID=rzp_test_...` (public Key ID only)
- **SPA Routing:** Configure a rewrite rule so all non-file routes (`/p/:token`, `/activate`, `/dashboard/*`, `/admin/*`) serve `index.html` with HTTP `200`.
  - Example for Vercel (`frontend/vercel.json`):
    ```json
    {
      "rewrites": [{ "source": "/((?!api/).*)", "destination": "/index.html" }]
    }
    ```
  - Example for Netlify (`frontend/public/_redirects`):
    ```text
    /* /index.html 200
    ```

### C. Post-Deployment Smoke Checklist

1. `GET https://<api>/api/v1/health` returns `200`.
2. Landing page (`/`), `/how-it-works`, `/products`, and `/activate` load cleanly with SPA refresh working.
3. Register / sign in works, cookies are set with `HttpOnly; Secure`, and `/dashboard` persists across page reload.
4. Create a pet with only **name + pet type** (no photo required), then edit recommended fields and upload a photo.
5. Open **Pawback Health** (`/dashboard/health`), add a vaccination & upload a private medical document, and confirm download works and the document is NOT accessible without auth.
6. Generate a QR tag, open `/p/<token>` in an incognito window, and confirm private health/parent fields are hidden.
7. Run a Razorpay Test Mode checkout flow end-to-end and verify order appears in `/admin/orders`.
8. Check backend logs for unexpected `4xx`/`5xx` responses or CORS errors.

---

## 10. Troubleshooting

| Issue | Likely Cause & Fix |
|---|---|
| `Connection refused` or IPv6 error connecting to Supabase | Switch from Direct Connection URL to **Session Pooler** URL (port `5432`, IPv4) and include `?sslmode=require`. |
| DB auth fails or URL parsing crashes | Password contains special characters (`@`, `#`, `[`, `]`, `%`, etc.). URL-encode it with `urllib.parse.quote(pw, safe='')` and remove literal brackets. |
| `StringDataRightTruncation` on Alembic migration | Revision ID exceeds 32 chars (`alembic_version.version_num` is `varchar(32)`). Shorten the revision ID. |
| `STORAGE_BUCKET_NOT_PRIVATE` on medical doc upload | The `medical-documents` bucket in Supabase was set to public. Set `public = false` in Supabase Storage settings. |
| `Live Razorpay keys are forbidden` | `RAZORPAY_KEY_ID` starts with `rzp_live_`. Use `rzp_test_...` keys in dev/staging. |
| `401` on refresh or missing session in browser | Check `ALLOWED_ORIGINS` matches the exact frontend origin (including scheme/port) and `COOKIE_SECURE` matches `http` (`false`) vs `https` (`true`). |
| `SECRET_KEY must be set...` on startup | In `ENVIRONMENT=production`, replace the placeholder `SECRET_KEY` with a random 32+ char string. |
| `404` on `/openapi.json` or `/docs` | Docs live under `/api/v1/docs` and `/api/v1/openapi.json` and are intentionally disabled when `ENVIRONMENT=production`. |
| `npm run test` shows jsdom `AggregateError` in `auth.test.tsx` | Known harmless warning from unmocked background auth check in jsdom; all assertions pass. |
| Slow `pytest` runs | Tests use the remote EU-west-1 Supabase DB when `TEST_DATABASE_URL` points there (~20–40s per test). Run targeted test files during development or point `TEST_DATABASE_URL` to local Docker Postgres for fast feedback. |

---

## 11. Further Documentation

- [DEVELOPMENT_STATUS.md](./DEVELOPMENT_STATUS.md) — Phase-by-phase build log
- [docs/PAWBACK_HEALTH_ROADMAP.md](./docs/PAWBACK_HEALTH_ROADMAP.md) — Pawback Health milestones (M0–M7)
- [docs/PAWBACK_PET_PROFILE_FIELD_AUDIT.md](./docs/PAWBACK_PET_PROFILE_FIELD_AUDIT.md) — Pet & parent profile audit report
