# Pawback — Pet QR Recovery Platform
## Complete Architecture, Analysis & Implementation Plan

> **Source of Truth:** Pet QR Recovery Platform PRD v1.0 (December 2026)  
> **Target Market:** India  
> **Core Journey:** Scan → Identify → Contact → Reunite  
> **Note:** Identification & recovery platform only — no GPS tracking or native mobile apps in V1.

---

## 1. PRD Analysis: Missing Requirements, Contradictions & Technical Risks

### 1.1 Contradictions & Ambiguities Resolved

| # | Area | Issue in PRD | Resolution Adopted |
|---|---|---|---|
| C1 | User `email` nullability | §7.1/§7.2 mandate email for registration and login, while §8.1 marks `email` nullable. | Enforce `email NOT NULL UNIQUE` (stored lowercased) for all accounts in V1; normalize `phone` to E.164 (defaulting Indian 10-digit numbers to `+91`). |
| C2 | Privacy default vs. direct contact | §7.13/§7.14 provide direct `tel:` and `wa.me` actions; §7.15 mandates privacy-favouring defaults and opt-in direct contact. | Add explicit per-pet visibility flags (`public_show_phone`, `public_show_whatsapp`, `public_show_gender`, `public_show_breed`, `public_show_medical`) defaulting direct phone/WhatsApp to `false`. Privacy-preserving found report form is always available on active tags. |
| C3 | Hard vs. soft deletion of pets | §9.3 lists `DELETE /pets/{pet_id}`, while §7.5 forbids erasing scan/financial history when archiving. | `DELETE /pets/{pet_id}` performs a **soft archive** (`status = ARCHIVED`, `archived_at = now()`). |
| C4 | Admin QR token visibility | §7.35 warns against exposing full secret tokens in admin lists, while QR tokens appear in public URLs. | Mask tokens in admin list tables (e.g., `••••8f2a`), revealing full URL only on authorized detail views with audit logging. |
| C5 | Physical order QR association | §7.10 describes replacement creating a new token; §7.31 requires every manufactured tag to have a QR token. | Support ordering a tag linked either to an **existing** active `qr_tag_id` (same URL, metal upgrade/reprint) or auto-creating a new `INACTIVE` tag activated upon delivery/owner confirmation. |
| C6 | Access token delivery & CSRF | §7.2 asks for short-lived access credentials + rotating refresh tokens in HTTP-only cookies + CSRF protection. | Access JWT (`15 min`) returned in JSON and held **only in memory** (sent via `Authorization: Bearer`). Rotating opaque refresh token (SHA-256 hashed in DB) in `HttpOnly; SameSite=Lax` cookie (`Path=/api/v1/auth`). Cookie endpoints (`/refresh`, `/logout`) enforce double-submit CSRF cookie/header (`X-CSRF-Token`) + `Origin` validation in production. |

### 1.2 Missing Requirements Added to Design

- **User schema additions:** `profile_photo_url`, `preferred_contact_method`, `terms_accepted_at`, `privacy_accepted_at`, `failed_login_attempts`, `locked_until` (required by §7.1, §7.2, §7.3, §13.6).
- **Pet schema additions:** `allergies`, `medication`, `missing_pet_instructions`, and explicit public visibility booleans (referenced in §7.4, §7.12, §7.15).
- **Product schema additions:** `slug`, `dimensions`, `manufacturing_info`, `display_order` (§7.26).
- **Order schema additions:** `tracking_number`, `courier_name`, `shipped_at`, `delivered_at`, `cancelled_at` (§7.30, §7.36).
- **QR Tag FK:** Self-referencing FK on `qr_tags.replaced_by_id -> qr_tags.id`.
- **Scan Event separation:** Enum/check constraint for `event_type` (`SCAN`, `CALL_CLICK`, `WHATSAPP_CLICK`, `FOUND_FORM_OPEN`) per §7.22.
- **Notification reliability:** `idempotency_key` (unique), `retry_count`, `next_retry_at`, `metadata` JSONB (§7.25).
- **Explicit schemas for §8.12 tables:** `refresh_sessions` (with `family_id` for reuse detection), `password_reset_tokens`, `email_verification_tokens`, `order_status_history`, `lost_status_history`, `admin_audit_logs`, `webhook_events`.
- **Missing API endpoints:**
  - `GET /health`, `GET /health/ready`
  - `POST /auth/verify-email` (token confirmation) & `POST /auth/resend-verification`
  - `POST /users/me/photo`, `DELETE /users/me` (DPDP erasure/anonymization)
  - `GET /qr-tags/{tag_id}/artwork` (print-ready manufacturing artwork)
  - `POST /orders/{order_id}/cancel`, `POST /orders/{order_id}/refund`
  - `PATCH /admin/users/{user_id}/status`, `POST/PUT/DELETE /admin/products`, `POST /admin/qr-tags/{tag_id}/revoke`, `PATCH /admin/reports/{report_id}`
  - `GET /auth/csrf` (explicit CSRF token bootstrap if cookie absent)
- **India DPDP Act considerations:** Explicit consent timestamps, data minimization, privacy-first defaults, account deletion via PII anonymization while preserving financial/audit records.

### 1.3 Technical Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Refresh token theft / replay | Account takeover | SHA-256 hash stored in `refresh_sessions`, rotation on every refresh, `family_id` reuse detection revokes entire token family. |
| Scan endpoint write amplification / bots | DB saturation, skewed analytics | Separate read (`GET /public/pets/{token}`) from write (`POST /public/pets/{token}/scan`); IP+token rate limiting; short dedup window per anonymous session. |
| Multi-worker rate limiting | Bypassed limits under Gunicorn/Uvicorn workers | Abstract `RateLimiter` interface: sliding-window in-memory for dev/single-node, swappable to Redis in production. |
| File upload exploits | RCE / XSS / storage exhaustion | Validate MIME + magic bytes via Pillow, enforce max size (5 MB), strip EXIF/re-encode images, store behind abstracted `StorageProvider` (local dev → S3/Cloudinary prod). |
| Payment webhook races & spoofing | Unpaid tag fulfillment | Verify Razorpay HMAC signature against raw body, persist `webhook_events` with unique provider event ID for idempotency, wrap transitions in DB transactions. |
| Email outage blocking found reports | Lost recovery alerts | Persist found report & `notifications` row (`PENDING`) atomically first; dispatch email asynchronously outside the critical write path. |
| SQLite vs. PostgreSQL test drift | Broken prod migrations/queries | Use real PostgreSQL for Alembic migrations and integration tests (never silently swap to SQLite for JSONB/UUID/ENUM behavior). |
| Local DB configuration | Dev onboarding friction | Provide both local PostgreSQL `.env` config and optional `docker-compose.yml` for PostgreSQL 18. |

---

## 2. Frontend & Backend Architecture

### 2.1 System Architecture Diagram

```mermaid
flowchart LR
    subgraph Client["React + TypeScript (Vite)"]
        PUB["Public Site & /p/:token"]
        OWN["Owner Dashboard (/dashboard/*)"]
        ADM["Admin Console (/admin/*)"]
        AX["Central API Client (Axios + TanStack Query)"]
        PUB --> AX
        OWN --> AX
        ADM --> AX
    end

    subgraph API["Python 3.12 + FastAPI (/api/v1)"]
        MW["Middleware: CORS, Request ID, Security Headers, Rate Limit"]
        RTR["Routers (API Layer)"]
        SVC["Services (Business Logic)"]
        REPO["Repositories (SQLAlchemy 2.0)"]
        MW --> RTR --> SVC --> REPO
    end

    subgraph Infra["External & Storage"]
        PG[("PostgreSQL 18 (UUID PKs, Alembic)")]
        OBJ["Object Storage (Local Dev / S3 / Cloudinary)"]
        MAIL["Email Provider (Console Dev / SMTP)"]
        PAY["Razorpay (Orders + Webhooks)"]
    end

    AX -- "HTTPS JSON + Bearer JWT + HttpOnly Cookie" --> MW
    REPO --> PG
    SVC --> OBJ
    SVC --> MAIL
    SVC --> PAY
```

### 2.2 Backend Modular Monolith Structure (`backend/`)
- **`app/core/`**: `config.py` (Pydantic Settings), `security.py` (Argon2id, JWT, opaque tokens, CSRF), `exceptions.py` (standardized error envelope), `logging.py`, `rate_limit.py`, `deps.py` (DB session, `get_current_user`, `require_roles`).
- **`app/db/`**: `base.py` (DeclarativeBase, `UUIDPrimaryKeyMixin`, `TimestampMixin`), `session.py`.
- **`app/models/`**: SQLAlchemy 2.0 mapped classes split by domain (`user.py`, `audit.py`; later `pet.py`, `qr.py`, `recovery.py`, `commerce.py`, `notification.py`).
- **`app/schemas/`**: Strict Pydantic v2 request/response DTOs (prevents mass assignment).
- **`app/repositories/`**: Data-access layer with explicit queries and ownership filtering.
- **`app/services/`**: Business logic, transactions, email abstraction, storage abstraction.
- **`app/api/v1/`**: Thin FastAPI routers orchestrating dependencies and services.
- **`alembic/`**: Versioned database migrations.
- **`tests/`**: Pytest unit and integration tests using a dedicated PostgreSQL test database.

### 2.3 Frontend Architecture (`frontend/`)
- **Design System:** Tailwind CSS v4 with PRD semantic CSS tokens (`#174C3C` primary forest green, `#2F7D5B` secondary green, `#F7F9F6` soft canvas, `#DC4545` missing, `#27875A` recovered, `#D99A32` warning) and `Inter`/`Manrope` typography.
- **State Separation:**
  - Server state → TanStack Query (`staleTime`, cache invalidation, unified error states).
  - Auth state → `AuthContext` holding **only** in-memory access token + current user profile; bootstraps session via `/auth/refresh` HttpOnly cookie on reload.
  - Form state → React Hook Form + Zod resolvers.
- **API Client (`src/lib/api.ts`):** Axios instance attaching `Authorization: Bearer`, `X-CSRF-Token`, and single-flight refresh retry queue on `401 TOKEN_EXPIRED`.
- **Routing & Guards:** React Router v7 with `PublicLayout`, `DashboardLayout` (`ProtectedRoute`), and `AdminLayout` (`RoleRoute(['ADMIN', 'SUPPORT'])`).
- **Standardized Error Envelope:**
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Human-readable message",
      "details": [],
      "request_id": "uuid"
    }
  }
  ```

---

## 3. Database Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ REFRESH_SESSIONS : has
    USERS ||--o{ PASSWORD_RESET_TOKENS : has
    USERS ||--o{ EMAIL_VERIFICATION_TOKENS : has
    USERS ||--o{ PETS : owns
    USERS ||--o{ ORDERS : places
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ ADMIN_AUDIT_LOGS : performs

    PETS ||--o{ QR_TAGS : assigned
    PETS ||--o{ EMERGENCY_CONTACTS : has
    PETS ||--o{ SCAN_EVENTS : logs
    PETS ||--o{ FOUND_REPORTS : receives
    PETS ||--o{ LOST_STATUS_HISTORY : tracks
    PETS ||--o{ ORDER_ITEMS : referenced_by

    QR_TAGS ||--o| QR_TAGS : replaced_by
    QR_TAGS ||--o{ SCAN_EVENTS : generates
    QR_TAGS ||--o{ FOUND_REPORTS : linked_to
    QR_TAGS ||--o{ ORDER_ITEMS : printed_for

    ORDERS ||--o{ ORDER_ITEMS : contains
    ORDERS ||--o{ PAYMENTS : attempted_by
    ORDERS ||--o{ ORDER_STATUS_HISTORY : tracks
    PRODUCTS ||--o{ ORDER_ITEMS : sold_in

    USERS {
        uuid id PK
        string full_name
        string email UK
        string phone
        string password_hash
        enum role "OWNER|ADMIN|SUPPORT"
        boolean email_verified
        boolean phone_verified
        boolean is_active
        int failed_login_attempts
        timestamp locked_until
        string preferred_contact_method
        text profile_photo_url
        timestamp terms_accepted_at
        timestamp privacy_accepted_at
        timestamp deleted_at
    }

    REFRESH_SESSIONS {
        uuid id PK
        uuid user_id FK
        uuid family_id
        string token_hash UK
        string csrf_token_hash
        string user_agent
        string ip_address
        timestamp expires_at
        timestamp revoked_at
        uuid replaced_by_id FK
    }

    PETS {
        uuid id PK
        uuid owner_id FK
        string name
        enum species "DOG|CAT|OTHER"
        string breed
        string gender
        date date_of_birth
        string approximate_age
        string colour
        text identifying_marks
        text photo_url
        text medical_notes
        text public_medical_notes
        text allergies
        text medication
        text behaviour_notes
        text public_handling_instructions
        text missing_pet_instructions
        string microchip_number
        string sterilisation_status
        boolean public_show_phone
        boolean public_show_whatsapp
        boolean public_show_gender
        boolean public_show_breed
        boolean public_show_medical
        enum status "ACTIVE|MISSING|RECOVERED|ARCHIVED"
        timestamp archived_at
    }

    QR_TAGS {
        uuid id PK
        uuid pet_id FK
        string public_token UK
        enum status "ACTIVE|INACTIVE|REVOKED|REPLACED"
        timestamp activated_at
        timestamp revoked_at
        uuid replaced_by_id FK
    }

    EMERGENCY_CONTACTS {
        uuid id PK
        uuid pet_id FK
        string contact_name
        string phone
        int priority
        boolean is_public
    }

    SCAN_EVENTS {
        uuid id PK
        uuid pet_id FK
        uuid qr_tag_id FK
        enum event_type "SCAN|CALL_CLICK|WHATSAPP_CLICK|FOUND_FORM_OPEN"
        timestamp scanned_at
        string anonymous_session_id
        string approximate_location
    }

    FOUND_REPORTS {
        uuid id PK
        uuid pet_id FK
        uuid qr_tag_id FK
        string finder_name
        string finder_phone
        string finder_email
        text message
        text location_description
        decimal latitude
        decimal longitude
        boolean location_consent
        boolean contact_consent
        enum status "NEW|CONTACTED|RESOLVED|CLOSED|SPAM"
    }

    PRODUCTS {
        uuid id PK
        string slug UK
        string name
        text description
        string material
        bigint price_paise
        text image_url
        string dimensions
        text manufacturing_info
        int stock_quantity
        boolean is_active
        int display_order
    }

    ORDERS {
        uuid id PK
        uuid owner_id FK
        string order_number UK
        bigint subtotal_paise
        bigint shipping_paise
        bigint tax_paise
        bigint total_paise
        string currency
        enum status
        enum payment_status
        jsonb shipping_address_snapshot
        string courier_name
        string tracking_number
        timestamp shipped_at
        timestamp delivered_at
    }

    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid product_id FK
        uuid pet_id FK
        uuid qr_tag_id FK
        int quantity
        bigint unit_price_paise
        bigint total_price_paise
    }

    PAYMENTS {
        uuid id PK
        uuid order_id FK
        string provider
        string provider_order_id
        string provider_payment_id
        bigint amount_paise
        enum status
        timestamp verified_at
    }

    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        string event_type
        string channel
        string recipient
        string status
        string idempotency_key UK
        int retry_count
        timestamp next_retry_at
        text failure_reason
        timestamp sent_at
    }
```

> **Phase 1 migration** creates `users`, `refresh_sessions`, `password_reset_tokens`, `email_verification_tokens`, and `admin_audit_logs`. Subsequent phases add domain tables via incremental Alembic migrations.

---

## 4. API Implementation Plan (`/api/v1`)

| Phase | Domain | Endpoints | Auth / Access |
|---|---|---|---|
| **1** | Health | `GET /health`, `GET /health/ready` | Public |
| **1** | Auth | `GET /auth/csrf`, `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/verify-email`, `POST /auth/resend-verification`, `GET /auth/me` | Public / Refresh Cookie+CSRF / Bearer |
| **1** | Users | `GET /users/me`, `PUT /users/me`, `POST /users/me/verify-email`, `POST /users/me/verify-phone`, `DELETE /users/me` | Authenticated |
| **1** | Admin (Foundation) | `GET /admin/users`, `GET /admin/users/{user_id}`, `PATCH /admin/users/{user_id}/status` | `ADMIN` (read-only list for `SUPPORT`) |
| **2** | Pets | `POST /pets`, `GET /pets`, `GET /pets/{pet_id}`, `PUT /pets/{pet_id}`, `DELETE /pets/{pet_id}` (soft archive), `POST /pets/{pet_id}/photo` | Owner only (`ADMIN` override) |
| **2** | Emergency Contacts | `POST/GET /pets/{pet_id}/contacts`, `PUT/DELETE /pets/{pet_id}/contacts/{contact_id}` | Owner only |
| **3** | QR Tags | `POST/GET /pets/{pet_id}/qr-tags`, `GET /qr-tags/{tag_id}`, `GET /qr-tags/{tag_id}/download?format=png|svg`, `GET /qr-tags/{tag_id}/artwork`, `POST /qr-tags/{tag_id}/deactivate`, `POST /qr-tags/{tag_id}/replace` | Owner only |
| **3/4** | Public Recovery | `GET /public/pets/{token}`, `POST /public/pets/{token}/scan`, `POST /public/pets/{token}/contact-event`, `POST /public/pets/{token}/found-reports` | Public (rate-limited) |
| **4** | Lost Mode & History | `POST /pets/{pet_id}/lost`, `POST /pets/{pet_id}/recovered`, `GET /pets/{pet_id}/scans`, `GET /pets/{pet_id}/recovery-reports`, `GET/PATCH /pets/{pet_id}/recovery-reports/{report_id}` | Owner only |
| **5** | Commerce | `GET /products`, `GET /products/{id}`, `POST /orders`, `GET /orders`, `GET /orders/{id}`, `POST /orders/{id}/payment`, `POST /orders/{id}/cancel`, `POST /payments/webhook` | Public catalogue / Owner / HMAC Webhook |
| **5** | Admin Full | `GET /admin/dashboard`, `GET /admin/pets`, `GET /admin/qr-tags`, `POST /admin/qr-tags/{id}/revoke`, `GET /admin/orders`, `PATCH /admin/orders/{id}`, `POST /admin/orders/{id}/refund`, `POST/PUT/DELETE /admin/products`, `GET /admin/reports`, `PATCH /admin/reports/{id}`, `GET /admin/analytics` | `ADMIN` / scoped `SUPPORT` |

---

## 5. UI Page Inventory & Navigation Structure

| Route | Layout | Access | Phase | Purpose |
|---|---|---|---|---|
| `/` | Public | Public | 1 (polished) | Landing page: Hero, How It Works, Benefits, Tag Preview, FAQ, Footer |
| `/register` | Public | Guest | 1 | Owner registration with password strength, phone formatting, terms consent |
| `/login` | Public | Guest | 1 | Login with error states, lockout message, redirect-back support |
| `/forgot-password` | Public | Guest | 1 | Request password reset link |
| `/reset-password` | Public | Guest | 1 | Set new password via query token |
| `/verify-email` | Public | Public | 1 | Confirm email verification token |
| `/dashboard` | Dashboard | `OWNER`/`ADMIN`/`SUPPORT` | 1 (shell) → 2/4 | Overview KPIs, quick actions, recent scans & reports |
| `/dashboard/profile` | Dashboard | Authenticated | 1 | Profile settings, email verification trigger, preferred contact |
| `/dashboard/pets` | Dashboard | Authenticated | 2 | Pet grid with search & status filter |
| `/dashboard/pets/new` | Dashboard | Authenticated | 2 | Multi-section pet creation wizard/form |
| `/dashboard/pets/:id` | Dashboard | Owner | 2–4 | Full pet profile, contacts, lost toggle, scans & reports summary |
| `/dashboard/pets/:id/qr` | Dashboard | Owner | 3 | QR preview, PNG/SVG download, deactivate & replace |
| `/p/:token` | Minimal Mobile | Public | 3–4 | Ultra-fast mobile ID card, missing banner, call/WhatsApp, report button |
| `/p/:token/found` | Minimal Mobile | Public | 4 | Found-pet report form with optional GPS consent |
| `/products`, `/products/:id` | Public | Public | 5 | Physical QR tag catalogue & details |
| `/checkout` | Dashboard | Authenticated | 5 | Order creation + Razorpay payment |
| `/dashboard/orders` | Dashboard | Authenticated | 5 | Order history & tracking |
| `/admin` | Admin | `ADMIN`/`SUPPORT` | 1 (shell) → 5 | Platform KPIs overview |
| `/admin/users` | Admin | `ADMIN`/`SUPPORT` | 1 | Searchable users table, suspend/reactivate (ADMIN only) |
| `/admin/pets`, `/qr-tags`, `/orders`, `/products`, `/reports`, `/analytics` | Admin | `ADMIN`/`SUPPORT` | 5 | Full operations console |

---

## 6. Development Milestones & Dependencies

```mermaid
flowchart TD
    P1["Phase 1: Foundation (Repo, DB, Alembic, Auth, RBAC, Base UI)"]
    P2["Phase 2: Pet Management (CRUD, Photos, Contacts, Owner Dashboard)"]
    P3["Phase 3: QR Management (Tokens, PNG/SVG, Revoke/Replace, Basic Public Lookup)"]
    P4["Phase 4: Recovery (Mobile /p/:token, Call/WA, Lost Mode, Found Reports, Scans, Email)"]
    P5["Phase 5: Commerce & Admin (Products, Orders, Razorpay, Admin Console, Analytics)"]
    P6["Phase 6: Testing & Deployment (Playwright E2E, Security, Perf, CI/CD, Backups)"]

    P1 --> P2 --> P3 --> P4 --> P5 --> P6
```

| Phase | Core Deliverables | Exit Gate |
|---|---|---|
| **1 — Foundation** | Repo scaffold, PostgreSQL + SQLAlchemy + Alembic, Auth (Argon2, JWT + rotating refresh cookie + CSRF), RBAC, health checks, frontend auth pages & layouts | Migrations applied, auth/RBAC tests pass, live API+UI verified |
| **2 — Pet Management** | Pet CRUD, soft-archive, image upload pipeline, emergency contacts, owner dashboard | Upload validation tests, ownership isolation tests, UI flows pass |
| **3 — QR Management** | CSPRNG tokens, QR PNG/SVG generator, print artwork, revocation/replacement transactions, basic public endpoint | Scan-reliability test, revoked-tag safety verified |
| **4 — Recovery** | Mobile-first `/p/:token`, tel/WhatsApp actions, lost mode history, found-pet reports + optional GPS consent, rate-limited scan events, email notifications | Full unauthenticated finder flow + owner notification tested |
| **5 — Commerce & Admin** | Product catalogue (paise), orders, Razorpay HMAC webhook idempotency, admin ops & analytics | Payment webhook replay tests, RBAC matrix verified |
| **6 — Testing & Deployment** | Playwright E2E (14 PRD scenarios), security audit, performance checks, deployment docs & backup verification | All 24 PRD MVP acceptance criteria green |
