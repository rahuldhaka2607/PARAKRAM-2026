# RoadWatch AI — Final Engineering Handover (`FINAL_HANDOVER.md`)

**Project:** RoadWatch AI — *Every Repair Has a History.*  
**Phase Status:** Phases 0–10 Complete (Full QA Integration Review & Return to GPT Codex)  
**Handover Date:** 23 December 2026 (IST)  
**Repository:** `https://github.com/rahuldhaka2607/PARAKRAM-2026` (Branch `main`)

---

## 1. Complete Technology Stack

| Layer | Technology & Installed Versions |
| --- | --- |
| **Runtime & Tooling** | Node.js `v26.15.1` (`engines >= 24.5`), npm `11.21.3` workspaces, TypeScript `~5.9.3`, `tsx` `^4.21.0`, `dotenv` `^17.2.3`, Prettier `^3.7.4` |
| **Frontend (`@roadwatch/web`)** | React `19.2.3`, Vite `^7.3.0`, Tailwind CSS `^4.1.18`, `@tailwindcss/vite` `^4.1.18`, `@fontsource-variable/inter` `^5.2.8`, React Router `^7.11.0`, TanStack Query `^5.90.12`, Radix UI (`@radix-ui/react-dialog` `^1.1.15`, `@radix-ui/react-dropdown-menu` `^2.1.16`, `@radix-ui/react-slot` `^1.2.4`), `class-variance-authority` `^0.7.1`, `clsx`, `tailwind-merge`, Lucide React `^0.562.0`, Framer Motion `^12.23.26`, Leaflet `^1.9.4` + OpenStreetMap tiles, Recharts `^3.6.0`, `qrcode` `^1.5.4` |
| **Backend (`@roadwatch/api`)** | Express `^5.2.1`, Prisma ORM & `@prisma/client` / `@prisma/adapter-pg` `7.8.0`, `@prisma/schema-engine-wasm` `7.8.0-6.3c6e192761c0362d496ed980de936e2f3cebcd3a`, PostgreSQL `17` (`embedded-postgres` `17.12.0-beta.19`, `pg` `^8.16.3`), Zod `4.3.6`, JWT (`jsonwebtoken` `^9.0.3`), `cookie` `^1.1.1`, `bcrypt` `^6.0.0`, `express-rate-limit` `^8.7.6`, `multer` `^2.5.0`, `sharp` `^0.34.5`, `pdfkit` `^0.21.0` |
| **Shared Contracts (`@roadwatch/contracts`)** | Shared Zod `4.3.6` schemas & inferred TypeScript domain types compiled to ESM (`dist/`) |
| **Vision Service (`services/vision`)** | Python `3.15.1` (`.venv`, compatible with `3.12–3.15` binary wheels), FastAPI `0.116.2`, Uvicorn `0.35.0`, `opencv-python-headless` `>=4.11,<6` (`5.1.0` verified), `numpy` `>=2.2.6,<3`, `httpx` `0.28.1`, `python-multipart` `>=0.0.9` |
| **Testing** | Node native test runner (`node --test` via `tsx --test --test-concurrency=2`), Python `unittest` (`services/vision/test_*.py`), Playwright `^1.57.0` (`playwright test` using Chrome/Edge fallback on Windows or Chromium) |

---

## 2. Architecture

```mermaid
flowchart LR
  Web["React 19 + Vite (:3000 /api proxy)"] -->|"/api/*"| API["Express 5 + Zod (:4100)"]
  Web -->|"Tiles (with offline fallback)"| Tiles["OpenStreetMap"]
  API -->|"Prisma ORM + Adapter PG"| DB[("PostgreSQL 17 (:55432 or DATABASE_URL)")]
  API -->|"Re-encoded JPEGs + PDF/img docs"| Files[("Private storage (.local/uploads)")]
  API -->|"Multipart HTTP + VISION_TIMEOUT_MS"| Vision["FastAPI + OpenCV (:8100)"]
```

- **Dataset Isolation (`live` vs `demo`):** Every top-level entity, foreign key, file route, hash/perceptual reuse check, analytic aggregate, and notification is partitioned by `dataset` (`live` | `demo`). Production (`NODE_ENV=production`) strictly rejects `DATASET=demo` at configuration validation, login, seeding, and `/api/demo/story`.
- **Security & Privacy Boundaries:**
  - Authentication issues 7-day HS256 JWTs in `HttpOnly`, `SameSite=Lax` cookies (`__Host-roadwatch` + `Secure` in production) referencing revocable PostgreSQL `Session` records.
  - Access checks (`visibleCases(user)`) guard `/api/cases`, `/api/images/:id`, `/api/documents/:id`, `/api/cases/:id/report.pdf`, and mutation endpoints.
  - Public routes (`/api/sites/:id/passport`, `/api/sites/:id/report.pdf`, `/api/track`) omit reporter PII, emails, raw private photos, and internal repair documents.
  - Uploaded images are re-encoded via `sharp` into stripped JPEGs saved outside `public/` under opaque storage keys; CSV exports neutralize formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
- **Time & Number Formatting:** Timestamps store in UTC (`Timestamptz`) and format cleanly in `Asia/Kolkata` (`IST`) using `en-IN` grouping and `₹` / `INR`.

---

## 3. Folder Structure

```text
PARAKRAM-2026/
├── AGENTS.md                        Permanent agent & engineering guardrails
├── PROGRESS.md                      Chronological phase checklist & verification log
├── HANDOFF.md                       Engineering handoff summary
├── PROJECT_AUDIT.md                 Phase 2 transfer audit report
├── FINAL_HANDOVER.md                Complete Phases 0–10 release handover for GPT Codex
├── README.md                        Local setup, demo roles & troubleshooting guide
├── .env.example                     Safe environment variable template (no secrets)
├── compose.yaml                     Optional Docker PostgreSQL 17 service
├── package.json                     Root workspaces & lifecycle scripts
├── playwright.config.ts             Playwright Chromium/Chrome/Edge config (port 3100/4200/8200/55434)
├── docs/
│   ├── ARCHITECTURE.md              System boundaries, schema summary, recurrence rules & routes
│   └── IMPLEMENTATION_PLAN.md       Initial hackathon build outline
├── packages/contracts/src/
│   └── index.ts                     Shared Zod schemas, enums & TypeScript DTOs
├── apps/api/
│   ├── prisma/
│   │   ├── schema.prisma            PostgreSQL schema (14 models, 10 enums)
│   │   └── migrations/              8 sequential non-destructive migrations
│   ├── src/
│   │   ├── app.ts                   Express setup, helmet/origin checks, health, dashboard, sites, CSV
│   │   ├── auth.ts                  JWT cookies, sessions, register/login/logout/profile, visibleCases
│   │   ├── config.ts                Zod env validation & production/threshold guards
│   │   ├── http.ts                  Problem errors & structured error middleware
│   │   ├── index.ts                 Graceful API entrypoint
│   │   ├── seed.ts                  Idempotent demo seeding & admin bootstrap CLI (blocked in prod)
│   │   ├── cases.ts                 Nearby 25 m matching, reports, support, repairs, actions, search
│   │   ├── recurrence.ts            Repair-cycle recurrence math, priority bands & warranty notices
│   │   ├── analytics.ts             Shared filter clauses, site summaries & dashboard queries
│   │   ├── health-risk.ts           Transparent prototype Road Health Score (0–100) & Inspection Risk
│   │   ├── analytics-advanced.ts    Overview, monthly trends, expenditures, contractor scorecard & CSV
│   │   ├── accountability.ts        Warranty updates, doc uploads/downloads, /inspections, feedback, queue
│   │   ├── evidence.ts              Photo ingestion, SHA-256/dHash reuse checks, comparison & preview
│   │   ├── vision.ts                FastAPI HTTP client with VISION_TIMEOUT_MS graceful degradation
│   │   ├── pdf-report.ts            Branded PDF dossier generator (pdfkit + QR passport codes)
│   │   └── phase8.ts                Notification Centre, Public /track, Advanced /search, /demo/story
│   └── test/                        8 Node/PostgreSQL integration & unit test files (15 test cases)
├── apps/web/
│   ├── public/                      Original road assets (city.webp, lifecycle.webp, road.svg)
│   └── src/
│       ├── main.tsx, styles.css, forms.css
│       ├── lib/                     session.tsx, queries.ts, filters.ts, i18n.tsx, navigation.ts, theme.tsx, utils.ts
│       ├── components/              Brand.tsx, Common.tsx, DashboardMap.tsx, FilterBar.tsx, Forms.tsx,
│       │                            HealthAndRiskCard.tsx, ImageQualityBadge.tsx, Notifications.tsx,
│       │                            PassportPanel.tsx, PhotoCompare.tsx, QrCodeBox.tsx, RecurrenceAlert.tsx,
│       │                            Shell.tsx, Toast.tsx, ui/ (button, dialog, menu)
│       └── pages/                   Home, Dashboard, MapPage, Report, Cases, History, Passport, Track,
│                                    Inspections, Accountability, Analytics, Admin, NotificationsPage,
│                                    DemoGuide, Settings, Profile, Auth, StatusChart
├── services/vision/
│   ├── requirements.txt             Python 3.12–3.15 OpenCV/FastAPI dependencies
│   ├── app/                         main.py, analysis.py, comparison.py, detector.py
│   └── test_health.py, test_analysis.py
├── scripts/                         setup.mjs, dev.mjs, database.mjs, migrate.mjs, generate.mjs, venv.mjs, vision-tests.mjs
└── tests/e2e/                       10 Playwright spec files (18 tests covering Phases 1–10)
```

---

## 4. Database Models

Defined in [apps/api/prisma/schema.prisma](file:///c:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/api/prisma/schema.prisma) across **8 applied non-destructive migrations** (`20261101000000_foundation` through `20261222050000_phase8_notifications`):

- **Enums (13):** `Dataset`, `Origin`, `ReportStatus`, `Role`, `WorkStatus`, `RecurrenceStatus`, `Severity`, `NotificationCategory`, `ClaimStatus`, `Decision`, `CitizenFeedbackOutcome`, `ImageAnalysisStatus`, `ReuseReviewStatus`.
- **Models (14):**
  1. `User`: Normalized email, bcrypt `passwordHash`, `role`, `dataset`, `origin`, `city`, `active`.
  2. `Session`: Dataset-scoped revocable JWT sessions (`expiresAt`, `revokedAt`).
  3. `RoadSegment` (`@@map("Site")`): Permanent road identity, `city`, `road`, `landmark`, `direction`, WGS84 coordinates, `origin`, `dataset`.
  4. `Contractor`: Municipal contractor directory scoped per `(dataset, name, city)`.
  5. `Defect`: Complaint unit linked to `RoadSegment`, assigned `officerId` & `contractorId`, `category`, `severity`, `status`.
  6. `Report`: Reporter observation (`requestId` idempotency), coordinates/accuracy/direction, `possibleRecurrence`, `recurrenceStatus`, `linkedRepairId`, `duplicateOfId`, `predictedCategory`, `manualCategoryOverride`, `reviewNotes`.
  7. `ReportSupport`: Citizen corroboration (`@@unique([reportId, userId])`) preventing duplicate support inflation.
  8. `Repair`: Repair completion claim (`startedAt`, `completedAt`, `notes`, `expenditureInr`, `contractRef`, `warrantyMonths`, `warrantyStartsAt`, `warrantyExpiresAt`, `status`).
  9. `Inspection`: Scheduled/completed visits with `intervalDays` (`7`/`30`/`90`), `inspectionKind`, `notes`, `findings`.
  10. `Verification`: Unique per `(repairId, reviewerId)`, capturing official inspector decisions as well as separate `citizenOutcome` (`VISIBLE_IMPROVEMENT`, `DAMAGE_REMAINS`, `DAMAGE_RETURNED`), `requestedReinspection`, and optional follow-up `evidenceImageId`.
  11. `RepairDocument`: Access-checked PDF/image supporting contract/warranty/invoice files (`docType`, `storageKey`).
  12. `Image`: Private stored JPEGs (`sha256`, `originalSha256`, `dhash`, OpenCV blur/brightness/contrast/exposure ratios, `usable`, `qualityStatus`, `recommendations`, `analysisStatus`, optional detector metadata, human-reviewed `reuseReviewStatus`).
  13. `Notification`: Alerts scoped by `NotificationCategory` and `actionUrl` with read timestamps.
  14. `ActivityLog`: Immutable audit log for logins, profiles, assignments, repairs, verifications, warranty edits, reuse reviews, and guided demo state.

---

## 5. API Endpoint Inventory

### Express API (`/api`, port `4100`)

| Group | Method & Path | Access | Behaviour |
| --- | --- | --- | --- |
| **Health & Public Core** | `GET /api/health` | Public | DB, Vision capabilities (`opencv`, `detectorLoaded`), storage & active `dataset` |
| | `GET /api/dashboard` | Public / Staff filtered | Reconciled KPIs, priority queue, city distribution, IST monthly trends, recent activity |
| | `GET /api/sites`, `GET /api/sites/nearby` | Public / Session | Filtered corridor pins + Haversine (`25 m`) multi-factor duplicate/history matching |
| | `GET /api/sites/:id/history`, `GET /api/sites/:id/passport` | Public (scoped) | Permanent road identity, cycles, recurrence alerts, timeline, health/risk, Passport |
| | `GET /api/sites/:id/report.pdf` | Public (PII-redacted) | Branded PDF road passport dossier with QR code & `Page X of Y` footer |
| | `GET /api/track` | Public (PII-redacted) | Sanitized complaint progress lookup (`RW-CASE-...`, `RW-...`, road/city) |
| **Analytics & Exports** | `GET /api/analytics/overview` | Public (contractor hidden unauth) | Full analytics overview (contractors shown only to authenticated staff) |
| | `GET /api/analytics/export.csv` | Public / Staff | Formula-escaped CSV exports (`roads`, `risk`, `expenditure`, staff-only `contractors`) |
| **Auth & Profile** | `POST /api/auth/register`, `POST /api/auth/login` | Public (rate-limited) | Citizen signup, credential check, HttpOnly JWT cookie + `Session` creation |
| | `GET /api/auth/session`, `GET /api/auth/me` | Optional / Auth | Current session user check (`null` or `User`) |
| | `PATCH /api/auth/profile`, `POST /api/auth/logout` | Auth | Update name/city, revoke session & clear cookie |
| **Notifications & Search** | `GET /api/notifications`, `POST /api/notifications/read` | Auth | List account notifications / mark all read |
| | `GET /api/notifications/centre`, `POST /api/notifications/:id/read` | Auth | Categorized notifications + follow-up/warranty reminders / mark single read |
| | `GET /api/search` | Auth (role-scoped) | Search visible complaints by ID, Road ID, road, city, landmark, contractor, status |
| **Complaints, Evidence & Work** | `POST /api/reports`, `POST /api/reports/:id/support` | Citizen | Create report / add evidence / separate defect, or support existing observation |
| | `POST /api/reports/:id/review` | Inspector | Triage possible recurrence (`CONFIRM_RECURRENCE`, `UNRELATED`, `REJECT`, `MARK_DUPLICATE`) |
| | `GET /api/cases`, `GET /api/cases/:id/report.pdf` | Auth (`visibleCases`) | Role-scoped work queue & access-checked PDF dossier with authorized photos & QR |
| | `POST /api/cases/:id/repairs`, `POST /api/cases/:id/actions` | Officer / Inspector / Admin / Citizen | Completion upload + INR cost/warranty, contractor/officer assign, inspect, verify, severity |
| | `POST /api/cases/:id/citizen-feedback` | Citizen (case participant) | Post-repair feedback (`VISIBLE_IMPROVEMENT` / `DAMAGE_REMAINS` / `DAMAGE_RETURNED`, photo, reinspection) |
| **Warranty, Docs & Queue** | `PATCH /api/repairs/:id/warranty`, `POST /api/repairs/:id/documents` | Officer (assigned) / Admin | Edit contract/warranty/expenditure, upload PDF/image docs (`<= 5 MB`) |
| | `GET /api/documents/:id` | Auth (case-scoped) | Download supporting repair document |
| | `GET /api/inspections`, `GET /api/accountability/queue` | Staff | Scheduled `Overdue`/`Upcoming`/`Completed` visits & unified accountability queue |
| **Images & Vision** | `POST /api/images/preview`, `GET /api/images/:id` | Auth | Pre-submit quality/reuse check; access-controlled JPEG retrieval |
| | `POST /api/images/:id/analyze`, `POST /api/images/:id/reuse-review` | Auth / Staff | Re-run OpenCV analysis on stored photo; confirm/dismiss flagged reuse |
| | `POST /api/cases/:id/compare` | Auth (case-scoped) | Align two case photos geometrically via FastAPI `/compare` |
| **Admin** | `GET /api/admin/users`, `PATCH /api/admin/users/:id` | Admin | Manage user roles & active status (revokes affected sessions) |
| | `POST /api/admin/contractors`, `PATCH /api/admin/contractors/:id`, `GET /api/admin/analytics` | Admin | Manage contractor firms & read full contractor analytics scorecard |
| **Demo Mode (Dev Only)** | `GET /api/demo/story`, `POST /api/demo/story` | Dev + `DATASET=demo` only | Advance/reset isolated 7-step 18-day synthetic demonstration scenario (`403` otherwise) |

### Vision Service (FastAPI, port `8100` dev / `8200` E2E)

- `GET /health` — Service readiness, OpenCV version (`5.1.0`), feature flags, and `detector_loaded` / model metadata.
- `POST /analyze` — Decoded resolution, Laplacian blur variance, mean brightness, std-dev contrast, over/underexposure ratios, `usable` + human recommendations, `dhash`, `sha256`, and optional ONNX detections (no fabricated guesses when unloaded).
- `POST /compare` — ORB + BFMatcher + RANSAC homography alignment returning alignment confidence, masked difference highlight JPEG (Base64 data URL), or honest limitation message when viewpoints/lighting mismatch.

---

## 6. Completed Features

- **Core Architecture & Auth:** Dataset separation (`live` vs `demo`), PostgreSQL 17 persistence, registration, bcrypt/JWT sessions across restarts, RBAC across 4 roles (`CITIZEN`, `MUNICIPAL_OFFICER`, `INSPECTOR`, `ADMINISTRATOR`), admin user/contractor management, and rate limiting.
- **Road Repair Memory & Recurrence Engine:** Persistent `RoadSegment` IDs, multi-factor 25 m duplicate detection (**Support Existing Report**, **Add Additional Evidence**, **Report Different Damage**), chronological repair cycles (`floor((observedAt - completedAt)/86400000)`), 4 inspection priority bands (`0–30d`, `31–90d`, `91–180d`, `>180d`), recurrence alerts, concurrency-safe reviews, and the verified Indiranagar 18-day rule.
- **Interactive GIS & Dashboards:** Full-page & Dashboard-embedded Leaflet maps with OpenStreetMap tiles, 5 visualization modes, clustering, draggable coordinate picker, granted/denied GPS handling, tile-offline accessible site fallback, clickable primary/secondary KPIs, Priority Inspection Queue, and Recharts distributions.
- **OpenCV Image Pipeline:** Blur/brightness/contrast/exposure quality gates, exact SHA-256 + Hamming-distance dHash perceptual reuse detection + human review, interactive slider/side-by-side/ORB-aligned before-after photo comparison with zoom/pan/full-screen, and graceful fallback when Vision is offline or times out.
- **Explainable Road Health, Risk & Cost Accountability:** Configurable 5-factor prototype Road Health Score (`30/25/20/15/10`), deterministic 6-factor Inspection Risk, INR expenditure tracking (`repeatedRepairExpenditureInr`, `recurrenceAssociatedExpenditureInr`), Contractor Scorecard (guarding `< 2` cycles), formula-safe CSV exports, Digital Road Passports (`/roads/:id` + QR + redacted PII), repair warranties & `"Potential warranty review required."` alerts, `7/30/90`/custom follow-ups, separated citizen post-repair feedback, and `/accountability`.
- **Citizen/Admin Productivity & Bilingual UX:** Branded downloadable PDF reports (`RoadWatch AI`, IST dates, `INR`, Passport QR, pagination), English / हिन्दी (`EN`/`हिन्दी`) switcher with persisted preference, categorized Notification Centre, Advanced Search, PII-free `/track`, repeatable 7-step dev-only `/demo`, smooth micro-interactions (`ToastProvider`, skeletons, reduced-motion route/modal/chart transitions), and verified 6-viewport (`1920x1080`–`360x800`) Light/Dark responsiveness.

---

## 7. Partially Completed Features

1. **Pretrained Road-Damage Detector Model Weights:** The FastAPI detector pipeline (`services/vision/app/detector.py`) supports loading a verified ONNX model + metadata manifest (`VISION_MODEL_PATH`, `VISION_MODEL_MANIFEST`), but **no trained weights are bundled in Git**. By design, `/health` reports `detectorLoaded: false` and the UI displays `"Detection unavailable"` while preserving full manual classification and quality measurement.
2. **External Production Cloud Object Storage:** Binary evidence/documents currently store on local filesystem (`UPLOAD_DIR=.local/uploads`). Production deployment guides reference external cloud object storage (e.g., Cloudinary / S3), which is not yet implemented as a storage adapter.
3. **Partial Hindi Translation Coverage on Deep Technical Sub-Panels:** Navigation, forms, buttons, validation alerts, status/severity badges, dashboard labels, tracking, guided demo, and notifications translate cleanly; deeper Phase 6/7 factor-by-factor breakdown descriptions in `HealthAndRiskCard.tsx`, `Analytics.tsx`, and `Accountability.tsx` remain in English.
4. **Live OpenStreetMap Tile Reachability Dependent on Network:** Online raster tiles rely on public `tile.openstreetmap.org`; offline/blocked environments intentionally switch to the accessible Road Sites fallback list.

---

## 8. Known Bugs & Technical Debt

1. **`trust proxy` Not Configured for Production Reverse Proxies ([app.ts](file:///c:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/api/src/app.ts)):** When hosted behind Nginx/ALB/Cloudflare, `app.set('trust proxy', 1)` should be configured so `express-rate-limit` (`auth.ts`) keys per client IP instead of the proxy IP.
2. **Stale Uncompleted Seed Inspection on Closed Demo Corridor (`Indirapuram Main Road`, `seed.ts`):** `Indirapuram Main Road` (`REPAIRED`) retains an uncompleted past scheduled inspection in the demo dataset (leaving `1 day overdue` visible intentionally for Phase 6/7/9 overdue inspection testing).
3. **Admin User Row Local `role` Select Desync ([Admin.tsx](file:///c:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/web/src/pages/Admin.tsx)):** Changing a user row's dropdown to another role and receiving a `409` ("Reassign open complaints first") leaves the local select state visually altered until page refresh.
4. **Windows E2E Temp Directory Cleanup (`.local/e2e-*`):** Playwright's process termination on Windows can leave `.local/e2e-*` temp Postgres folders after interrupted runs; cleanup before runs removes them safely without touching `.local/pg17`.
5. **Prisma WebAssembly Engine Warning:** `@prisma/schema-engine-wasm` emits Node `ExperimentalWarning: Importing WebAssembly module instances` on migrations/startup in Node `24+`/`26`.

---

## 9. AI & Computer Vision Model Information

- **Engine:** OpenCV (`5.1.0` CPU via `opencv-python-headless`) running inside FastAPI (`services/vision/app/`).
- **Deterministic Measurements (`analysis.py`, always active):** Resolution (`width x height`), Laplacian variance sharpness/blur score, grayscale mean brightness, standard-deviation contrast, bright/dark clipped pixel ratios, exact `sha256`, and 64-bit gradient `dhash`.
- **Geometric Photo Comparison (`comparison.py`, always active):** ORB keypoint detection, BFMatcher Hamming matching + ratio test, RANSAC homography alignment, overlap & alignment quality score, and aligned visual diff highlight. Explains perspective/lighting mismatches honestly without making engineering, depth, or fraud claims.
- **Optional Neural Detector (`detector.py`, `detector_loaded: false` by default):** Expects an ONNX YOLO model configured via `VISION_MODEL_PATH` plus a sibling JSON manifest containing `name`, `source`, `licence`, `classes`, `version`, and `inferenceRequirements` (CPU `cv2.dnn`). Mapped categories support `Pothole`, `Surface cracking`, `Waterlogging`, and `Broken edge`. Never fabricates predictions or boxes when absent.

---

## 10. Environment Variable Names

See [.env.example](file:///c:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/.env.example) for template structure (keep actual secrets strictly in untracked local `.env` or deployment secret managers — **never commit values**):

- **Core Services & Storage:** `DATABASE_URL`, `DATABASE_PORT`, `DATASET` (`live` | `demo`), `API_PORT`, `VISION_PORT`, `VISION_TIMEOUT_MS`, `WEB_PORT`, `UPLOAD_DIR`, `NODE_ENV` (`development` | `test` | `production`), `APP_ORIGIN`
- **Security & Bootstrap Credentials (Private):** `JWT_SECRET` (>= 32 chars in production), `DEMO_PASSWORD`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `POSTGRES_PASSWORD`
- **Prototype Thresholds & Health Weights:** `NEARBY_RADIUS_M`, `VERY_EARLY_DAYS`, `EARLY_DAYS`, `MODERATE_DAYS`, `HEALTH_WEIGHT_SEVERITY`, `HEALTH_WEIGHT_RECURRENCE`, `HEALTH_WEIGHT_DELAY`, `HEALTH_WEIGHT_DENSITY`, `HEALTH_WEIGHT_INSPECTION` (weights must sum to `100`; threshold days must strictly increase)
- **Optional Vision & Testing Overrides:** `VISION_MODEL_PATH`, `VISION_MODEL_MANIFEST`, `CHROMIUM_PATH`, `ROADWATCH_TEST_PASSWORD` (E2E test password injected in `playwright.config.ts`)

---

## 11. Installation Instructions

Prerequisites: **Node.js >= 24.5** (tested on `v26.15.1`), **npm**, and **Python >= 3.12** (tested on `3.15.1` via prebuilt wheels in `services/vision/requirements.txt`). No global PostgreSQL server is required (uses embedded PostgreSQL 17 locally or optional Docker Compose).

```sh
git clone https://github.com/rahuldhaka2607/PARAKRAM-2026.git
cd PARAKRAM-2026
npm ci
npm run setup
```

---

## 12. Development & Verification Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start embedded PostgreSQL (`55432`), FastAPI Vision (`8100`), Express API (`4100`), and Vite (`3000`) on selected dataset (`live` default) |
| `npm run dev:demo` | Seed synthetic demo dataset (if empty/changed) and start all services on `http://localhost:3000/` |
| `npm run db:seed` | Apply idempotent demo seed with `DATASET=demo` (when local server is stopped) |
| `npm run admin:create` | Create initial `live` administrator from private `ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars |
| `npm run generate` | Generate Prisma Client (`apps/api/src/generated`) |
| `npm run build` | Prisma generate + `@roadwatch/contracts` & `@roadwatch/api` TypeScript builds + `@roadwatch/web` Vite production bundle |
| `npm test` | Run `@roadwatch/api` isolated PostgreSQL test suites + Python Vision unit tests |
| `npm run test:e2e` | Run Playwright E2E suite on isolated test ports (`3100`/`4200`/`8200`/`55434`) |

---

## 13. Demo Account Setup

On first `npm run dev:demo`, `scripts/dev.mjs` reads `DEMO_PASSWORD` from private environment or generates a random development password stored locally in untracked `.local/demo-password`. Demo emails are strictly restricted to `@roadwatch.test` and rejected in production (`NODE_ENV=production`).

| Role | Demo Email | Core Actions Available |
| --- | --- | --- |
| Citizen | `citizen@roadwatch.test` | Submit GPS/manual damage reports + photos, support/add evidence to nearby cases, verify repaired roads & request reinspection |
| Municipal Officer | `officer@roadwatch.test` | Assign active contractors, record site review, update severity, record INR/warranty/docs, schedule follow-ups, upload repair evidence |
| Inspector | `inspector@roadwatch.test` | Confirm/reject/mark duplicate possible recurrences, record inspection findings, approve or reject (`Rework needed`) repair claims, review image reuse flags |
| Administrator | `admin@roadwatch.test` | Reassign officers, manage users (roles & active status) and contractor firms, view full Recurrence & Contractor Analytics + CSV/PDF reports |

---

## 14. Latest Verified Test & Build Results (Phase 10 Release Check)

Executed on Windows 11 (`Node v26.15.1`, `Python 3.15.1`, `.local/pg17` & isolated test clusters):

- **`npm run build`:** **PASSED (`exit code 0`, `23.60s` Vite bundle)** — Prisma Client `7.8.0` generated cleanly; zero `tsc` errors across `@roadwatch/contracts`, `@roadwatch/api`, and `@roadwatch/web`.
- **`npm test`:** **PASSED (`exit code 0`)**
  - **`@roadwatch/api` (`tsx --test --test-concurrency=2`):** **15/15 passing** (`145.9s`, zero failures/skips) across `auth.test.ts`, `foundation.test.ts`, `recurrence.test.ts`, `dashboard-map.test.ts`, `vision-integration.test.ts`, `phase6-analytics.test.ts`, `phase7-accountability.test.ts`, and `phase8-features.test.ts`.
  - **`services/vision` (`scripts/vision-tests.mjs`):** **8/8 passing** (`1.497s`, `test_health.py` + `test_analysis.py`).
- **`npm run test:e2e`:** **PASSED (`exit code 0`, `18/18` Playwright specs in `5.7m`)** — covering `auth.spec.ts` (`3`), `phase-one.spec.ts` (`6`), `phase-three.spec.ts` (`1`), `phase-four.spec.ts` (`2`), `phase-five.spec.ts` (`1`), `phase-six.spec.ts` (`1`), `phase-seven.spec.ts` (`1`), `phase-eight.spec.ts` (`1`), `phase-nine.spec.ts` (`1` including 6-viewport Light/Dark audit), and `phase-ten.spec.ts` (`1` covering granted GPS, missing/invalid inputs, repair `REJECT` rework resubmission, admin officer assignment, and Hindi+Dark reload persistence).
- **Live Server Restart & Persistence Verification (`npm run dev:demo` Cycle 1 -> Stop -> Cycle 2 Restart):** Verified identical PostgreSQL counts (`reports=6`, `totalDefects=6`, `verified=2`, `totalRoads=6`, `exp=390000`, `/api/track` `6` items, `/api/sites/:id/report.pdf` `8928` bytes, `/api/demo/story` `7` steps, `/api/health` all `true`) across full process shutdown and cold restart.

---

## 15. Remaining Deployment Requirements

1. **Managed PostgreSQL 17:** Provision managed PostgreSQL 17, set strong `DATABASE_URL` in server environment, and run non-destructive migrations via Prisma (`npx prisma migrate deploy` inside `apps/api`).
2. **HTTPS Reverse Proxy & Origin Settings:** Serve Web static build (`apps/web/dist`) and Express API (`apps/api/dist`) behind a single HTTPS domain (`APP_ORIGIN=https://<your-domain>` without trailing slash), set `NODE_ENV=production`, `DATASET=live`, strong >= 32-char `JWT_SECRET`, and configure `app.set('trust proxy', 1)` if behind a proxy so `__Host-roadwatch` `Secure` cookies and rate limiters operate properly.
3. **Persistent Media & Vision Runtime:** Mount durable volume for `UPLOAD_DIR` (or swap `evidence.ts`/`accountability.ts` storage adapter to cloud object storage) and deploy `services/vision` behind internal loopback/VPC networking (`VISION_PORT`).
4. **Optional Model Attachment:** If enabling neural damage bounding boxes, attach verified ONNX weights + `.json` manifest (`VISION_MODEL_PATH`, `VISION_MODEL_MANIFEST`).

---

## 16. Recommended Improvements for GPT Codex Final Refinement

1. Set `app.set('trust proxy', 1)` conditionally in production in [app.ts](file:///c:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/api/src/app.ts).
2. Add a cloud object storage adapter option (e.g., S3/Cloudinary) alongside local disk storage in [evidence.ts](file:///c:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/api/src/evidence.ts).
3. Complete Hindi translation keys for remaining deep analytics sub-clauses in [HealthAndRiskCard.tsx](file:///c:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/web/src/components/HealthAndRiskCard.tsx) and [Analytics.tsx](file:///c:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/web/src/pages/Analytics.tsx).
4. Add Playwright `globalTeardown` to prune orphaned Windows `.local/e2e-*` directories automatically on E2E exit.
5. Add ESLint + Vitest unit tests for pure UI formatting helpers if expanding frontend test coverage beyond Playwright E2E.

---

## 17. Latest Git Commit Information

- **Repository:** `https://github.com/rahuldhaka2607/PARAKRAM-2026` (`branch: main`)
- **Latest Verified Phase Commit Prior to Phase 10 Final Commit:**
  - `4205e765b1ff87b1382c81df368f207a6ce0a9cf` — *Phase 9: Production UI/UX redesign, interactive lifecycle, dashboard map, 5-stage history timeline, micro-interactions and 6-viewport verification*
- **Recent Phase History on `main`:**
  - `92059ad` Phases 0 & 1 (`foundation`, guest workspace)
  - `e496ec3` Phase 2 (auth, PostgreSQL persistence, role workflows)
  - `122f00d` & `36f5bfe` Phase 3 (repair memory, duplicates, timeline, recurrence engine)
  - `4a86cb0` Phase 4 (Leaflet map visualization modes & synced dashboard)
  - `cf644c0` Phase 5 (OpenCV quality, alignment comparison, optional ONNX detector, reuse review)
  - `f9e5852` Phase 6 (Road Health Score, Inspection Risk, Contractor scorecard & Recharts)
  - `fa34016` Phase 7 (Digital Road Passports, warranties, follow-ups & Accountability Dashboard)
  - `581976d` Phase 8 (PDF reports, Hindi/English i18n, Notification Centre, search, `/track`, `/demo`)
  - `4205e76` Phase 9 (SaaS/GIS visual redesign, micro-interactions & 6-viewport verification)
  - *Phase 10 commit follows immediately on `main` adding `FINAL_HANDOVER.md`, `tests/e2e/phase-ten.spec.ts`, `.env.example`, and documentation reconciliation.*
