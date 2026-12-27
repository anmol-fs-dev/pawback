# DEVELOPMENT_STATUS.md — Pawback (Pet QR Recovery Platform)

**Last Updated:** 2026-12-28  
**Project Status:** **Phases 1–12 Complete & Verified** (Pre-Minted QR Tags, Buy Now Set Up Later, Gifting & Offline Retail Activation Live; Razorpay Test Mode Only)  
**Source of Truth:** PRD v1.0 (December 2026)  
**Docs:**
- Architecture & Plan: [docs/ARCHITECTURE_AND_PLAN.md](docs/ARCHITECTURE_AND_PLAN.md)
- Deployment Guide: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- MVP Acceptance & Security Audit: [docs/MVP_ACCEPTANCE_AND_SECURITY.md](docs/MVP_ACCEPTANCE_AND_SECURITY.md)

---

## Module Status Summary

| Phase | Module | Status | Notes |
|---|---|---|---|
| 1 | PRD Analysis, Architecture, ERD, API & Risk Plan | **Done** | Full contradictions/risks resolved before coding |
| 1 | Auth, RBAC, Sessions & Supabase PostgreSQL Foundation | **Done & Verified** | `0001_phase1_foundation`, Argon2id, in-memory JWT, rotating HttpOnly cookies + CSRF, RLS |
| 2 | Pets, Emergency Contacts & Supabase Storage | **Done & Verified** | `0002_phase2_pets_and_contacts`, Pillow WebP EXIF-stripping pipeline, live `pet-photos` upload → CDN `200` → delete |
| 3 | QR Token Generation, Downloads & Safe Replacement | **Done & Verified** | `0003_phase3_qr_tags`, 128-bit CSPRNG, Level-H PNG/SVG/Print Artwork, revoke & atomic replace |
| 4 | Lost Mode, Found Reports, Scans & Email Notifications | **Done & Verified** | `0004_phase4_recovery`, opt-in GPS consent (`422` without consent), deduped scans, idempotent notifications |
| 5 | Product Catalogue (`products`, INR/paise, 4 seeded tags) | **Done & Verified** | `0005_phase5_products`, live `/products` & admin CRUD |
| 5 | Full Admin & Support Console + Analytics + Audit Logs | **Done & Verified** | Overview, Users, Pets, QR Tags (masked tokens), Reports moderation, Products, Analytics, Audit Logs |
| 5* | Orders & Razorpay Test Mode Checkout | **Done & Verified** | Reused `orders` / `order_items`, migration `0007_razorpay_payments`, separate `payment_state` (`pending`/`authorized`/`captured`/`failed`/`refunded`) & `fulfilment_status` (`awaiting_payment`→`production_queue`→...), server-side pricing, HMAC SHA256 verify + Razorpay fetch confirmation, raw-body idempotent webhooks, retries without duplicate orders, `/dashboard/orders/:orderId` confirmation page |
| 6 | Code Splitting, Deployment Configs, Playwright E2E Spec & Audit | **Done & Verified** | `React.lazy` splitting (`0` build warnings), `vercel.json`, `Dockerfile`, Playwright spec, 24-item MVP audit |
| 7 | Custom Pet QR Tag Design Studio (`/products`, `/customize/:designId`, `/cart`, `/dashboard/orders`, `/admin/tag-designs`) | **Done & Verified** | `0006_tag_design_studio`, 4 studio product photos, **20 seeded designs & 138 variants**, real permanent QR live SVG preview, production vector SVG artwork, persistent cart & immutable order snapshots (payment gateway kept `DEFERRED`) |
| 8 | QR Tag Design & Generation Wizard (`/dashboard/pets/:petId/qr-tags`, `/dashboard/pets/:petId/qr-tags/create`) | **Done & Verified** | Replaced instant plain QR generation with **"Create Your Pet's QR Identity"** CTA & 5-step wizard (Material → Design → Customise → Live Preview w/ Front/Back flip → Review & Confirmation), Order Physical Tag → `/cart`, `latest_design` thumbnails/badges, strict permanent QR reuse & revoked-tag protection |
| 9 | Bold Editorial Brand Identity & Full-App Visual Redesign | **Done & Verified** | Warm Cream `#F3EBD8`, Electric Yellow `#FFD000`, Tangerine `#FF9900`, Tomato Red `#C91C18`, Cobalt Blue `#0868C5`, Ink Black `#171717`, Pawback Green `#164E41`; `Anton` + `DM Sans` typography; reusable organic SVG graphics (`EditorialGraphics.tsx`); full redesign of `LandingPage`, `ProductsPage`, `DashboardLayout`, `PublicLayout`, `AdminLayout`, and dashboard/admin pages |
| 10 | Commercial Positioning, `/how-it-works`, P0 Fixes, QR Management UX & Interactive Homepage | **Done & Verified** | Tag-first D2C homepage copy, dedicated `/how-it-works` explainer, P0 unpaid SVG lock (`403 ARTWORK_LOCKED`) & guest customizer `localStorage` draft persistence, removed Free Forever wizard card, physical-first `QrManagementPage`, 8 candid editorial photos, layout/animation clipping repairs, and `FOLLOW THE PAWS.` interactive storytelling layer (`PawTrail`, `FloatingSticker`, `PetMascot`, `RollingTennisBall`, `InteractiveQrDemo`) |
| 11 | Admin Orders Console, Order Emails & Legal/Support Pages | **Done & Verified** | `/admin/orders`, `PATCH /api/v1/admin/orders/{id}/fulfilment`, confirmation & status emails (`EMAIL_PROVIDER=console`), legal/support pages (`InfoPages.tsx`), seeded `ADMIN` superuser |
| 12 | Pre-Minted QR Tags, Buy Now Set Up Later, Gifting & Offline Retail Activation | **Done & Verified** | `0008_pre_minted_tags`, `retail_batches` with RLS (`22/22` domain tables), HMAC-SHA256 keyed claim codes (never stored in plaintext, wiped on activation), 5-attempt lockout (`429`), 20-min claim JWT, `/p/:token` `UNCLAIMED_TAG` landing, `/activate` + `/activate/:token`, `/dashboard/tags`, 3-mode `CustomizeTagPage` (`NOW`/`LATER`/`GIFT`), `/admin/qr-inventory`, `/admin/retail-batches` one-time print-pack ZIP export |

---

## Final Verification Results (QR Tag Design & Generation Wizard Gate)

### Backend (Latest — Pre-Minted QR Tags & Activation)
- `ruff format --check app tests`: **Passed** (`82 files`)
- `ruff check app tests`: **Passed** (`0` errors)
- `pytest tests/test_activation.py`: **5 passed, 0 failed** (50-tag batch uniqueness/HMAC/SVG URL-only, full claim → activate → single-use wipe, 5-attempt lockout `429`, retail allocate vs sold & block controls, `LATER` & `GIFT` Razorpay Test Mode checkout preserving `UNCLAIMED` state & activation emails)
- `pytest tests/test_payments.py tests/test_admin_orders.py`: **3 passed, 0 failed**
- `alembic_version`: **`0008_pre_minted_tags (head)`**
- Supabase `public` tables RLS coverage: **`22 / 22` domain tables protected (`rowsecurity = True`; `alembic_version` excluded)**
- Existing `qr_tags` backfill: **`3 / 3` non-null unique `serial_number` & `owner_user_id`**
- Leftover `pawback_test` schema: **`[]`**

### Frontend (Latest — Pre-Minted QR Tags & Activation)
- `npm run typecheck` (`tsc --noEmit`): **Passed** (`0` errors)
- `npm run test` (`vitest run`): **23 passed / 23 total** (10 test files: activation, auth, howItWorks, interactiveBrand, payments, pets, qr, qrWizard, recovery, studio)
- `npm run build` (`tsc -b && vite build`): **Passed** (`0` warnings, `4.82s`)
  - `ActivateTagPage`: `13.28 kB` (`4.13 kB` gzip)
  - `AdminRetailBatchesPage`: `10.45 kB` (`3.55 kB` gzip)
  - `AdminQrInventoryPage`: `7.19 kB` (`2.37 kB` gzip)
  - `MyTagsPage`: `3.85 kB` (`1.42 kB` gzip)
  - `PublicPetPage`: `8.42 kB` (`2.80 kB` gzip)
  - `CustomizeTagPage`: `18.21 kB` (`6.12 kB` gzip)

---

## Remaining External / Pre-Production Steps
1. Configure real SMTP credentials (`EMAIL_PROVIDER=smtp`) before production launch.
2. Swap in-memory `SlidingWindowRateLimiter` for Redis when scaling to multiple backend replicas.
3. Run Playwright Chromium E2E (`frontend/e2e/recovery.spec.ts`) against live servers and perform physical printed QR tag scan tests (PRD §15.5).
4. Provision a Mumbai (`ap-south-1`) Supabase project for India production launch latency (current dev project is `eu-west-1`).
5. Implement Orders & Razorpay payments milestone when ready to launch commercial tag sales.
