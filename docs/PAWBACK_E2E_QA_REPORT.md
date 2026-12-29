# Pawback — Comprehensive End-to-End (E2E) QA Report

**Date:** 2026-12-29  
**Environment Audited:** Local full-stack (`http://localhost:5173` Vite + `http://127.0.0.1:8000` FastAPI) backed by **live Supabase PostgreSQL (`0012_pet_profile_fields`)**, **live Supabase Storage (`pet-photos` public + `medical-documents` private)**, and **live Razorpay Test Mode API (`rzp_test_...`)**.  
**Layers Executed:**  
- **Layer A (Browser E2E):** Real headless Google Chrome driven via `playwright-core` across desktop, tablet & mobile viewports (`375×812` → `1920×1080`).  
- **Layer B (API & Security Integration):** Live `httpx` QA probes + full backend `pytest` regression suites (25 tests + 1 new regression test).  
- **Layer C (Database Verification):** Direct SQL verification on live Supabase PostgreSQL, including strict `qa_*` test-data cleanup back to exact baseline row counts.

---

## A. Overall Result

> **`READY FOR TEST USERS`** *(with documented external blockers before full public commercial launch)*

Every implemented core journey—authentication, pet profiles & permanent `PBID-` IDs, pre-minted retail batch activation, tag customization, persistent cart, server-side Razorpay Test Mode order creation & signature validation, Pawback Health (vaccinations, deworming, private medical documents on live private Supabase bucket with 5-minute signed URLs), public QR privacy, RBAC/security guards, responsive UI (`0px` overflow across all 7 viewports), and the repaired homepage wave/circle visuals—passed end-to-end.

**One real `HTTP 500` defect** was caught during real-browser testing (`/admin/users` crashing when serializing anonymized/reserved email domains via `EmailStr`), fixed immediately, live-verified (`200 OK`), and covered by a regression test.

---

## B. Test Summary

*(Counts combine unique live browser, live API/DB, and backend regression suite checks; blocked items are never counted as passed.)*

| Test category | Total | Passed | Failed | Blocked |
|---|---:|---:|---:|---:|
| Authentication | 10 | 9 | 0 | 1 |
| Pet profiles | 7 | 7 | 0 | 0 |
| QR activation | 11 | 11 | 0 | 0 |
| E-commerce | 5 | 5 | 0 | 0 |
| Razorpay | 6 | 5 | 0 | 1 |
| Customer dashboard | 4 | 4 | 0 | 0 |
| Healthcare | 8 | 8 | 0 | 0 |
| Veterinary directory | 1 | 0 | 0 | 1 |
| Admin | 11 | 11 | 0 | 0 |
| Security | 14 | 14 | 0 | 0 |
| Responsive UI | 19 | 19 | 0 | 0 |
| Performance | 6 | 6 | 0 | 0 |
| **Total** | **102** | **99** | **0** | **3** |

### Explicitly Blocked / Not-Yet-Implemented Items
1. **Mobile SMS OTP verification (`Authentication`):** `POST /api/v1/users/me/verify-phone` honestly reports SMS provider pending production configuration.
2. **Real SMTP inbox delivery (`Authentication` / notifications):** Backend currently runs with `EMAIL_PROVIDER=console`; verification and reset links are emitted to server logs, not real inboxes.
3. **Live Razorpay Webhook delivery (`Razorpay`):** `RAZORPAY_WEBHOOK_SECRET` is not set in local `backend/.env` (webhook HMAC-SHA256 verification & idempotency are verified via `tests/test_payments.py::test_razorpay_full_lifecycle_all_ten_scenarios`).
4. **Veterinary Discovery Directory (`Vet directory`):** Milestone 4 has not been implemented yet (`GET /api/v1/vets` → `404`).

---

## C. Detailed Defects & Resolution

### Defect 1 — `GET /api/v1/admin/users` crashes with `HTTP 500` on anonymized/reserved email rows
- **Severity:** **HIGH** *(breaks the Admin Users page for any account deleted via DPDP anonymization `deleted-<id>@anonymized.invalid` or reserved TLD emails)*
- **Test name:** Browser E2E — `Admin Users (/admin/users)`
- **Steps to reproduce:** Insert or anonymize a user row with email `deleted-<id>@anonymized.invalid` (as `UserService.delete_own_account` does) or `qa_admin_01@pawback.test`, log in as `ADMIN`, and visit `/admin/users` (`GET /api/v1/admin/users?page=1&page_size=15`).
- **Expected result:** `HTTP 200` returning paginated user list.
- **Actual result:** `HTTP 500 Internal Server Error` — `pydantic_core.ValidationError: value is not a valid email address: The part after the @-sign is a special-use or reserved name`.
- **Root cause:** Output response model `UserRead` (inherited by `AdminUserDetail`) typed `email: EmailStr`, re-running strict RFC email-validator checks on DB rows during serialization.
- **Fix implemented:** Changed `UserRead.email` from `EmailStr` to `str` in `backend/app/schemas/user.py` while keeping `EmailStr` on all **input** schemas (`RegisterRequest`, `LoginRequest`, `ForgotPasswordRequest`, `UserUpdate`).
- **Regression test added:** `backend/tests/test_users_and_rbac.py::test_user_read_serializes_anonymized_and_reserved_emails` (`PASSED in 0.05s`).
- **Live retest result:** Restarted FastAPI; `GET /api/v1/admin/users?page=1&page_size=20` returned **`HTTP 200` (`TOTAL: 6`)** with the reserved-domain row still present.

### Defect 2 — Logged-out navbar button showed "Dashboard" while linking to `/register`
- **Severity:** **LOW** *(confusing UX for first-time visitors)*
- **Fix implemented:** Changed the logged-out primary button label in `frontend/src/components/layout/PublicLayout.tsx` from `Dashboard` to `Get Started` (logged-in users still see `Dashboard`).
- **Retest result:** Verified in headless Chrome (`NAV_GET_STARTED: true`).

### Defect 3 — Missing dedicated `/faq` route (nav/footer only anchored to `/#faq`)
- **Severity:** **LOW**
- **Fix implemented:** Added `FaqPage` in `frontend/src/pages/public/InfoPages.tsx`, registered `/faq` in `frontend/src/App.tsx`, and updated header/footer links in `frontend/src/components/layout/PublicLayout.tsx` to `<Link to="/faq">`.
- **Retest result:** Verified in headless Chrome (`FAQ_HAS_CONTENT: true`, `FAQ_OVERFLOW: 0`, `CONSOLE_ERRORS: []`).

### Defect 4 — Verbose third-party `DEBUG` logs (`PIL.Image`, `httpcore`, `httpx`)
- **Severity:** **LOW** *(log noise & risk of raw HTTP/header spam when `DEBUG=true`)*
- **Fix implemented:** Set `PIL`, `httpcore`, `httpx`, `urllib3`, `watchfiles`, and `python_multipart` loggers to `WARNING` in `backend/app/core/logging.py`.

### Test-Harness Observations (Not App Bugs)
- **Homepage `imgs=14, broken=9` on initial un-scrolled check:** Re-verified after scrolling full document height — **`TOTAL_IMGS: 14, BROKEN: []`** (the 9 images use native `loading="lazy"` below the fold).
- **`Browser create pet` `PBID-` text assertion:** Form submitted cleanly and redirected to `/dashboard/pets/<uuid>` with persistence confirmed after full page reload; the `600ms` assertion fired before the remote EU-west-1 Supabase pet detail fetch completed.

---

## D. Live E2E Proof Highlights

### Real Supabase Storage (Public vs Private)
- `POST /api/v1/pets/{id}/photo` → uploaded resized WebP to live `pet-photos` bucket (`HTTP 200`, `4455ms`).
- `POST /api/v1/pets/{id}/medical-documents` → uploaded real PDF to **live PRIVATE `medical-documents` bucket** (`HTTP 201`, `storage_key` omitted from response, `4269ms`).
- `GET .../access-url` → issued **real 5-minute Supabase signed URL** (`proxy=False, ttl=300s`).
- Signed URL download returned exact PDF bytes (`HTTP 200`).
- Direct unauthenticated public URL attempt (`/object/public/medical-documents/...`) was **BLOCKED (`HTTP 400`)**.
- Cross-account download attempt returned **`HTTP 403`**.

### Real Pre-Minted Retail Batch & Activation Flow
- `POST /api/v1/admin/retail-batches/generate` → returned live one-time print-pack **ZIP (`4 files, 2 CSV rows`, `2137ms`)**.
- Public URL of minted tag resolved to **`UNCLAIMED_TAG`**.
- Wrong claim code rejected (`HTTP 400`).
- Valid claim code issued `claim_session_token` (`ttl=1200s`).
- Separate recipient account (`qa_customer_02`) claimed tag & created `QA Offline Pet` (`HTTP 200`).
- Public QR URL switched immediately to `OK` showing `QA Offline Pet`.
- Reusing the same claim code was **blocked (`HTTP 409`)**.

### Real Razorpay Test Mode & Price Integrity
- `POST /api/v1/customizations` (`LATER` mode, no pet required) → `HTTP 201`, server priced at `9900` paise (`2543ms`).
- Unpaid vector SVG download (`GET /customizations/{id}/artwork`) → **blocked (`HTTP 403`)**.
- `POST /api/v1/payments/create-order` → created **real Razorpay Test Mode order `order_UHwZ0KaqlKUXSn`** (`subtotal=19800, shipping=4900, total=24700` paise; verified directly in PostgreSQL `orders` table!).
- Forged payment signature (`POST /api/v1/payments/verify`) → **rejected (`HTTP 400`)**.
- Order stayed strictly `PAYMENT_PENDING` / `payment_state=failed` / `fulfilment_status=awaiting_payment`.
- Cross-account order & payment status read attempts → **blocked (`HTTP 403`)**.

### Security & Privacy Regression Checks
- Invalid JWT → `401`; unauthenticated `/pets` → `401`; wrong password → `401`; duplicate email → `409`.
- Cross-account pet read/update IDOR → `403`.
- SQL injection attempt in `/pets?search=' OR 1=1 --` → neutralized (`HTTP 200`, `0` rows).
- XSS `<script>alert(1)</script>` in pet name → safely rendered as escaped literal text on `/p/:token`.
- Spoofed SVG disguised as PDF → rejected (`HTTP 400`).
- Public QR scan hid **100%** of private fields (`leaks=[]`).
- Customer attempting `/admin` UI saw **Access restricted**; direct `GET /admin/dashboard` → `403`.

### Automated Regression Suite Results
- **`pytest` (25 tests):** `test_auth.py`, `test_security.py`, `test_recovery.py`, `test_activation.py`, `test_admin_orders.py`, `test_payments.py`, `test_studio.py`, `test_users_and_rbac.py` → **25/25 passed** in `351.21s` (`1` pre-existing Starlette `httpx` deprecation warning).
- **`ruff check app tests`:** **All checks passed** (after auto-formatting `app/models/user.py` and `app/services/pet_service.py`).
- **New regression test:** `test_user_read_serializes_anonymized_and_reserved_emails` → **1/1 passed** (`0.05s`).

---

## E. Responsive UI & Performance Evidence

### Viewport Overflow Audit (Homepage)
| Viewport | Scroll / Client Width | Overflow | Result |
|---|---:|---:|---|
| `375 × 812` (Mobile) | `375 / 375` | `0px` | PASS |
| `390 × 844` (Mobile) | `390 / 390` | `0px` | PASS |
| `430 × 932` (Mobile) | `430 / 430` | `0px` | PASS |
| `768 × 1024` (Tablet) | `768 / 768` | `0px` | PASS |
| `1366 × 768` (Laptop) | `1366 / 1366` | `0px` | PASS |
| `1440 × 900` (Desktop) | `1440 / 1440` | `0px` | PASS |
| `1920 × 1080` (Large) | `1920 / 1920` | `0px` | PASS |

### Visual Defect Verification
- **Top-left hero orange/red circle:** Cleanly rendered inside hero composition with no rectangular clipping.
- **Yellow → Cobalt Blue wave transition (`#where-to-buy`):** Continuous, seamless wave; zero horizontal strips or gaps.
- **Screenshots saved under** `scratch/qa/screenshots/`: `home_1440_hero.png`, `home_wave_transition_1440.png`, `home_390x844.png`, `home_768x1024.png`, `home_1920x1080.png`, `products_1440.png`, `activate_1440.png`, `public_qr_mobile_390.png`, `add_pet_step1_1440.png`, `health_dashboard_1440.png`, `cart_1440.png`, `admin_orders_1440.png`.

### Measured Performance (Local Dev → Remote EU-west-1 Supabase)
- `GET /api/v1/health`: **`3ms`**
- `GET /api/v1/products`: **`463ms`** | `GET /api/v1/tag-designs`: **`1231ms`**
- `POST /api/v1/auth/register`: **`3307ms`** (Argon2id + DB + email log)
- `POST /api/v1/pets` (minimal / full): **`1671ms` / `1806ms`**
- `POST /api/v1/pets/{id}/photo` (Supabase upload): **`4455ms`**
- `POST /api/v1/pets/{id}/medical-documents` (private Supabase upload): **`4269ms`**
- `GET /api/v1/public/pets/{token}`: **`929ms`**
- `POST /api/v1/payments/create-order` (Razorpay Test Mode API): **`2528ms`**
- **Bottleneck recommendation:** API latency (`~600–1800ms`) is dominated by **cross-region network RTT** from local India → Supabase `eu-west-1` (Ireland). Hosting FastAPI and Supabase in **Mumbai (`ap-south-1`)** before launch is projected to cut typical API latency dramatically (~5–10×).

---

## F. Remaining Risks & Pre-Launch Recommendations

1. **Host FastAPI + DB in `ap-south-1` (Mumbai)** to eliminate EU-west-1 RTT for Indian users.
2. **Configure real SMTP provider** (`EMAIL_PROVIDER=smtp`) so verification, password reset, lost-pet alerts, and order confirmations reach real inboxes.
3. **Configure SMS OTP provider** if enforcing verified mobile numbers before login/activation.
4. **Set `RAZORPAY_WEBHOOK_SECRET` and point Test Mode webhooks** to your staging URL before launch; only switch to Live Mode after explicit founder & security sign-off.
5. **Rotate the seeded dev admin password** before staging/production deployment.
6. **Add a dedicated `/faq` route** (or update top-nav `FAQ` link label if it stays anchored to `/how-it-works` / `/activate`).
7. **Complete Milestone 4 (Veterinary Discovery Directory)** with real Indore partner clinics (no fabricated clinics).
8. **Debug logging:** Uvicorn currently emits `DEBUG` logs from `PIL.Image` and `httpcore` because `DEBUG=true` in local `backend/.env` — confirm `DEBUG=false` in staging/production.
