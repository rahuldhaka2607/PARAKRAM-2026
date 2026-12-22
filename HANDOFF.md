# RoadWatch AI — Engineering Handoff

**From:** GPT Codex (Phases 0–2) + Google Antigravity (Audit, Phase 3 & Phase 4)  
**Date:** 22 December 2026 (IST)  
**Repository:** `https://github.com/rahuldhaka2607/PARAKRAM-2026` (Branch `main`)

---

## 1. Repository & Working Directory Orientation

- **IDE Workspace Root:** `C:\Users\rahul\Desktop\PARAKRAM 2026`
- **Actual Git & npm Workspace Root:** `C:\Users\rahul\Desktop\PARAKRAM 2026\PARAKRAM-2026`  
  Always `cd` into `PARAKRAM-2026` before running `npm`, `git`, `npx`, or `node scripts/*.mjs`.

---

## 2. Current Implementation Snapshot (Phases 0–4 Complete)

- **Shared Contracts (`packages/contracts`):** Zod schemas & TypeScript contracts covering `Severity`, `SharedFilters` (`q`, `city`, `category`, `severity`, `status`, `recurrence`, `from`, `to`, `contractorId`, `siteId`), enriched `sitesSchema` and `dashboardSchema` (backwards-compatible optional Phase 4 fields), Phase 3 recurrence types, and auth/case actions.
- **Database (`apps/api/prisma`):** PostgreSQL 17 with 4 non-destructive migrations (`20261101000000_foundation`, `20261102000000_accounts_and_work`, `20261222000000_phase3_repair_memory`, `20261222010000_phase4_severity`), 13 models, `Severity` and `RecurrenceStatus` enums, dataset-scoped composite foreign keys, and SQL `CHECK`/partial-unique constraints.
- **Backend (`apps/api/src`):**
  - `analytics.ts`: Shared `loadFilteredWorkspace`, `buildSitesPayload`, `buildDashboardPayload`, deterministic road health scoring (null when no history exists), exact median durability + sample size calculation, IST monthly recurrence trends, city distribution, priority queue ordering, and staff-only contractor filtering.
  - `recurrence.ts` & `cases.ts`: Repair-cycle recurrence engine, nearby matching (`/api/sites/nearby`), permanent road identity & timeline (`/api/sites/:id/history`), filtered cases (`/api/cases`), support endorsements, inspector triage, and severity updates.
- **Frontend (`apps/web/src`):**
  - `lib/filters.ts` & `components/FilterBar.tsx`: Shared URL-synchronized filters and responsive collapsible filter controls across `Dashboard.tsx`, `MapPage.tsx`, and `Cases.tsx`.
  - `pages/MapPage.tsx`: Interactive severity markers, zoom-aware clustering, GPS current location + accuracy ring, draggable coordinate picker linked to `Report.tsx`, 5 data-driven visualization modes, dynamic legend, full-screen toggle, and OSM tile failure fallback with accessible site list.
  - `pages/Dashboard.tsx` & `pages/StatusChart.tsx`: 7 clickable KPI cards connected to filtered views, priority inspection queue, city distribution, monthly recurrence trends, status bar chart, recent reports, and recent activity with scoped React Query cache keys and invalidation on writes.
- **Vision Microservice (`services/vision`):** FastAPI + OpenCV `/health` readiness stub (`detector_loaded: false`). Ready for Phase 5 integration.

---

## 3. Verified Commands & Windows 11 Environment Notes

- **Build:** `npm run build` — passes cleanly (Prisma client generation, `@roadwatch/contracts`, `@roadwatch/api`, `@roadwatch/web`).
- **API Integration & Analytics Tests:** `npm run test -w @roadwatch/api` — **8/8** tests pass (`auth.test.ts`, `foundation.test.ts`, `recurrence.test.ts`, `dashboard-map.test.ts`) using isolated `embedded-postgres` 17 clusters.
- **E2E Browser Tests:** `npm run test:e2e` — **12/12** pass (`auth.spec.ts`, `phase-one.spec.ts`, `phase-three.spec.ts`, `phase-four.spec.ts`) out of the box on Windows.
- **Local Demo Stack:** `npm run dev:demo` starts embedded PostgreSQL (`55432`), Express API (`4100`), and Vite (`http://localhost:3000/`).

### Remaining Environment Notes (Target for Phase 5)
1. **Python 3.15 vs `services/vision/requirements.txt`:** Host has Python `3.15.1` without a C++ compiler, so `npm run setup` fails on `numpy==2.2.6` and `node scripts/vision-tests.mjs` fails (`No module named 'fastapi'`). Phase 5 (Image evidence) should resolve Python 3.12 / compatible Vision dependencies alongside genuine OpenCV measurements.
2. **Playwright Leftover Temp Dirs:** On Windows, `npm run test:e2e` may leave `.local/e2e-*` temp folders after teardown; safe to remove without touching `.local/pg17`, `.local/uploads`, or `.local/*password*` / `jwt-secret`.

---

## 4. Non-Negotiable Architecture & Product Guardrails

1. Preserve the existing React/Vite/Express/Prisma/PostgreSQL/FastAPI architecture and visual assets.
2. Preserve `demo` vs `live` dataset isolation in all queries, foreign keys, analytics, and file routes.
3. Never fabricate AI detections, confidence scores, heatmaps, or durability/health numbers without underlying database records.
4. Keep `Asia/Kolkata` (`IST`) formatting and zero secrets in code/logs/`VITE_*`.

---

## 5. Next Action

Phase 4 is verified, documented, committed, and pushed to `main`. **Wait for the user's Phase 5 instructions** before starting Phase 5.
