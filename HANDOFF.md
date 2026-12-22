# RoadWatch AI — Engineering Handoff

**From:** GPT Codex (Phases 0–2) + Google Antigravity (Audit & Phase 3)  
**Date:** 22 December 2026 (IST)  
**Repository:** `https://github.com/rahuldhaka2607/PARAKRAM-2026` (Branch `main`)

---

## 1. Repository & Working Directory Orientation

- **IDE Workspace Root:** `C:\Users\rahul\Desktop\PARAKRAM 2026`
- **Actual Git & npm Workspace Root:** `C:\Users\rahul\Desktop\PARAKRAM 2026\PARAKRAM-2026`  
  Always `cd` into `PARAKRAM-2026` before running `npm`, `git`, `npx`, or `node scripts/*.mjs`.

---

## 2. Current Implementation Snapshot (Phases 0–3 Complete)

- **Shared Contracts (`packages/contracts`):** Zod schemas & types covering auth, reporting (`gpsAccuracy`, `direction`, `submissionMode`, `targetDefectId`), support (`supportReportSchema`), inspector report review (`reportReviewSchema`), priority bands (`VERY_EARLY`, `EARLY`, `MODERATE`, `LONG_TERM`, `BASELINE`), `RecurrenceAlertItem`, `RepairCycleSummary`, `RoadIdentitySummary`, `TimelineEvent`, `NearbyResponse`, and `PublicHistory`.
- **Database (`apps/api/prisma`):** PostgreSQL 17 with 3 non-destructive migrations (`20261101000000_foundation`, `20261102000000_accounts_and_work`, `20261222000000_phase3_repair_memory`), 13 models (`ReportSupport` added alongside Phase 2's 12 models), `RecurrenceStatus` enum, `IN_PROGRESS` work status, dataset-scoped composite foreign keys, SQL `CHECK` constraints (`no_self_duplicate`, `valid_gps_accuracy`), and partial unique indexes (`one_pending_claim`, `one_inspector_decision`).
- **Backend (`apps/api/src`):**
  - `recurrence.ts`: Pure deterministic repair-cycle recurrence engine (`computeInterval`, `classifyPriorityBand`, `findApplicableRepair`, `analyzeSiteMemory`, `comparePriority`) using configurable prototype thresholds (`NEARBY_RADIUS_M=25`, `VERY_EARLY_DAYS=30`, `EARLY_DAYS=90`, `MODERATE_DAYS=180`).
  - `cases.ts`: Intelligent nearby matching (`GET /api/sites/nearby`), full permanent road identity & timeline (`GET /api/sites/:id/history` preserving backwards-compatible `events`), priority-sorted inspector case queue (`GET /api/cases`), support endorsements (`POST /api/reports/:id/support` with 409 duplicate-account guard), inspector observation & recurrence triage (`POST /api/reports/:id/review` with `Serializable` race protection), and officer `review` / `start_repair` actions.
- **Frontend (`apps/web/src`):**
  - `components/RecurrenceAlert.tsx`: Prominent alert with previous repair date, new observation date, observed duration, previous contractor, cycle number, evidence previews, and inline inspector review controls.
  - `pages/Report.tsx`: Proximity + GPS accuracy + category + direction conflict matching, `"Similar road damage has already been reported nearby."` alert, and **Support Existing Report**, **Add Additional Evidence**, and **Report Different Damage** actions.
  - `pages/History.tsx`: Permanent Road Identity panel, repair durability cycles, inspection history, recurrence alerts, and interactive filtered vertical timeline across all 11 event kinds.
  - `pages/Cases.tsx`: Inspector priority ordering & badges, observation triage forms, officer review & repair-started actions, and dark-mode contrast fixes.
- **Vision Microservice (`services/vision`):** FastAPI + OpenCV `/health` readiness stub (`detector_loaded: false`). Not yet wired to image uploads (planned Phase 5).

---

## 3. Verified Commands & Windows 11 Environment Notes

- **Build:** `npm run build` — passes cleanly (Prisma client generation, `@roadwatch/contracts`, `@roadwatch/api`, `@roadwatch/web`).
- **API Integration & Recurrence Tests:** `npm run test -w @roadwatch/api` — **7/7** tests pass (`auth.test.ts`, `foundation.test.ts`, `recurrence.test.ts`) using isolated `embedded-postgres` 17 clusters.
- **E2E Browser Tests:** **10/10** pass (`auth.spec.ts`, `phase-one.spec.ts`, `phase-three.spec.ts`) when setting `CHROMIUM_PATH` to installed Chrome (or after `npx playwright install chromium`):
  ```powershell
  $env:CHROMIUM_PATH = "C:\Program Files\Google\Chrome\Application\chrome.exe"
  npm run test:e2e
  ```
- **Local Demo Stack:** `npm run dev:demo` starts embedded PostgreSQL (`55432`), Express API (`4100`), and Vite (`http://localhost:3000/`).

### Remaining Environment Notes
1. **Python 3.15 vs `services/vision/requirements.txt`:** Host has Python `3.15.1` without a C++ compiler, so `npm run setup` fails on `numpy==2.2.6` and `node scripts/vision-tests.mjs` fails (`No module named 'fastapi'`). Web + API operate in degraded mode (`vision: false`) until Python 3.12 or compatible Vision pins are configured in Phase 5.
2. **Playwright Leftover Temp Dirs:** On Windows, `npm run test:e2e` may leave `.local/e2e-*` temp folders after teardown; safe to remove without touching `.local/pg17`, `.local/uploads`, or `.local/*password*` / `jwt-secret`.

---

## 4. Non-Negotiable Architecture & Product Guardrails

1. Preserve the existing React/Vite/Express/Prisma/PostgreSQL/FastAPI architecture and visual assets.
2. Preserve `demo` vs `live` dataset isolation in all queries, foreign keys, and file routes.
3. Keep all historical reports, rejected claims, and repair cycles intact; duplicate/rejected/pending/unrelated observations must never inflate confirmed recurrence counts.
4. Keep `Asia/Kolkata` (`IST`) formatting, non-fabricated AI messaging, and zero secrets in code/logs/`VITE_*`.

---

## 5. Next Action

Phase 3 is verified, documented, committed, and pushed to `main`. **Wait for the user's Phase 4 instructions** before starting Phase 4.
