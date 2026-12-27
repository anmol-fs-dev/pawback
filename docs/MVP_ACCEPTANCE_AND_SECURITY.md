# MVP Acceptance Criteria & Security Audit (PRD §17 & §13)

**Audit Date:** 2026-12-21  
**Database Verified:** Live Supabase PostgreSQL (`alembic_version = 0005_phase5_products`)  
**Storage Verified:** Live Supabase Storage (`pet-photos` bucket)

---

## 1. PRD §17 MVP Acceptance Criteria (24 Items)

| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | New owner can register | **PASS** | `POST /api/v1/auth/register`, `RegisterPage.tsx`, `test_auth.py` |
| 2 | Owner can log in and log out | **PASS** | `/auth/login`, `/auth/logout` + cookie revocation, `test_auth.py` |
| 3 | Owner can create multiple pet profiles | **PASS** | `POST /api/v1/pets`, `AddPetPage.tsx`, `MyPetsPage.tsx`, `test_pets.py` |
| 4 | Owner can upload pet photographs | **PASS** | Pillow EXIF-stripped WebP → Supabase Storage (`pet-photos` live smoke test verified) |
| 5 | Each pet can have a unique QR tag | **PASS** | 128-bit CSPRNG `public_token` unique index in `qr_tags`, `test_qr.py` |
| 6 | QR codes can be downloaded | **PASS** | PNG, SVG & branded print-ready artwork endpoints + UI buttons, `test_qr.py` |
| 7 | QR codes contain unique public URLs | **PASS** | `{FRONTEND_URL}/p/{public_token}` (no internal DB IDs) |
| 8 | Public QR pages work without authentication | **PASS** | `/p/:token`, `/p/:token/found`, `GET /api/v1/public/pets/{token}` |
| 9 | Correct pet information is displayed | **PASS** | Verified in `test_qr.py` & `qr.test.tsx` |
| 10 | Private owner information is not exposed | **PASS** | Dedicated `PublicPetProfile` schema excludes IDs, address, private notes & non-public contacts (`test_qr.py`) |
| 11 | Finder can call owner where enabled | **PASS** | `tel:` button shown strictly when `public_show_phone=true` (`test_qr.py`, `qr.test.tsx`) |
| 12 | Finder can open WhatsApp where enabled | **PASS** | `wa.me` prefilled link shown strictly when `public_show_whatsapp=true` (`test_qr.py`) |
| 13 | Owner can activate lost mode | **PASS** | `POST /api/v1/pets/{id}/lost` + confirmation UI + `lost_status_history` (`test_recovery.py`) |
| 14 | Lost status is visible on public page | **PASS** | Prominent red `MISSING PET — PLEASE HELP` banner (`qr.test.tsx`) |
| 15 | Finder can submit a found report | **PASS** | `POST /api/v1/public/pets/{token}/found-reports`, `FoundReportPage.tsx` (`test_recovery.py`, `recovery.test.tsx`) |
| 16 | Owner can view found reports | **PASS** | `GET /api/v1/pets/{id}/recovery-reports`, `PetRecoveryPage.tsx` (`test_recovery.py`) |
| 17 | Owner receives relevant notifications | **PASS** | Idempotent `notifications` table + email dispatch on lost/scan/report/recovered (`test_recovery.py`). *Live SMTP provider to be configured at deploy.* |
| 18 | QR tags can be revoked | **PASS** | `POST /api/v1/qr-tags/{id}/deactivate` & admin revoke (`test_qr.py`, `test_phase5_admin_products.py`) |
| 19 | Revoked QR codes cannot expose pet profiles | **PASS** | Returns `INACTIVE_TAG` with `pet: null` (`test_qr.py`, `qr.test.tsx`) |
| 20 | Owners cannot access another owner's records | **PASS** | Backend ownership checks return `403` across pets, contacts, QR, scans & reports |
| 21 | Admin users can access administrative functions | **PASS** | `require_roles(ADMIN, SUPPORT)` across all `/admin/*` endpoints + audit logs |
| 22 | Application works on mobile devices | **PASS** | Mobile-first responsive Tailwind layouts across public `/p/:token`, `/p/:token/found`, dashboard & admin |
| 23 | Critical API workflows have automated tests | **PASS** | **23/23 pytest** (live Supabase PG) + **8/8 Vitest** + Playwright E2E spec ([recovery.spec.ts](../frontend/e2e/recovery.spec.ts)) |
| 24 | Database migrations can be executed reliably | **PASS** | Sequential Alembic migrations `0001` → `0005` applied cleanly on Supabase PostgreSQL |

*Deferred by user choice (per PRD §17):* Orders, Razorpay payments, and manufacturing webhooks.

---

## 2. Security Audit Summary

- **Passwords:** Argon2id (`time_cost=2, memory_cost=65536, parallelism=2`), dummy verification on unknown email, account lockout after 5 failures.
- **Sessions & CSRF:** Short-lived JWT access token (`15 min`) held **in memory only**; rotating SHA-256-hashed opaque refresh token in `HttpOnly; SameSite=Lax` cookie scoped to `/api/v1/auth`; `family_id` reuse revocation; `X-CSRF-Token` double-submit check; proper cookie clearing headers on refresh failure & logout.
- **Supabase Database:** SSL enforced, Session Pooler IPv4, **RLS enabled on all 13 `public` tables** with zero public/anon policies so PostgREST cannot expose backend-managed records.
- **Uploads:** MIME + Pillow magic-byte validation, max 5 MB, SVG/non-image rejection, EXIF/GPS metadata stripped, re-encoded to WebP, randomized storage keys.
- **QR Security:** 128-bit CSPRNG URL-safe tokens, no PII in QR payload, masked tokens (`••••xxxx`) in admin listings, rate-limited public endpoints.
- **Privacy (DPDP):** Opt-in direct call/WhatsApp (default off), explicit `location_consent` enforced on backend (`422` without consent), `DELETE /users/me` PII anonymization, zero PII written to notification logs.
- **Security Headers:** Applied on both FastAPI responses and `frontend/vercel.json`.
- **Known Pre-Production Follow-Ups:**
  1. Swap in-memory `SlidingWindowRateLimiter` for Redis when deploying multiple backend workers.
  2. Configure real SMTP credentials (`EMAIL_PROVIDER=smtp`) before production launch.
  3. Install Playwright Chromium and execute `frontend/e2e/recovery.spec.ts` against running servers + perform physical printed QR tag scan tests (PRD §15.5).
  4. Migrate Supabase production project to `ap-south-1` (Mumbai) for lower India latency.
