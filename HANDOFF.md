# RoadWatch AI — Engineering Handoff

**From:** GPT Codex (Phases 0–2) + Google Antigravity (Audit & Phases 3–8)  
**Date:** 22 December 2026 (IST)  
**Repository:** `https://github.com/rahuldhaka2607/PARAKRAM-2026` (Branch `main`)

---

## 1. Repository & Working Directory Orientation

- **IDE Workspace Root:** `C:\Users\rahul\Desktop\PARAKRAM 2026`
- **Actual Git & npm Workspace Root:** `C:\Users\rahul\Desktop\PARAKRAM 2026\PARAKRAM-2026`  
  Always `cd` into `PARAKRAM-2026` before running `npm`, `git`, `npx`, or `node scripts/*.mjs`.

---

## 2. Current Implementation Snapshot (Phases 0–8 Complete)

- **Shared Contracts (`packages/contracts`):** Zod schemas & TypeScript contracts covering `Severity`, `SharedFilters` (`complaintId`, `roadId`, `landmark`, `contractorName`, `repairStatus`), Phase 3 repair memory, Phase 5 OpenCV image analysis & comparison (`ImageAnalysisSummary`, `VisionPreviewResponse`, `PhotoComparisonResult`), Phase 6 explainable scoring & analytics (`HealthBreakdown`, `InspectionRiskInfo`, `ContractorAnalyticsItem`, `analyticsOverviewSchema`), Phase 7 accountability schemas (`warrantyUpdateSchema`, `citizenFeedbackSchema`, `RepairDocumentSummary`, `InspectionsViewData`, `AccountabilityQueueData`, `RoadIdentitySummary`), and Phase 8 schemas (`notificationCategories`, `NotificationCentreData`, `PublicTrackResponse`, `DemoStoryState`).
- **Database (`apps/api/prisma`):** PostgreSQL 17 with 8 non-destructive migrations (`foundation`, `accounts_and_work`, `phase3_repair_memory`, `phase4_severity`, `phase5_image_analysis`, `phase6_repair_expenditure`, `phase7_accountability`, `phase8_notifications`), adding `NotificationCategory` and `Notification.category` / `actionUrl`.
- **Vision Service (`services/vision`):** FastAPI + OpenCV endpoints (`/health`, `/analyze`, `/compare`) measuring resolution, blur, brightness/contrast, exposure ratios, SHA-256 + perceptual dHash, ORB + RANSAC alignment overlays, and optional `VISION_MODEL_PATH` ONNX detection (`detector_loaded: false` by default).
- **Backend Engines & Routes (`apps/api/src`):**
  - `health-risk.ts` & `analytics-advanced.ts`: Configurable prototype Road Health Score (`30/25/20/15/10`), deterministic 6-factor Inspection Risk, CSV exports, and Indian rupee expenditure totals + repeated-repair and recurrence-associated expenditure breakdowns.
  - `accountability.ts`, `cases.ts`, `recurrence.ts`: Public Digital Road Passport (`GET /api/sites/:id/passport`) redacting user PII/private photos/documents, repair warranty & supporting document API (`PATCH /api/repairs/:id/warranty`, `POST /api/repairs/:id/documents`, access-checked `GET /api/documents/:id`) with advisory `"Potential warranty review required."` alerts inside warranty windows, configurable `7`/`30`/`90`/`CUSTOM` follow-up inspections (`GET /api/inspections`), separate extended citizen feedback (`POST /api/cases/:id/citizen-feedback`), and the role-scoped `GET /api/accountability/queue`.
  - `pdf-report.ts` & `phase8.ts`: Branded PDF generators (`GET /api/sites/:id/report.pdf` public redacted dossier, `GET /api/cases/:id/report.pdf` access-checked dossier with authorized photos & Passport QR using `pdfkit` + `qrcode`, `Asia/Kolkata` dates, `INR` formatting, and `Page X of Y` footers), categorized Notification Centre (`GET /api/notifications/centre`, `POST /api/notifications/:id/read`), role-scoped Advanced Search (`GET /api/search`), PII-free Public Tracking (`GET /api/track`), and repeatable dev-only Guided Demo (`GET/POST /api/demo/story`).
- **Frontend (`apps/web/src`):** `lib/i18n.tsx` (`LanguageProvider`, `LanguageSwitcher`, Hindi & English translations persisted in `localStorage`), `Track.tsx` (`/track`), `NotificationsPage.tsx` (`/notifications`), `DemoGuide.tsx` (`/demo`), `Passport.tsx` (`/roads/:id`), `PassportPanel.tsx`, `QrCodeBox.tsx`, `Inspections.tsx` (`/inspections`), `Accountability.tsx` (`/accountability`), upgraded `Cases.tsx`, `FilterBar.tsx` (advanced search toggle), `Notifications.tsx`, `Shell.tsx`, `History.tsx`, `Analytics.tsx`, and `RecurrenceAlert.tsx`.

---

## 3. Verified Commands & Windows 11 Environment Notes

- **Setup:** `npm run setup` — installs `.venv` cleanly on Windows 11 (Python 3.15.1 binary wheels) and builds workspaces.
- **Build:** `npm run build` — passes cleanly (`@roadwatch/contracts`, `@roadwatch/api`, `@roadwatch/web`, Prisma `7.8.0`).
- **Tests:** `npm test` — **15/15** `@roadwatch/api` Node/PostgreSQL tests (`--test-concurrency=2`, including `phase8-features.test.ts`) AND **8/8** Python Vision tests (`test_health.py` + `test_analysis.py`) pass.
- **E2E Browser Tests:** `npm run test:e2e` — **16/16** Playwright Chromium tests pass (`auth`, `phase-one`, `phase-three`, `phase-four`, `phase-five`, `phase-six`, `phase-seven`, `phase-eight`) with live FastAPI OpenCV active on port `8200`.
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

Phase 8 is verified, documented, cleanly tested, and ready for push to `main`. **Stop after Phase 8 and wait for the user's Phase 9 instructions.**
