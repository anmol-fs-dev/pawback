# Pawback Health — Connected Pet Identity & Healthcare Ecosystem Roadmap

**Brand:** Pawback (Healthcare module: **Pawback Health**)  
**Last Updated:** 2026-12-29  
**Architecture Principle:** Extend the existing React 19 + FastAPI + Supabase PostgreSQL + Razorpay Test Mode application cleanly in controlled, non-destructive milestones. Zero duplicate pet, user, QR, or order entities.

---

## Milestone 0 — Repository & Architecture Audit

### Existing Assets Verified & Reused
- **Auth & RBAC:** `users`, `refresh_sessions`, `password_reset_tokens`, `email_verification_tokens`; Argon2id; rotating HttpOnly refresh cookies + CSRF; roles `OWNER`, `ADMIN`, `SUPPORT`.
- **Pets & Contacts:** `pets` (`id` UUID, `owner_id`, demographics, `photo_url`/`photo_storage_key`, `medical_notes`, `public_medical_notes`, `allergies`, `medication`, `behaviour_notes`, `microchip_number`, `sterilisation_status`, privacy toggles, soft-archive `status`), `emergency_contacts`.
- **QR & Retail Activation:** `qr_tags` (128-bit CSPRNG `public_token`, `serial_number`, `status`, `inventory_status`, `sales_channel`, HMAC-SHA256 `claim_code_hash`, lockout fields), `retail_batches`. Public lookup `/api/v1/public/pets/{token}` strictly returns sanitized `PublicPetProfile`.
- **Commerce:** `products`, `tag_designs`, `tag_design_variants`, `tag_customizations`, `cart_items`, `orders`, `order_items`, `payments`, `payment_webhook_events` (Razorpay Test Mode).
- **Notifications & Storage:** `notifications` + `NotificationService` (idempotent `PENDING`/`SENT`/`FAILED`, retry metadata) + `EmailService` (`console` / `smtp`); `StorageService` (`SupabaseStorageProvider` / `LocalStorageProvider`). Note: existing `pet-photos` bucket is **public** — private medical documents (Milestone 3) MUST use a separate **private** bucket with short-lived signed URLs.

### Key Architectural Gaps Identified
1. `pets` lacked a permanent, human-facing, immutable **Pawback Pet ID** (`pet_code`, format `PBID-XXXX-XXXX`) distinct from database UUID, QR token, QR serial number, and owner account ID.
2. No caregiver table with explicit per-permission flags (`can_view_profile`, `can_edit_profile`, `can_view_health`, `can_edit_health`, `can_receive_reminders`).
3. No ownership transfer workflow with explicit opt-in consent before exposing historical medical records.
4. No append-only `pet_identity_history` audit table for identity, QR link/replacement, caregiver, and ownership events.
5. No structured vaccination, deworming, document, reminder, veterinary directory, or appointment models yet.

### Cost & Infrastructure Discipline
- Reuse existing Supabase PostgreSQL, FastAPI, React, `EmailService`, and `NotificationService`.
- **Zero paid SMS/WhatsApp** added.
- **Zero AI diagnosis** features.
- **Zero fake clinics/vets/credentials** seeded as real businesses.
- Teleconsultations (Milestone 7) remain behind research & regulatory readiness gate.

---

## Milestone Tracking

| Milestone | Scope | Migration | Status |
|---|---|---|---|
| **M0** | Repository & Architecture Audit | — | **Done** |
| **M1** | Permanent Pet ID (`pet_code`), Caregivers, Ownership Transfer, Identity History, Public/Private Separation | `0009_pet_identity_and_ownership` | **Done & Verified** |
| **M2** | Vaccination Tracker, Deworming Tracker, Provenance, Combined Timeline & Reusable Reminders | `0010_vax_deworming_reminders` | **Done & Verified** |
| **M3** | Digital Medical Records, Private Document Storage (Signed URLs), Conditions & Allergies, Vet Sharing | `0011_medical_records_docs` | **Done & Verified** |
| **M4** | Veterinary Discovery Directory (Indore-first schema, India-ready), Admin Verification | `0012_veterinary_directory` | **Next** |
| **M5** | Appointment Enquiries & Management (Confirm, Reschedule, Cancel, Notifications) | `0013_appointments` | Planned |
| **M6** | Veterinary Professional Accounts (`VETERINARIAN`, `CLINIC_ADMIN`) & Credential Verification | `0014_vet_accounts` | Planned |
| **M7** | Virtual Consultations Readiness (India regulatory research, vendor/cost comparison, feature-flagged plan) | — | Planned |

---

## Decisions Requiring Founder Approval (Non-Blocking for M1–M4)
1. **Legal/Regulatory Review (M7):** Companion-animal teleconsultation compliance in India before enabling live video/audio consultations or digital prescriptions.
2. **Real Clinic/Vet Onboarding (M4):** Provide real Indore partner clinics and verified veterinarians (no fabricated listings will be presented as real businesses).
3. **Production Private Storage & SMTP:** Confirm private Supabase bucket (`medical-documents`) quota and SMTP provider before launch.
4. **Monetisation Policy:** Core healthcare features (Pet ID, vaccinations, deworming, records, reminders, directory) remain **free**; future paid consultations/SaaS require explicit approval.
