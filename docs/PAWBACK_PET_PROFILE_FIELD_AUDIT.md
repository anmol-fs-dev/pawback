# Pawback — Pet Profile & Pet Parent Field Audit & Implementation Report

**Date:** 2026-12-29  
**Migration:** `0012_pet_profile_fields` (head, applied on Supabase PostgreSQL)  
**Scope:** Audit existing pet & pet-parent fields, eliminate gaps for mandatory & recommended fields without duplicating existing structures, keep onboarding lightweight (4 skippable steps), and strictly exclude optional nutrition/purchasing/lifestyle questionnaire fields.

---

## Complete Field-by-Field Audit Table

### A. Pet Basic Information

| Field | Priority | Database | Backend API | Frontend | Final Status |
|---|---|---|---|---|---|
| Pet name | Mandatory | `pets.name` (NOT NULL) | `PetCreate` / `PetUpdate` / `PetRead` | `AddPetPage` Step 1 (required), `PetDetailPage` | **FULLY IMPLEMENTED** (already existed) |
| Pet photograph | Recommended | `pets.photo_url`, `pets.photo_storage_key` (nullable) | `POST /pets/{id}/photo` (JPEG/PNG/WebP → sanitized WebP) | `AddPetPage` Step 1 (**no longer blocks creation!**), `PetDetailPage` | **FULLY IMPLEMENTED** (was partially implemented — made optional) |
| Pet type | Mandatory | `pets.species` (`pet_species`: `DOG`, `CAT`, `RABBIT`, `BIRD`, `OTHER`) | `PetCreate` / `PetUpdate` / `PetRead` | `AddPetPage` Step 1, `PetDetailPage` edit, `formatSpecies` | **FULLY IMPLEMENTED** (extended enum with `RABBIT`, `BIRD`) |
| Breed | Recommended | `pets.breed` (nullable) | `PetCreate` / `PetUpdate` / `PetRead` | `AddPetPage` Step 1 (quick presets: Unknown, Mixed breed, Indie), `PetDetailPage` | **FULLY IMPLEMENTED** (enhanced presets) |
| Date of birth / approximate age | Recommended | `pets.date_of_birth` (`Date`, nullable) & `pets.approximate_age` (`String(60)`, nullable) | `PetCreate` / `PetUpdate` / `PetRead` (never fabricates DOB from estimate) | `AddPetPage` Step 1 (Unknown / Confirmed DOB / Estimated age toggle), `PetDetailPage` | **FULLY IMPLEMENTED** (was partially implemented — added DOB edit & clear distinction) |
| Sex | Recommended | `pets.gender` (`pet_gender`: `MALE`, `FEMALE`, `UNKNOWN`) | `PetCreate` / `PetUpdate` / `PetRead` | `AddPetPage` Step 1 & `PetDetailPage` (labeled "Sex") | **FULLY IMPLEMENTED** (already existed) |
| Weight | Recommended | `pets.weight_value` (`Numeric(6,2)`), `pets.weight_unit` (`KG`/`LB`), `pets.weight_recorded_at` (`Date`) | `PetCreate` / `PetUpdate` / `PetRead` (range check `>0..500`, defaults unit `KG` & today if omitted) | `AddPetPage` Step 2 & `PetDetailPage` read/edit | **FULLY IMPLEMENTED** (newly added) |
| Size | Optional | — | — | — | **NOT REQUIRED** (excluded) |
| Colour | Recommended | `pets.colour` (nullable) | `PetCreate` / `PetUpdate` / `PetRead` | `AddPetPage` Step 2 & `PetDetailPage` | **FULLY IMPLEMENTED** (already existed) |
| Distinguishing marks | Recommended | `pets.identifying_marks` (nullable) | `PetCreate` / `PetUpdate` / `PetRead` | `AddPetPage` Step 2 & `PetDetailPage` (added to edit form) | **FULLY IMPLEMENTED** (was partially implemented) |
| Neutered / spayed | Recommended | `pets.sterilisation_status` (`STERILISED`, `NOT_STERILISED`, `UNKNOWN`) | `PetCreate` / `PetUpdate` / `PetRead` | `AddPetPage` Step 2 & `PetDetailPage` (mapped Yes / No / Unknown) | **FULLY IMPLEMENTED** (already existed) |
| Adoption anniversary | Optional | — | — | — | **NOT REQUIRED** (excluded) |
| Acquisition source | Optional | — | — | — | **NOT REQUIRED** (excluded) |
| Microchipped | Recommended | `pets.microchip_status` (`YES`/`NO`/`UNKNOWN`, nullable; factual backfill `'YES'` where `microchip_number` exists) | `PetCreate` / `PetUpdate` / `PetRead` | `AddPetPage` Step 2 & `PetDetailPage` read/edit | **FULLY IMPLEMENTED** (newly added; existing `microchip_number` preserved) |
| Activity level | Optional | — | — | — | **NOT REQUIRED** (excluded) |

### B. Pet Parent Information (`users` table — zero duplication)

| Field | Priority | Database | Backend API | Frontend | Final Status |
|---|---|---|---|---|---|
| Preferred name | Mandatory | `users.full_name` (NOT NULL) | `UserRead` / `UserUpdate` | `RegisterPage`, `AddPetPage` Step 3, `ProfileSettingsPage` | **FULLY IMPLEMENTED** (already existed) |
| Verified mobile number | Mandatory | `users.phone` (NOT NULL), `users.phone_verified` (`Boolean`) | `POST /users/me/verify-phone` (no duplicate OTP system introduced) | `RegisterPage`, `AddPetPage` Step 3 status badge, `ProfileSettingsPage` | **PARTIALLY IMPLEMENTED** (SMS OTP provider pending production config; honest badge shown) |
| Email address | Recommended | `users.email` (UNIQUE NOT NULL), `users.email_verified` | `UserRead` / `UserUpdate` / `POST /auth/verify-email` | `RegisterPage`, `AddPetPage` Step 3, `ProfileSettingsPage` | **FULLY IMPLEMENTED** (already existed) |
| City | Recommended | `users.city` (`String(100)`, nullable) | `UserRead` / `UserUpdate` | `AddPetPage` Step 3, `ProfileSettingsPage` | **FULLY IMPLEMENTED** (newly added) |
| State | Recommended | `users.state` (`String(100)`, nullable) | `UserRead` / `UserUpdate` | `AddPetPage` Step 3, `ProfileSettingsPage` | **FULLY IMPLEMENTED** (newly added) |
| PIN code | Optional | — | — | — | **NOT REQUIRED** (excluded) |
| Preferred language | Recommended | `users.preferred_language` (`String(12)`, default `'en'`, CHECK constraint for 11 codes incl. `en`/`hi`) | `UserRead` / `UserUpdate` | `AddPetPage` Step 3, `ProfileSettingsPage` | **FULLY IMPLEMENTED** (newly added) |
| Number of pets | Optional (derived) | Derived dynamically (no column) | `UserRead.pet_count` computed from non-archived `pets` rows + `dashboard/summary` | Read-only badge in `ProfileSettingsPage` | **FULLY IMPLEMENTED** (computed, never entered manually) |
| Pet parenting experience | Optional | — | — | — | **NOT REQUIRED** (excluded) |
| Living arrangement | Optional | — | — | — | **NOT REQUIRED** (excluded) |
| Pet ownership duration | Optional | — | — | — | **NOT REQUIRED** (excluded) |
| Preferred communication | Recommended | `users.preferred_contact_method`, `users.notify_health_reminders` (default `true`), `users.notify_recovery_alerts` (default `true`), separate `users.marketing_opt_in` (default `false`) + `marketing_opt_in_at` | `UserRead` / `UserUpdate` | `AddPetPage` Step 3, `ProfileSettingsPage` (notifications strictly separated from marketing consent) | **FULLY IMPLEMENTED** (expanded to separate marketing consent) |
| Emergency contact method | Recommended | `users.emergency_contact_method` (`PHONE_CALL`/`WHATSAPP`/`SMS`/`EMAIL`/`ANY`, nullable — separate from `emergency_contacts`) | `UserRead` / `UserUpdate` | `AddPetPage` Step 3, `ProfileSettingsPage` | **FULLY IMPLEMENTED** (newly added) |

### C. Nutrition & Purchasing Information

All 16 fields (`primary food type`, `current/previous food brand`, `food variant`, `preferred protein`, `purchase frequency`, `monthly food expenditure`, `pack size`, `purchase channel`, `treat brand preference`, `monthly treats expenditure`, `supplement usage`, `brand satisfaction`, `willingness to try new brands`, `reason for switching`, `product sample interest`): **NOT REQUIRED — intentionally excluded**.

### D. Additional Recommended Healthcare Fields

| Field | Priority | Database | Backend API | Frontend | Final Status |
|---|---|---|---|---|---|
| Known allergies | Recommended | Reused `medical_events` (`event_category='ALLERGY'`, multi-entry, `OWNER_REPORTED`/`UNVERIFIED`) + legacy `pets.allergies` | `PetCreate.known_allergies` seeds `MedicalEvent` rows; `/pets/{id}/medical-events` CRUD | `AddPetPage` Step 4 (multi-entry chips), `PetDetailPage` Private Health Summary | **FULLY IMPLEMENTED** (reused `medical_events`, no duplicate table) |
| Existing medical conditions | Recommended | Reused `medical_events` (`event_category='CONDITION'`, multi-entry, `OWNER_REPORTED`/`UNVERIFIED`) + legacy `pets.medical_notes` | `PetCreate.medical_conditions` seeds `MedicalEvent` rows; `/pets/{id}/medical-events` CRUD | `AddPetPage` Step 4 (multi-entry chips), `PetDetailPage` Private Health Summary | **FULLY IMPLEMENTED** (reused `medical_events`, no duplicate table) |
| Current medications | Optional | `pets.medication` (already existed) + `medical_events` (`MEDICATION`) | Preserved intact | Preserved on `PetDetailPage` | **FULLY IMPLEMENTED** (preserved existing optional field) |
| Previous surgeries | Optional | `medical_events` (`SURGERY`) already supports | Preserved via Pawback Health | Preserved in Pawback Health | **NOT REQUIRED** (not added to onboarding) |
| Microchip number | Optional | `pets.microchip_number` (already existed) | Preserved intact | Preserved on `PetDetailPage` edit | **FULLY IMPLEMENTED** (preserved existing optional field) |
| Dietary restrictions | Recommended | `pets.dietary_restrictions` (`JSONB` array) + `pets.dietary_restrictions_notes` (`Text`) | `PetCreate` / `PetUpdate` / `PetRead` (redacted when `hide_health` is true) | `AddPetPage` Step 4, `PetDetailPage` read/edit | **FULLY IMPLEMENTED** (newly added, private) |
| Current veterinarian / clinic | Optional | — | — | — | **NOT REQUIRED** (excluded) |
| Vaccination history | Separate module | `vaccination_records` (Milestone 2) | `/pets/{id}/vaccinations` | `HealthDashboardPage`, linked from `PetDetailPage` | **FULLY IMPLEMENTED** (reused) |
| Medical documents | Separate module | `medical_documents` (Milestone 3, private bucket) | `/pets/{id}/medical-documents` | `HealthDashboardPage`, linked from `PetDetailPage` | **FULLY IMPLEMENTED** (reused) |

---

## Summary of Changes

1. **Already Existed & Reused:** `pets.name`, `pets.species`, `pets.breed`, `pets.gender`, `pets.date_of_birth`, `pets.approximate_age`, `pets.colour`, `pets.identifying_marks`, `pets.sterilisation_status`, `pets.microchip_number`, `pets.allergies`, `pets.medication`, `pets.medical_notes`, `users.full_name`, `users.email`, `users.phone`, `users.phone_verified`, `users.preferred_contact_method`, `medical_events`, `vaccination_records`, `medical_documents`, `emergency_contacts`.
2. **Partially Implemented & Completed:** Pet photograph made optional on creation (`AddPetPage`), `pet_species` extended with `RABBIT` and `BIRD`, confirmed DOB vs estimated age separated cleanly in UI & edit view, distinguishing marks added to `PetDetailPage` edit form, multi-entry allergies & conditions wired to `medical_events` (`OWNER_REPORTED`/`UNVERIFIED`), notification preferences separated from marketing consent, `pet_count` derived dynamically on `/auth/me` and `/users/me`.
3. **Newly Added:** `pets.weight_value`, `pets.weight_unit`, `pets.weight_recorded_at`, `pets.microchip_status`, `pets.dietary_restrictions`, `pets.dietary_restrictions_notes`; `users.city`, `users.state`, `users.preferred_language`, `users.notify_health_reminders`, `users.notify_recovery_alerts`, `users.marketing_opt_in`, `users.marketing_opt_in_at`, `users.emergency_contact_method`.
4. **Intentionally Excluded:** All optional fields (`Size`, `Adoption anniversary`, `Acquisition source`, `Activity level`, `PIN code`, `Pet parenting experience`, `Living arrangement`, `Pet ownership duration`, `Current veterinarian/clinic`) and all 16 nutrition/purchasing fields.

---

## Files & Migrations Changed

- **Migration:** `backend/alembic/versions/0012_pet_profile_fields.py` (reversible column drops & constraints; additive `pet_species` enum values `RABBIT`, `BIRD`).
- **Backend Models & Exports:** `backend/app/models/pet.py`, `backend/app/models/user.py`, `backend/app/models/__init__.py`.
- **Backend Schemas:** `backend/app/schemas/pet.py`, `backend/app/schemas/user.py`.
- **Backend Services & APIs:** `backend/app/services/pet_service.py`, `backend/app/services/user_service.py`, `backend/app/api/v1/pets.py`, `backend/app/api/v1/users.py`, `backend/app/api/v1/auth.py`.
- **Frontend Shared & Types:** `frontend/src/types/pet.ts`, `frontend/src/types/auth.ts`, `frontend/src/features/auth/authApi.ts`, `frontend/src/features/pets/petProfileOptions.ts`, `frontend/src/features/pets/PetStatusBadge.tsx`, `frontend/src/lib/validation.ts`.
- **Frontend Pages:** `frontend/src/pages/dashboard/AddPetPage.tsx` (4-step skippable onboarding + completeness bar), `frontend/src/pages/dashboard/PetDetailPage.tsx` (complete view/edit + private multi-entry allergies/conditions/dietary), `frontend/src/pages/dashboard/ProfileSettingsPage.tsx`.
- **Tests:** `backend/tests/test_pet_profile_fields.py`, `frontend/src/test/pets.test.tsx`.

---

## Verification Results

- **Alembic Migration:** `0012_pet_profile_fields (head)` applied cleanly on live Supabase PostgreSQL.
- **Backend Lint:** `ruff check app tests` → **All checks passed**.
- **Backend Tests:** `pytest tests/test_pet_profile_fields.py tests/test_pets.py tests/test_qr.py tests/test_pet_identity.py -v` → **8/8 passed** in `163.11s` (1 pre-existing Starlette `httpx` deprecation warning).
  - Verified mandatory validation (`name` blank → `422`).
  - Verified minimal creation (`name` + `RABBIT` only).
  - Verified full recommended fields (`weight`, `microchip_status`, estimated age without inventing DOB, `dietary_restrictions`, multi-entry `OWNER_REPORTED`/`UNVERIFIED` allergies & conditions).
  - Verified unauthorized update rejection (`403`).
  - Verified public QR scan never leaks private health, dietary, weight, microchip, or parent account fields.
  - Verified parent preferences, separate marketing consent timestamp, emergency contact method, and dynamic `pet_count`.
- **Frontend Typecheck:** `npm run typecheck` → **0 errors**.
- **Frontend Tests:** `vitest run` → **12/12 files, 32/32 tests passed**.
- **Frontend Build:** `npm run build` → clean production build (`4.91s`).

---

## Outstanding Issues / Follow-Ups

1. **SMS OTP Provider (Production):** `users.phone_verified` reuses the existing authentication mechanism (`POST /api/v1/users/me/verify-phone`), which honestly reports pending SMS OTP configuration — no duplicate OTP system was built. Configure a production SMS provider (e.g., MSG91/Twilio) before enforcing verified mobile login/actions in production.
2. **Postgres Enum Downgrade Note:** PostgreSQL cannot drop native enum values (`RABBIT`, `BIRD`) safely in place; `downgrade()` cleanly removes all added columns and check constraints while leaving those two enum labels backward-compatible.
3. **Admin Pet Edit View:** Existing `AdminPetsPage` continues listing all species including `RABBIT` and `BIRD` without changes; adding extra columns to the admin table was outside scope.
4. **Git Push:** Pawback Health M0–M3 and this Pet Profile audit (`0012`) are verified locally and on Supabase, not yet committed/pushed to GitHub (`origin/main` remains at `3437e8f`).

