# RoadWatch AI — Engineering Handoff

**From:** GPT Codex (Phases 0–2) + Google Antigravity (Audit & Phases 3–6)  
**Date:** 22 December 2026 (IST)  
**Repository:** `https://github.com/rahuldhaka2607/PARAKRAM-2026` (Branch `main`)

---

## 1. Repository & Working Directory Orientation

- **IDE Workspace Root:** `C:\Users\rahul\Desktop\PARAKRAM 2026`
- **Actual Git & npm Workspace Root:** `C:\Users\rahul\Desktop\PARAKRAM 2026\PARAKRAM-2026`  
  Always `cd` into `PARAKRAM-2026` before running `npm`, `git`, `npx`, or `node scripts/*.mjs`.

---

## 2. Current Implementation Snapshot (Phases 0–6 Complete)

- **Shared Contracts (`packages/contracts`):** Zod schemas & TypeScript contracts covering `Severity`, `SharedFilters`, Phase 3 repair memory, Phase 5 OpenCV image analysis & comparison (`ImageAnalysisSummary`, `VisionPreviewResponse`, `PhotoComparisonResult`), and Phase 6 explainable scoring, risk, expenditure & analytics contracts (`HealthBreakdown`, `InspectionRiskInfo`, `ContractorAnalyticsItem`, `analyticsOverviewSchema`).
- **Database (`apps/api/prisma`):** PostgreSQL 17 with 6 non-destructive migrations (`foundation`, `accounts_and_work`, `phase3_repair_memory`, `phase4_severity`, `phase5_image_analysis`, `phase6_repair_expenditure`), adding `Repair.expenditureInr` alongside persistent Vision metrics and dataset-scoped composite foreign keys.
- **Vision Service (`services/vision`):** FastAPI + OpenCV endpoints (`/health`, `/analyze`, `/compare`) measuring resolution, blur, brightness/contrast, exposure ratios, SHA-256 + perceptual dHash, ORB + RANSAC alignment overlays, and optional `VISION_MODEL_PATH` ONNX detection (`detector_loaded: false` by default).
- **Analytics, Health & Risk Engines (`apps/api/src`):**
  - `health-risk.ts`: Configurable 5-factor prototype Road Health Score (`30%` severity, `25%` recurrence, `20%` delays, `15%` density, `10%` inspections) with missing-data weight redistribution, duplicate exclusion, `Insufficient data` coverage guard, 5 bands (`Good 85–100`, `Satisfactory 70–84`, `Needs Attention 50–69`, `Poor 30–49`, `Critical 0–29`), and deterministic 6-factor Inspection Risk (`0–100` pts without ML probabilities).
  - `analytics-advanced.ts`, `analytics.ts`, `admin.ts`, `app.ts`: `GET /api/analytics/overview`, `GET /api/admin/analytics` (Admin-only, filtered), `GET /api/analytics/export.csv` (formula-safe CSV), exclusion of cycles still under observation from durability medians, location INR expenditures, overdue inspections, most frequently repaired roads, and contractor scorecards guarding against `< 2` cycle rankings.
- **Frontend (`apps/web/src`):** Recharts charts (`StatusChart.tsx`), explainability cards (`HealthAndRiskCard.tsx`), interactive `Analytics.tsx`, `Dashboard.tsx`, `History.tsx`, `MapPage.tsx`, `Cases.tsx` (optional INR expenditure input), `PhotoCompare.tsx`, `ImageQualityBadge.tsx`, and `FilterBar.tsx` with City, Road (`siteId`), Contractor, Category, Severity, Status, Recurrence, and Date filters.

---

## 3. Verified Commands & Windows 11 Environment Notes

- **Setup:** `npm run setup` — installs `.venv` cleanly on Windows 11 (Python 3.15.1 binary wheels) and builds workspaces.
- **Build:** `npm run build` — passes cleanly (`@roadwatch/contracts`, `@roadwatch/api`, `@roadwatch/web`, Prisma `7.8.0`).
- **Tests:** `npm test` — **12/12** `@roadwatch/api` Node/PostgreSQL tests (`--test-concurrency=2`, including `phase6-analytics.test.ts` and `vision-integration.test.ts`) AND **8/8** Python Vision tests (`test_health.py` + `test_analysis.py`) pass.
- **E2E Browser Tests:** `npm run test:e2e` — **14/14** Playwright Chromium tests pass (`auth`, `phase-one`, `phase-three`, `phase-four`, `phase-five`, `phase-six`) with live FastAPI OpenCV active on port `8200`.
- **Local Demo Stack:** `npm run dev:demo` starts embedded PostgreSQL (`55432`), FastAPI Vision (`8100`), Express API (`4100`), and Vite (`http://localhost:3000/`).

### Environment Notes
1. **`--test-concurrency=2` on `@roadwatch/api`:** Prevents Windows resource contention from launching 6 embedded PostgreSQL 17 `initdb`/`postgres` processes simultaneously during `npm test`.
2. **Playwright Leftover Temp Dirs:** On Windows, `npm run test:e2e` may leave `.local/e2e-*` temp folders after teardown; safe to delete without touching `.local/pg17`, `.local/uploads`, or `.local/*password*` / `jwt-secret`.

---

## 4. Non-Negotiable Architecture & Product Guardrails

1. Preserve the existing React/Vite/Express/Prisma/PostgreSQL/FastAPI architecture and visual assets.
2. Preserve `demo` vs `live` dataset isolation in all queries, foreign keys, analytics, hashes, and CSV/file routes.
3. Never fabricate AI detections, ML probabilities, confidence scores, heatmaps, structural engineering claims, or contractor rankings on insufficient cycles (`< 2`).
4. Keep `Asia/Kolkata` (`IST`) and `en-IN` INR formatting, zero secrets in code/logs/`VITE_*`.

---

## 5. Next Action

Phase 6 is verified, documented, cleanly tested, and pushed to `main`. **Stop after Phase 6 and wait for the user's Phase 7 instructions.**
