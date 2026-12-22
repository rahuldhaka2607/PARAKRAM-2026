# RoadWatch AI — Engineering Handoff

**From:** GPT Codex (Phases 0–2) + Google Antigravity (Audit & Phases 3–10)  
**Date:** 23 December 2026 (IST)  
**Repository:** `https://github.com/rahuldhaka2607/PARAKRAM-2026` (Branch `main`)

> **Complete Release Handover Document:** See [FINAL_HANDOVER.md](FINAL_HANDOVER.md) for the complete 17-section integration handover prepared for GPT Codex refinement.

---

## 1. Repository & Working Directory Orientation

- **IDE Workspace Root:** `C:\Users\rahul\Desktop\PARAKRAM 2026`
- **Actual Git & npm Workspace Root:** `C:\Users\rahul\Desktop\PARAKRAM 2026\PARAKRAM-2026`  
  Always `cd` into `PARAKRAM-2026` before running `npm`, `git`, `npx`, or `node scripts/*.mjs`.

---

## 2. Current Implementation Snapshot (Phases 0–9 Complete)

- **Shared Contracts (`packages/contracts`):** Zod schemas & TypeScript contracts covering `Severity`, `SharedFilters` (`complaintId`, `roadId`, `landmark`, `contractorName`, `repairStatus`), Phase 3 repair memory, Phase 5 OpenCV image analysis & comparison (`ImageAnalysisSummary`, `VisionPreviewResponse`, `PhotoComparisonResult`), Phase 6 explainable scoring & analytics (`HealthBreakdown`, `InspectionRiskInfo`, `ContractorAnalyticsItem`, `analyticsOverviewSchema`), Phase 7 accountability schemas (`warrantyUpdateSchema`, `citizenFeedbackSchema`, `RepairDocumentSummary`, `InspectionsViewData`, `AccountabilityQueueData`, `RoadIdentitySummary`), and Phase 8 schemas (`notificationCategories`, `NotificationCentreData`, `PublicTrackResponse`, `DemoStoryState`).
- **Database (`apps/api/prisma`):** PostgreSQL 17 with 8 non-destructive migrations (`foundation`, `accounts_and_work`, `phase3_repair_memory`, `phase4_severity`, `phase5_image_analysis`, `phase6_repair_expenditure`, `phase7_accountability`, `phase8_notifications`), adding `NotificationCategory` and `Notification.category` / `actionUrl`.
- **Vision Service (`services/vision`):** FastAPI + OpenCV endpoints (`/health`, `/analyze`, `/compare`) measuring resolution, blur, brightness/contrast, exposure ratios, SHA-256 + perceptual dHash, ORB + RANSAC alignment overlays, and optional `VISION_MODEL_PATH` ONNX detection (`detector_loaded: false` by default).
- **Backend Engines & Routes (`apps/api/src`):**
  - `health-risk.ts` & `analytics-advanced.ts`: Configurable prototype Road Health Score (`30/25/20/15/10`), deterministic 6-factor Inspection Risk, CSV exports, and Indian rupee expenditure totals + repeated-repair and recurrence-associated expenditure breakdowns.
  - `accountability.ts`, `cases.ts`, `recurrence.ts`: Public Digital Road Passport (`GET /api/sites/:id/passport`) redacting user PII/private photos/documents, repair warranty & supporting document API (`PATCH /api/repairs/:id/warranty`, `POST /api/repairs/:id/documents`, access-checked `GET /api/documents/:id`) with advisory `"Potential warranty review required."` alerts inside warranty windows, configurable `7`/`30`/`90`/`CUSTOM` follow-up inspections (`GET /api/inspections`), separate extended citizen feedback (`POST /api/cases/:id/citizen-feedback`), and the role-scoped `GET /api/accountability/queue`.
  - `pdf-report.ts` & `phase8.ts`: Branded PDF generators (`GET /api/sites/:id/report.pdf` public redacted dossier, `GET /api/cases/:id/report.pdf` access-checked dossier with authorized photos & Passport QR using `pdfkit` + `qrcode`, `Asia/Kolkata` dates, `INR` formatting, and `Page X of Y` footers), categorized Notification Centre (`GET /api/notifications/centre`, `POST /api/notifications/:id/read`), role-scoped Advanced Search (`GET /api/search`), PII-free Public Tracking (`GET /api/track`), and repeatable dev-only Guided Demo (`GET/POST /api/demo/story`).
- **Frontend (`apps/web/src`):**
  - **Design System & Micro-interactions:** `Toast.tsx` (`ToastProvider`, `useToast`), `Common.tsx` (`DashboardSkeleton`, `HistorySkeleton`, `ListSkeleton`), `Shell.tsx` (Framer Motion route transition respecting `MotionConfig reducedMotion="user"`), `styles.css` / `forms.css` / `shell.css` (`#2563EB`, `#0F172A`, `#F8FAFC`, `#16A34A`, `#F59E0B`, `#DC2626`, Inter Variable, focus outlines, Recharts & `.panel` overflow safety), `dialog.tsx` / `menu.tsx` pop animations, `StatusChart.tsx` reduced-motion guards, and `FilterBar.tsx` flex-wrap alignment.
  - **Flagship Pages:** `Home.tsx` (interactive 4-step lifecycle, Digital Road Passport showcase, 18-day recurrence explanation, 6 platform cards, FAQ, `#0F172A` civic footer), `Dashboard.tsx` + `DashboardMap.tsx` (4 primary KPIs + 3 secondary metrics, embedded Leaflet corridor map with mode tabs & offline fallback, Recurrence alerts, Priority queue, balanced 2-column charts), `History.tsx` (5-stage color-coded repair timeline + integrated `PhotoCompare` / 3-stage cycle ledger comparison), `Track.tsx`, `NotificationsPage.tsx`, `DemoGuide.tsx`, `Passport.tsx`, `Inspections.tsx`, `Accountability.tsx`, `Cases.tsx`, `Analytics.tsx`, and `lib/i18n.tsx` (Hindi & English).

---

## 3. Verified Commands & Windows 11 Environment Notes

- **Setup:** `npm run setup` — installs `.venv` cleanly on Windows 11 (Python 3.15.1 binary wheels) and builds workspaces.
- **Build:** `npm run build` — passes cleanly (`@roadwatch/contracts`, `@roadwatch/api`, `@roadwatch/web`, Prisma `7.8.0`).
- **Tests:** `npm test` — **15/15** `@roadwatch/api` Node/PostgreSQL tests (`--test-concurrency=2`, `124.9s`) AND **8/8** Python Vision tests (`2.015s`) pass.
- **E2E Browser Tests:** `npm run test:e2e` — **18/18** Playwright Chromium tests (`5.7m`) pass (`auth`, `phase-one`, `phase-three`, `phase-four`, `phase-five`, `phase-six`, `phase-seven`, `phase-eight`, `phase-nine`, `phase-ten`) with live FastAPI OpenCV active on port `8200`.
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

Phases 0–10 are verified, tested end-to-end across **15/15** API tests, **8/8** Python Vision tests, and **18/18** Playwright E2E specs, documented in [FINAL_HANDOVER.md](FINAL_HANDOVER.md), and committed/pushed on `main` for GPT Codex final refinement. **Do not deploy publicly yet.**
