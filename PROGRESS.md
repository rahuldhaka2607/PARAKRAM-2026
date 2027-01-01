# RoadWatch AI development checklist

**Status** · Phase 12 deployed [66a25a7](https://github.com/rahuldhaka2607/PARAKRAM-2026/commit/66a25a7564246617edeb7fbc0aff65cd7a90bdd2) on Render Free with Neon Free. [RoadWatch AI](https://roadwatch-ai-8kif.onrender.com) · [API health](https://roadwatch-ai-8kif.onrender.com/api/health) · [Verification and operations](DEPLOYMENT.md).

## Completed

### Hackathon demo · isolated deployment

- [x] Linked 100 synthetic complaints, 40 sites, 15 firms, 10 inspectors, five departments, 50 repairs, 20 confirmed repeat defects, 15 active warranty cases and 10 escalations. Added generated evidence and a firm-scoped contractor account.
- [x] Built the app and passed nine targeted API tests. Tested role access, aggregate counts, exports, restart, and desktop and mobile Chromium layouts with disposable PostgreSQL. See [presentation and access instructions](HACKATHON.md).
- [x] [Hosted demo](https://roadwatch-hackathon.onrender.com/dashboard) · Render Free reported `08cee71` live after gated and public startup checks against the separate Neon database. Production remained at `66a25a7`. External HTTPS was blocked from this workspace. No APK was present for installation testing.

### Original project setup

- [x] Capture the permanent project instructions in [AGENTS.md](AGENTS.md).
- [x] Allocate the [12-hour implementation plan](docs/IMPLEMENTATION_PLAN.md) and outline a three-minute demo.
- [x] Document the [architecture and folder structure](docs/ARCHITECTURE.md), including the location, recurrence, inspection and image analysis rules.
- [x] Create empty project directories and this checklist.

### Phase 1 · Foundation and guest workspace

- [x] Set up npm workspaces, shared Zod contracts, TypeScript builds, Python environment and health checks.
- [x] Add ignore rules, a safe [environment template](.env.example), configuration validation and private runtime storage.
- [x] Configure persistent PostgreSQL 17, Prisma schema and migration, upload directory and the root `npm run dev` command.
- [x] Add the landing page, illustrated repair lifecycle, feature navigation, reporting guide and all 13 routes.
- [x] Add a collapsible sidebar, mobile drawer, page search, notification and profile menus, saved colour theme, accessible controls and shared components.
- [x] Read dashboard counts, recent reports and site locations from PostgreSQL via Express. Separate demo and live reads. The default live dataset starts empty.
- [x] Support Leaflet with OpenStreetMap attribution, site list and tile failure recovery. Display service status and unavailable feature explanations.
- [x] Document startup and verify the build, browser layouts, restart, persistence, missing configuration and degraded service behaviour.

### Phase 2 · Authentication, persistence and role workflows

- [x] Preserve Phase 1 site IDs and apply the [PostgreSQL migration](apps/api/prisma/migrations/20261102000000_accounts_and_work/migration.sql) with all eleven requested models plus revocable sessions. Add dataset-aware foreign keys, indexes and timestamps.
- [x] Add citizen-only registration, unique normalised emails, bcrypt hashing, login, logout, seven-day HttpOnly cookie sessions, profile editing, origin checks, validation and role-aware route guards.
- [x] Check current account status, role, dataset, ownership and assignment in Express. Revoke sessions on logout or administrator changes to access.
- [x] Add explicit development seeding for four accounts and six synthetic complaints in Ghaziabad, Noida and Delhi. Keep the configurable password private, reject demo mode in production and offer an optional PostgreSQL 17 Compose service.
- [x] Let citizens find nearby roads within 25 metres, report a location with a validated photo, reopen their complaint and give feedback on approved repairs. Provide a public location timeline without private evidence.
- [x] Let assigned officers choose contractors, schedule visits and upload repair evidence. Let inspectors record findings, review images and approve claims or return them for rework. Preserve rejected submissions.
- [x] Connect account notifications, activity logs, user and contractor management, assignment changes, all-complaint monitoring and city and contractor totals. Add a local development administrator bootstrap.
- [x] Document [local setup and demonstration accounts](README.md#local-demonstration). Run browser tests with a fresh database, temporary uploads, generated credentials and separate ports.

### Phase 3 · Road repair memory and recurrence engine

- [x] Apply non-destructive PostgreSQL migration [20261222000000_phase3_repair_memory](apps/api/prisma/migrations/20261222000000_phase3_repair_memory/migration.sql) extending `WorkStatus`, `Site`, `Report`, `Repair`, and `ActivityLog`, and adding dataset-scoped `ReportSupport` (`@@unique([reportId, userId])`).
- [x] Expose Permanent Road Identity on `GET /api/sites/:id/history` and `History.tsx` (unique segment ID, location, direction, coordinates, first reported date, total complaints, unique defects, repair cycles, contractors, inspection history, confirmed recurrences, and current condition).
- [x] Extend 25 m Haversine nearby detection (`GET /api/sites/nearby` + `Report.tsx`) to factor GPS accuracy, category, road segment, direction conflicts, unresolved defects, and previous repairs, offering **Support Existing Report**, **Add Additional Evidence**, and **Report Different Damage** without auto-merging distinct potholes.
- [x] Build the interactive vertical timeline in `History.tsx` covering all 11 event kinds with date/time (`IST`), status, responsible role, and access-checked evidence.
- [x] Implement the repair-cycle recurrence engine (`apps/api/src/recurrence.ts`), inspector observation triage (`POST /api/reports/:id/review`), configurable priority bands (`0–30`, `31–90`, `91–180`, `>180` days), inspector priority queue ordering, and the reusable `RecurrenceAlert` component.
- [x] Test first-time complaints, duplicate handling, distinct nearby damage, same-day recurrence, delayed inspection, multiple repair cycles, concurrent reviews, repairs without recurrence, and the Indiranagar 18-day worked example in automated Node + PostgreSQL and Playwright E2E suites.

### Phase 4 · Map and dashboard

- [x] Apply non-destructive PostgreSQL migration [20261222010000_phase4_severity](apps/api/prisma/migrations/20261222010000_phase4_severity/migration.sql) adding the `Severity` enum (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) on `Defect` and `Report`.
- [x] Create shared backend filtering, site telemetry, road health scoring, and dashboard aggregation (`apps/api/src/analytics.ts`), ensuring staff-only contractor filtering (`MUNICIPAL_OFFICER`, `INSPECTOR`, `ADMINISTRATOR`) and synchronized query keys across `/dashboard`, `/live-map`, `/my-reports`, and `/road-history`.
- [x] Upgrade `MapPage.tsx` with interactive severity markers, zoom-aware marker clustering, GPS location + accuracy ring (with graceful denial fallback), draggable coordinate picker linked to `Report.tsx`, shared `FilterBar` (search, city, category, severity, status, recurrence, dates, staff contractor), 5 data-driven visualization modes, dynamic legend, full-screen toggle, and offline tile fallback with accessible site list.
- [x] Upgrade `Dashboard.tsx` and `StatusChart.tsx` with clickable KPIs (total reported defects, open complaints, awaiting verification, verified repairs, confirmed recurring defects, median observed durability + sample size, pending inspections), priority inspection queue, location-wise distribution, monthly IST recurrence trends, recent activity, and automatic React Query cache invalidation after writes.
- [x] Reconcile counts, median durability sample size, empty filters, denied GPS, failed tiles, and write/reload persistence in `apps/api/test/dashboard-map.test.ts` and `tests/e2e/phase-four.spec.ts`.

### Phase 5 · Image evidence

- [x] Update `services/vision/requirements.txt` for binary wheels across Python 3.12–3.15 (`opencv-python-headless`, `numpy`, `python-multipart`) and verify `npm run setup` + `.venv` activation cleanly on Windows 11.
- [x] Implement genuine OpenCV image quality measurements (`/analyze` -> resolution, Laplacian blur variance, brightness, contrast, over/underexposure, `usable`, `qualityStatus`, and human recommendations) plus perceptual 64-bit `dhash` and `sha256` hashing (`services/vision/app/analysis.py`).
- [x] Implement optional CPU ONNX YOLO detector (`services/vision/app/detector.py`) gated strictly on verified `VISION_MODEL_PATH` + manifest (`source`, `licence`, `classes`, `version`, `inferenceRequirements`); default to `detector_loaded: false` / `"Detection unavailable"` when no verified weights exist, never fabricating predictions/confidence/boxes, while supporting citizen category overrides (`predictedCategory`, `manualCategoryOverride`).
- [x] Implement ORB + BFMatcher + RANSAC homography photo alignment and visual change highlighting (`/compare` in `services/vision/app/comparison.py`) with honest limitation notices when viewpoints or lighting are incompatible (no claims of structural strength, depth, or fraud).
- [x] Apply non-destructive PostgreSQL migration [20261222020000_phase5_image_analysis](apps/api/prisma/migrations/20261222020000_phase5_image_analysis/migration.sql) and integrate `apps/api/src/vision.ts` + `evidence.ts` + `cases.ts` + `app.ts` (`POST /api/images/preview`, `POST /api/images/:id/analyze`, `POST /api/images/:id/reuse-review`, `POST /api/cases/:id/compare`, dataset-isolated exact + perceptual reuse detection, and non-blocking `VISION_TIMEOUT_MS` / offline resilience).
- [x] Build `PhotoCompare.tsx` (draggable slider, side-by-side, aligned visual change overlay, zoom/pan, full-screen), `ImageQualityBadge.tsx` (quality telemetry, retry analysis, staff reuse review), pre-submit quality/override preview in `Report.tsx`, case/recurrence integration in `Cases.tsx` and `RecurrenceAlert.tsx`, and live Vision capabilities on `Settings.tsx`.
- [x] Test genuine, blurry, dark, overexposed, low-res, corrupted/invalid images, missing/corrupt model, Vision offline/timeout + retry analysis, exact & perceptual reuse + human review + dataset isolation, and compatible vs incompatible before/after comparison across Python, Node/PostgreSQL, and Playwright E2E suites.

### Phase 6 · Explainable road health, inspection risk, contractor & Recharts analytics

- [x] Apply non-destructive PostgreSQL migration [20261222030000_phase6_repair_expenditure](apps/api/prisma/migrations/20261222030000_phase6_repair_expenditure/migration.sql) adding optional `Repair.expenditureInr` (`INTEGER`), plus optional INR expenditure recording on repair completion in `Cases.tsx` and idempotent demo repair expenditure seeding.
- [x] Implement transparent prototype Road Health Score (`0–100`, configurable `HEALTH_WEIGHT_*` defaults `30/25/20/15/10`, duplicate-report exclusion, missing-data weight redistribution, `Insufficient data` coverage guard, 5 bands `Good` / `Satisfactory` / `Needs Attention` / `Poor` / `Critical`, and full per-factor explanation + disclaimer) and deterministic 6-factor Inspection Risk scoring (severity, repair proximity, pending recurrence, confirmed recurrence, age/overdue, independent support; zero ML probabilities) in `apps/api/src/health-risk.ts`.
- [x] Implement `apps/api/src/analytics-advanced.ts`, `GET /api/analytics/overview`, upgraded `GET /api/admin/analytics`, and formula-safe `GET /api/analytics/export.csv` covering monthly trends, completion/category/health distributions, location expenditure, frequent repaired roads, overdue inspections, contractor scorecard (marking `< 2` eligible cycles insufficient for ranking, excluding under-observation cycles from durability medians), and Date/City/Road/Contractor filters.
- [x] Build interactive Recharts charts (`StatusChart.tsx`), `HealthAndRiskCard.tsx`, upgraded `Analytics.tsx`, `Dashboard.tsx`, `History.tsx`, `MapPage.tsx` (matching exact 5 health bands), `Cases.tsx`, and `FilterBar.tsx` (`Filter by road`).
- [x] Verify deterministic fixture calculations, permissions, under-observation median exclusion, CSV escaping, desktop & mobile UI in [phase6-analytics.test.ts](apps/api/test/phase6-analytics.test.ts) and [phase-six.spec.ts](tests/e2e/phase-six.spec.ts).

### Phase 7 · Accountability, digital road passports, warranties & follow-ups

- [x] Apply non-destructive PostgreSQL migration [20261222040000_phase7_accountability](apps/api/prisma/migrations/20261222040000_phase7_accountability/migration.sql) extending `Repair` (`contractRef`, `warrantyMonths`, `warrantyStartsAt`, `warrantyExpiresAt`), `Inspection` (`intervalDays`, `inspectionKind`, `notes`), `Verification` (`citizenOutcome`, `requestedReinspection`, `evidenceImageId`), `CitizenFeedbackOutcome` enum, and `RepairDocument`.
- [x] Build dedicated public Digital Road Passports (`GET /api/sites/:id/passport`, `/roads/:id`, `PassportPanel.tsx`, `QrCodeBox.tsx`, and embedded `History.tsx` links) with scannable QR codes, shareable links, observed durability, public inspection summaries, first reported issue, last updated date, and strict PII / private evidence / internal document redaction.
- [x] Implement Repair Warranty Tracking (`PATCH /api/repairs/:id/warranty`, `POST /api/repairs/:id/documents`, access-checked `GET /api/documents/:id`) and advisory `"Potential warranty review required."` warnings when recurring damage is confirmed within the recorded warranty expiry window (without determining legal liability).
- [x] Extend Indian rupee (`₹`) expenditure breakdowns in `recurrence.ts`, `analytics-advanced.ts`, `History.tsx`, `PassportPanel.tsx`, and `Analytics.tsx` to expose total, per-road, per-cycle, repeated-repair, and recurrence-associated expenditures neutrally without automated waste/corruption/fraud claims.
- [x] Implement configurable follow-up inspections (`7 days`, `30 days`, `90 days`, and custom dates) plus dedicated `Overdue`, `Upcoming`, and `Completed` views (`GET /api/inspections`, `/inspections`), and extend citizen post-repair feedback (`POST /api/cases/:id/citizen-feedback`) with `Visible improvement`, `Damage remains`, `Damage returned`, optional follow-up photo evidence, and `Request reinspection` kept strictly separate from official inspector approval.
- [x] Build the role-scoped Accountability Dashboard (`GET /api/accountability/queue`, `/accountability`) unifying early recurrence alerts, warranty review cases, overdue inspections, repeatedly repaired locations, unverified repair claims, and audit trail history.
- [x] Verify Phase 7 end-to-end across [phase7-accountability.test.ts](apps/api/test/phase7-accountability.test.ts) and [phase-seven.spec.ts](tests/e2e/phase-seven.spec.ts) (`npm run build`, **14/14** Node/PostgreSQL tests, **8/8** Python Vision tests, **15/15** Playwright Chromium E2E tests, and live `dev:demo` migration & endpoint checks).

### Phase 8 · PDF reports, Hindi/English UI, notification centre, search, public tracking & guided demo

- [x] Apply non-destructive PostgreSQL migration [20261222050000_phase8_notifications](apps/api/prisma/migrations/20261222050000_phase8_notifications/migration.sql) adding `NotificationCategory` (`COMPLAINT_UPDATE`, `ASSIGNMENT_CHANGE`, `REPAIR_COMPLETION`, `INSPECTION_RESULT`, `RECURRENCE_ALERT`, `FOLLOW_UP_REMINDER`, `WARRANTY_REVIEW`), `Notification.category`, and `Notification.actionUrl`, and update backend emitters (`auth.ts`, `cases.ts`, `accountability.ts`) with deep links and active-warranty recurrence alerts.
- [x] Implement branded downloadable PDF reports (`apps/api/src/pdf-report.ts` using `pdfkit` + `qrcode`): `GET /api/sites/:id/report.pdf` (public PII-free road passport dossier) and access-checked `GET /api/cases/:id/report.pdf` (full complaint details + up to 4 authorized evidence JPEGs + timeline + durability + health explanation + warranty review status + recorded `INR` expenditure + `Asia/Kolkata` date + scannable Digital Road Passport QR + `Page X of Y` footers).
- [x] Add Hindi and English language switching (`apps/web/src/lib/i18n.tsx` + `<LanguageSwitcher />` in Topbar, Landing Hero, Auth, and Settings) with persisted preference (`localStorage`) covering navigation, forms, buttons, validation messages, status/severity labels, dashboard cards, notifications, and localized API error formatting.
- [x] Build the categorized Database Notification Centre (`GET /api/notifications/centre`, `POST /api/notifications/:id/read`, `/notifications` in `NotificationsPage.tsx` and Topbar unread popover in `Notifications.tsx`) uniting database alerts, upcoming/overdue follow-up reminders, and active warranty review reminders with filter chips and navigation links.
- [x] Implement role-scoped Advanced Search (`GET /api/search`, extended `SharedFilters` across `cases.ts` and `FilterBar.tsx`) supporting Complaint ID (`#` / UUID prefix/suffix), Road ID, road name, city, landmark, contractor, and repair claim status, plus the PII-redacted Public Tracking portal (`GET /api/track`, `/track` in `Track.tsx`).
- [x] Build the repeatable development-only Guided 18-Day Recurrence Demonstration (`GET/POST /api/demo/story`, `/demo` in `DemoGuide.tsx`, guarded strictly on `DATASET === 'demo' && NODE_ENV !== 'production'`) advancing/resetting isolated `dddee900-...` synthetic records without disturbing submitted reports or live data.
- [x] Verify Phase 8 end-to-end across [phase8-features.test.ts](apps/api/test/phase8-features.test.ts) and [phase-eight.spec.ts](tests/e2e/phase-eight.spec.ts) (`npm run build`, **15/15** Node/PostgreSQL tests, **8/8** Python Vision tests, **16/16** Playwright Chromium E2E tests, and live `dev:demo` PDF/track/story checks).

### Phase 9 · Production SaaS & GIS visual architecture, micro-interactions & responsive verification

- [x] Conduct baseline live screenshot & layout inspection across Light & Dark modes and desktop/mobile viewports; fix mobile Landing hero button edge clipping (`home.css`), Road History accidental `.workspace aside` selector overlap (`shell.css`), narrow-badge wrap splitting (`HealthAndRiskCard.tsx` / `forms.css`), and `FilterBar` sparse row/crop spacing (`FilterBar.tsx`).
- [x] Upgrade Landing (`Home.tsx`, `home.css`) preserving `#2563EB`, `#0F172A`, `#F8FAFC`, `#16A34A`, `#F59E0B`, `#DC2626`, `Inter Variable`, Lucide icons, and existing road artwork while adding the interactive 4-step repair lifecycle `tablist`/`tabpanel`, Digital Road Passport passbook section, interactive 18-day recurrence intelligence demonstration, 6-card platform showcase, FAQ, and `#0F172A` civic footer.
- [x] Upgrade Dashboard (`Dashboard.tsx`, `DashboardMap.tsx`) with 4 top-accented primary KPI cards + 3 symmetric secondary metrics, embedded interactive Leaflet corridor map panel (`Status`/`Severity`/`Recurrence`/`Road health` + OSM offline fallback), `Recurrence alerts`, `Priority inspection queue`, `Recent activity`, and balanced 2-column chart/report panels.
- [x] Elevate Road History (`History.tsx`) with balanced two-column cadence, 5-stage color-coded lifecycle timeline (`Original damage`, `Repair completion`, `Verification`, `New damage`, `Confirmed recurrence`), and an embedded `Evidence comparison & repair verification state` panel rendering `PhotoCompare` when authorized case images are available or a transparent 3-stage cycle ledger with PII notice.
- [x] Implement micro-interactions and responsive polish across `Toast.tsx` (`ToastProvider` / `useToast` wired to link copies, notifications, profile saves, and guided demo updates), `Common.tsx` (`DashboardSkeleton`, `HistorySkeleton`, `ListSkeleton`), `Shell.tsx` (Framer Motion route transition wrapped in `MotionConfig reducedMotion="user"`), `dialog.tsx` / `menu.tsx` animations, `StatusChart.tsx` reduced-motion bar entry guards, and `.recharts-responsive-container` overflow clipping across `1920x1080`, `1440x900`, `1366x768`, `768x1024`, `390x844`, and `360x800` Light/Dark modes ([phase-nine.spec.ts](tests/e2e/phase-nine.spec.ts)).

### Phase 10 · Complete integration QA audit & handover back to GPT Codex

- [x] Perform end-to-end integration review covering Authentication, Citizen, Municipal Officer, Inspector, Administrator, Core Intelligence engines, failure fallbacks (missing photos, invalid inputs, Vision offline, OSM tiles offline, GPS denial), Hindi/English switching, Light/Dark themes, browser refreshes, and live server restarts.
- [x] Add [tests/e2e/phase-ten.spec.ts](tests/e2e/phase-ten.spec.ts) verifying granted GPS coordinates, missing/invalid form blocking, inspector `REJECT` rework flow + officer resubmission, admin officer reassignment, and simultaneous Hindi + Dark mode reload persistence.
- [x] Verify full build (`npm run build`), integration & Vision unit suites (`npm test`: **15/15** Node/PostgreSQL + **8/8** Python Vision), full Playwright suite (`npm run test:e2e`: **18/18**), live `npm run dev:demo` shutdown/restart persistence, updated [README.md](README.md), [AGENTS.md](AGENTS.md), [PROGRESS.md](PROGRESS.md), [HANDOFF.md](HANDOFF.md), [.env.example](.env.example), and authored [FINAL_HANDOVER.md](FINAL_HANDOVER.md).

### Phase 11.1 · Independent baseline audit

- [x] Verified the Phase 10 revision against GitHub main and reviewed the documentation, implementation, contracts, schema, eight migrations and launch scripts.
- [x] Ran the documented setup, build, test and demo commands. Used disposable databases for workflow checks. Reopened the existing demo with zero pending migrations.
- [x] Classified 34 features in [PHASE_11_AUDIT.md](PHASE_11_AUDIT.md) with 19 verified working and 15 partially working. Inspected 80 first viewports at 1440, 1366, 768 and 390 px plus three Hindi/dark captures.
- [x] Recorded 24 findings (0 P0, 6 P1, 16 P2 including one test defect, 2 P3). This phase changed documentation only. No fixes, database reset or deployment.

### Phase 11.2 · Final refinement

- [x] Resolved all six P1 findings. Restricted review details, aligned recurrence cohorts, enforced warranty boundaries, restored older complaint tracking, prevented duplicate-only work and retained pending recurrence review.
- [x] Addressed the 16 P2 and two P3 findings. See the [per-finding evidence](FINAL_RELEASE_REPORT.md#audit-decisions) for roles, receipts, notifications, PDF layout, dates, health, image reuse, support, demo chronology, Hindi, dashboard states, routing and mobile presentation.
- [x] Verified the 18-day story and fresh role workflow with isolated records. Reviewed desktop, mobile, Hindi and dark layouts. Checked compiled production startup locally with vision unavailable.
- [x] Prepared [deployment instructions](DEPLOYMENT.md). Phases 11.3 through 11.10 were consolidated into this release and cancelled.

### Phase 12 · Hosting preparation

- [x] Verified baseline `a158a54` on GitHub. Added a free-plan Render blueprint with private staging, static SPA and Express API on one origin and an explicit publication switch.
- [x] Added private PostgreSQL media storage for the hosted live dataset. Each payload is created in the same transaction as its metadata. Kept file-based storage for local development.
- [x] Exercised the production entry point with disposable PostgreSQL, temporary local TLS, synthetic accounts, generated evidence, simulated GPS, offline maps and no vision worker. Documented migration, restart, rollback and backup procedures.

### Phase 12 · Provider authorization and publication

- [x] Verified the existing Neon Free project in Singapore and the separate staging database through the Neon API. Tested restricted runtime role provisioning and continued operation after removal of migration credentials with the local TLS integration check.
- [x] Render authorized service creation in Singapore. Render reported a live gated deployment, nine staging migrations, restricted login verification and successful startup. Removed the provisioning variables for the next deploy.
- [x] Tested opt-in workflow, restart, empty database and public preflight checks on disposable PostgreSQL.
- [x] Verified the hosted staging workflow and authenticated private file retrieval across a Render restart. Anonymous evidence access returned 401.
- [x] Migrated the empty production database, checked isolation and removed migration and staging credentials. The public deployment passed startup checks and Render marked the service live.

## Pending

- [ ] Independently test public HTTPS from an allowed network. Check proxy trust, per-client throttling, backup restoration and first administrator access.
- [ ] Rehearse on the target network and real mobile devices with GPS, QR and tiles. Preserve manual reporting when vision is unavailable. Keep the optional detector disabled until a model has been validated.

### Later analytics

- [ ] Validate the two-cycle contractor ranking threshold and define comparable observation windows. Keep recorded repair amounts distinct from verified payments.

## Every phase

Run relevant tests, type checks and builds. Exercise previous working flows, fix failures and record actual results below. Update completed work, pending items and known issues before marking a phase complete.

## Verification log

| Stage | Checks | Result |
| --- | --- | --- |
| Planning | Documentation links, directory layout, schedule and sample interval | Passed. Checked 9 links, 7 empty folder placeholders, 6 phases totalling 12 hours and the 18-day example. Existing README unchanged. |
| Planning | Application tests and builds | Not applicable yet. There is no application code or build configuration. |
| Phase 1 | Clean installation | Passed `npm ci`, `npm run setup`, build and startup in a separate workspace copy. Fixed startup ordering so the first proxied request reaches a ready API. Verified the labelled demo dashboard in Chromium. |
| Phase 1 | `npm run build` | Passed. Prisma client generation, shared contracts and API compilation, web type-check and production Vite bundle. |
| Phase 1 | `npm test` | Passed two Node tests and one Python test. Real isolated PostgreSQL migrated twice with data retained. Cross-dataset references were rejected. |
| Phase 1 | `npm run test:e2e` | Six Chromium tests passed. All 13 routes checked at 360 and 1440 px. Navigation, disabled forms, search, saved theme, API retry, map fallback and a labelled chart fixture passed. |
| Phase 1 | Manual review of browser captures | Checked 320, 390, 768, 1280, 1366 and 1440 px layouts and both colour modes. Corrected phone metric alignment and navigation spacing. |
| Phase 1 | Service checks | All three health indicators returned true after restart. With FastAPI stopped, the API correctly reported vision offline and dashboard reads still worked. Invalid dataset configuration stopped startup. |
| Phase 2 | PostgreSQL and installation | Clean `npm ci` with native dependencies loaded. Applied both migrations to PostgreSQL 17 in Compose and the embedded server. Confirmed repeat migrations and seeds preserve records. |
| Phase 2 | `npm test` | Four Node tests and one Python test passed. Checked registration, duplicate emails, bcrypt, cookies, persistent login across API and database restarts, logout, role changes, account disabling, private evidence, idempotent retries, rework and approval. Production rejected demo login and seeding. |
| Phase 2 | `npm run test:e2e` | Nine Chromium tests passed. Covered all original routes, signup, profile persistence, role restrictions, mobile reporting through citizen verification, notifications, admin operations, tile failure and dashboard retry. |
| Phase 2 | Browser review | Checked desktop and phone layouts. Fixed protected-page redirects, ambiguous demo receipt numbers and the mobile sidebar transition. Checked the map-to-history link and private photos in the built app. |
| Phase 2 | `npm run build` and startup | Passed Prisma generation, TypeScript builds and production Vite bundling. Restarted the demonstration on port 3000 with database, storage and vision health checks passing. |
| Transfer Audit | `npm ci` and `npm run setup` (Windows 11) | `npm ci` passed outside sandbox (403 packages installed; npm 11.21.3 logged `allowScripts` warnings for 6 packages, native bindings verified working). `npm run setup` failed on `pip install` (`numpy==2.2.6` has no Python 3.15 wheel and no C compiler on host). |
| Transfer Audit | `npm run build` (Windows 11) | Passed cleanly: Prisma Client 7.8.0 generated, `@roadwatch/contracts`, `@roadwatch/api`, and `@roadwatch/web` built without errors. |
| Transfer Audit | `npm test` (Windows 11) | Partial fail: all 4 `@roadwatch/api` Node/PostgreSQL tests passed against isolated embedded PG 17 (`18.9s`); `scripts/vision-tests.mjs` failed (`ModuleNotFoundError: No module named 'fastapi'`). |
| Transfer Audit | `npm run test:e2e` (Windows 11) | Default run failed (`npx playwright install` not present and `/usr/bin/chromium` is Linux-only). With `CHROMIUM_PATH` set to system Chrome, first run passed 8/9 (timeout on test 2 click), targeted test 2 passed (`27.6s`), and full re-run passed all 9/9 (`56.2s`, Vision offline). |
| Transfer Audit | `npm run dev:demo` and live UI verification | Started embedded PG 17 (`55432`), Express API (`4100`), and Vite (`http://localhost:3000/`). Verified `/api/health` (`database: true`, `storage: true`, `vision: false`), `/api/dashboard` (6 reports, 1 pending, 2 approved repairs, 6 sites), Recharts SVG, 16 loaded OpenStreetMap tiles, 6 map pins, 0 page errors, and 0 overflow at 390 px. |
| Phase 3 | Non-destructive migration & `npm run build` | Applied `20261222000000_phase3_repair_memory` to existing `.local/pg17` preserving all 4 accounts and 6 seeded cases; `npm run build` passed across Prisma client generation, `@roadwatch/contracts`, `@roadwatch/api`, and `@roadwatch/web`. |
| Phase 3 | `npm run test -w @roadwatch/api` | Passed **7/7** tests (`18.8s`) across `auth.test.ts`, `foundation.test.ts`, and `recurrence.test.ts` on isolated `embedded-postgres` 17 clusters (18-day Indiranagar example, same-day hours, delayed review, multiple cycles, duplicate/support/additional/distinct modes, direction conflict, and concurrent review race). |
| Phase 3 | `npm run test:e2e` | Passed **10/10** Chromium tests (`1.1m`) out of the box on Windows (`playwright.config.ts` now falls back to Windows Chrome/Edge when Playwright's browser cache is absent) across `auth.spec.ts`, `phase-one.spec.ts`, and `phase-three.spec.ts` (Vision offline). |
| Phase 3 | `npm test` (Vision Python check) | `scripts/vision-tests.mjs` remains blocked on host Python 3.15.1 (`ModuleNotFoundError: No module named 'fastapi'`), unchanged from transfer audit; Phase 5 will resolve Python 3.12 / Vision integration. |
| Phase 3 | `npm run dev:demo` live endpoints | Verified live `GET /api/sites`, `GET /api/sites/nearby`, and `GET /api/sites/:id/history` returning permanent road identity summary and timeline events on `http://localhost:3000/`. |
| Phase 4 | Non-destructive migration & `npm run build` | Applied `20261222010000_phase4_severity` cleanly on `.local/pg17` preserving existing seeded data; `npm run build` passed across Prisma client generation, `@roadwatch/contracts`, `@roadwatch/api`, and `@roadwatch/web`. |
| Phase 4 | `npm run test -w @roadwatch/api` | Passed **8/8** tests (`20.1s`) across `auth.test.ts`, `foundation.test.ts`, `recurrence.test.ts`, and `dashboard-map.test.ts` on isolated `embedded-postgres` 17 instances (reconciled counts, 15-day median over 2 samples, empty filter behavior, unavailable health when history absent, and staff-only contractor filter privacy). |
| Phase 4 | `npm run test:e2e` | Passed **12/12** Chromium tests (`1.3m`) across `auth.spec.ts`, `phase-one.spec.ts`, `phase-three.spec.ts`, and `phase-four.spec.ts` (clickable KPIs, city distribution, recurrence trends, cache invalidation across reload, 5 map visualization modes, clustering, draggable pin, denied GPS, tile failure fallback, full-screen, contractor filter scoping, and `360px`/`390px`/`1440px` layouts; Vision offline). |
| Phase 4 | `npm run dev:demo` live endpoints | Verified live `GET /api/dashboard` and `GET /api/sites` returning reconciled counts, distribution, trends, priority queue, and road health scores on `http://localhost:3000/`. |
| Phase 5 | Python environment & `npm run build` | `npm run setup` installed Python 3.15 binary wheels cleanly into `.venv` (`fastapi 0.116.2`, `opencv-python-headless 5.1.0.95`, `numpy 2.5.5`, `python-multipart 0.0.37`); `npm run build` passed across Prisma generation (`7.8.0`), `@roadwatch/contracts`, `@roadwatch/api`, and `@roadwatch/web`. |
| Phase 5 | `npm test` (Node + Python) | Passed **9/9** Node/PostgreSQL integration tests (`auth`, `foundation`, `recurrence`, `dashboard-map`, `vision-integration`) AND **8/8** Python Vision unit tests (`test_health.py` + `test_analysis.py`, `0.685s`). |
| Phase 5 | `npm run test:e2e` | Passed **13/13** Playwright Chromium tests (`1.7m`) with live FastAPI OpenCV running on port `8200` (including `phase-five.spec.ts` blurry/dark/usable preview, offline fallback + retry, reuse flag + inspector confirmation, and interactive slider/side-by-side/aligned diff/zoom/fullscreen at desktop and `390px` mobile). |
| Phase 5 | Non-destructive migration & `npm run dev:demo` | Applied `20261222020000_phase5_image_analysis` to existing `.local/pg17` preserving all seeded records and verified live `/api/health` (`database: true`, `storage: true`, `vision: true`, `opencv: 5.1.0`, `detectorLoaded: false`). |
| Phase 6 | Non-destructive migration & `npm run build` | Applied `20261222030000_phase6_repair_expenditure` on `.local/pg17`; `npm run build` passed cleanly across Prisma Client (`7.8.0`), `@roadwatch/contracts`, `@roadwatch/api`, and `@roadwatch/web`. |
| Phase 6 | `npm test` (Node + Python) | Passed **12/12** Node/PostgreSQL tests (`75.3s` with `--test-concurrency=2`, including 3 fixture math & integration tests in `phase6-analytics.test.ts`) AND **8/8** Python Vision unit tests (`0.760s`). |
| Phase 6 | `npm run test:e2e` | Passed **14/14** Playwright Chromium tests (`2.3m`) with live OpenCV Vision on port `8200` (including `phase-six.spec.ts` covering Dashboard charts/road filter/CSV href, Road History explainability, Map 5-band legend, INR repair expenditure recording, Contractor insufficient-evidence guard, and `390px` mobile layout). |
| Phase 6 | `npm run dev:demo` live endpoints | Verified live `GET /api/analytics/overview` against `.local/pg17` (`totalRoads=6 scoredRoads=5 insufficientData=1 expenditureInr=390000`). |
| Phase 7 | Non-destructive migration & `npm run build` | Applied `20261222040000_phase7_accountability` on `.local/pg17`; `npm run build` passed across Prisma Client (`7.8.0`), `@roadwatch/contracts`, `@roadwatch/api`, and `@roadwatch/web` (bundling `qrcode`). |
| Phase 7 | `npm test` (Node + Python) | Passed **14/14** Node/PostgreSQL tests (`94.7s` with `--test-concurrency=2`, including `phase7-accountability.test.ts`) AND **8/8** Python Vision unit tests (`1.308s`). |
| Phase 7 | `npm run test:e2e` | Passed **15/15** Playwright Chromium tests (`2.3m`) with live OpenCV Vision on port `8200` (including `phase-seven.spec.ts` covering `/roads/:id` QR Passport & PII redaction, repair warranty/contract & PDF doc upload, 30-day follow-up & `/inspections` tabs, extended citizen `Damage returned` + `Request reinspection` + photo feedback, confirmation inside warranty displaying `"Potential warranty review required."`, `/accountability` dashboard, and `360px`/`390px`/`1280px`/`1440px` layouts). |
| Phase 7 | `npm run dev:demo` live endpoints | Verified live `/api/health` (`db=True vision=True storage=True dataset=demo`), `/api/sites/:id/passport` (`Indirapuram Main Road`: `GZB-MC-2026-104`, `12` months warranty), and `/api/analytics/overview` (`expenditure=390000`). |
| Phase 8 | Non-destructive migration & `npm run build` | Applied `20261222050000_phase8_notifications` cleanly on `.local/pg17`; `npm run build` passed across Prisma Client (`7.8.0`), `@roadwatch/contracts`, `@roadwatch/api`, and `@roadwatch/web` (`vite build` in `27.06s`, bundling `NotificationsPage`, `DemoGuide`, `Track`, and `qrcode`). |
| Phase 8 | `npm test` (Node + Python) | Passed **15/15** Node/PostgreSQL tests (`133.5s` with `--test-concurrency=2`, including `phase8-features.test.ts`) AND **8/8** Python Vision unit tests (`1.417s`). |
| Phase 8 | `npm run test:e2e` | Passed **16/16** Playwright Chromium tests (`4.4m`) with live OpenCV Vision on port `8200` (including `phase-eight.spec.ts` verifying PDF `%PDF-1.3` downloads & PII redaction, Hindi/English toggle persistence across reloads, categorized Notification Centre & unread clearing, Complaint ID/Contractor/Repair Status Advanced Search, `/track` public portal, repeatable `/demo` 7-step story preservation across live submitted complaints, and `360px`/`390px`/`1280px`/`1440px` layouts). |
| Phase 8 | `npm run dev:demo` live endpoints | Verified live `/api/health` (`database=true`, `vision=true`, `storage=true`, `dataset=demo`, `opencv=5.1.0`), `/api/track` (`6` seeded public items, zero PII), `/api/sites/dddee000-0000-4000-a000-000000000303/report.pdf` (`200`, `application/pdf`, `8922` bytes, `%PDF-1.3`), `/api/demo/story` (`7` steps on Sahibabad Link Corridor), and `/` (`200`). |
| Phase 9 | Multi-viewport Visual Audit & Screenshot Review | Audited baseline & final screenshots across **17 routes × 6 viewports (`1920x1080`, `1440x900`, `1366x768`, `768x1024`, `390x844`, `360x800`) × 2 themes (`light`/`dark`)** (`204` layout checks: `0` page errors, `0` horizontal overflows, `0` clipped buttons) and visually verified key captures including `360px`/`390px` phone layouts, dark mode surfaces, interactive lifecycle, dashboard map/KPIs, and 5-stage history timeline. |
| Phase 9 | `npm run build` & `npm test` | Passed `npm run build` cleanly across Prisma Client (`7.8.0`), `@roadwatch/contracts`, `@roadwatch/api`, and `@roadwatch/web` (`vite build` in `27.01s`); `npm test` passed **15/15** Node/PostgreSQL tests (`124.9s`) and **8/8** Python Vision tests (`2.015s`). |
| Phase 9 | `npm run test:e2e` | Passed **17/17** Playwright Chromium E2E tests (`5.7m`) with live FastAPI OpenCV on port `8200` (including `phase-nine.spec.ts` verifying Landing interactive lifecycle/Recurrence toggle, Dashboard map/KPIs/alerts, History 5-stage color legend & comparison panel + Toast feedback, and Light/Dark 6-viewport overflow safety). |
| Phase 10 | `npm run build` & `npm test` | Passed `npm run build` cleanly (`23.60s` Vite build, Prisma Client `7.8.0`); `npm test` passed **15/15** Node/PostgreSQL integration/unit tests (`145.9s`, zero skips) and **8/8** Python Vision tests (`1.497s`). |
| Phase 10 | `npm run test:e2e` | Passed **18/18** Playwright Chromium E2E specs (`5.7m`) covering Auth & Phases 1–10 including new [phase-ten.spec.ts](tests/e2e/phase-ten.spec.ts) (`26.0s`, granted GPS, invalid/missing photo validation, `REJECT` rework resubmission, admin officer assignment, Hindi+Dark reload persistence). |
| Phase 10 | Live `npm run dev:demo` restart persistence | Verified identical database counts (`reports=6`, `totalDefects=6`, `verified=2`, `totalRoads=6`, `exp=390000`, `/api/track` `6` items, public PDF `8928` bytes, `/api/demo/story` `7` steps, `/api/health` all `true`) across full shutdown and restart. |
| Phase 11.1 | `npm ci`, `npm run setup`, `npm run build`, `npm run test` | Passed in Cloud on Linux, Node 24.22.3 and Python 3.12.14. **15/15** Node/PostgreSQL and **8/8** Python vision tests passed. |
| Phase 11.1 | `npm run test:e2e` | **17/18** Chromium tests passed (2.8 min). [Phase 4 line 37](tests/e2e/phase-four.spec.ts#L37) matched two dashboard elements during navigation. A separate destination-specific browser check passed the map, critical report, reload and severity checks. The original suite exited 1. |
| Phase 11.1 | `npm run dev:demo` | React, API, PostgreSQL, storage and FastAPI verified. Six synthetic reports, four open complaints, two verified repairs, zero confirmed recurrences, one pending inspection. Shared desktop Chromium rendered the dashboard. No hosted HTTP preview was available. |
| Phase 11.2 | `npm run build`, then `npm run test` | Passed generation, TypeScript and Vite. All 17 Node/PostgreSQL and eight Python vision tests passed. PDF text extraction ran locally. |
| Phase 11.2 | `npm run test:e2e` | Passed 19/19 Chromium tests in 4.5 minutes after correcting the initial three failures. The final language changes passed a web rebuild and 11/11 focused browser checks in 3.3 minutes. |
| Phase 11.2 | Visual and startup checks | Nine pages at 1440 and 390 px plus the same nine in Hindi/dark at 390 px. All fit without horizontal overflow. Compiled production API with temporary live database applied eight migrations then zero. Verified health, demo denial, write origin and session cookie settings. |
| Phase 12 | `npm run build` and targeted Node integration tests | Passed generation, compilation and bundling. Passed 7/7 checks from foundation, phase7-accountability, refinement and vision-integration. |
| Phase 12 | `node --test scripts/test-hosted.mjs` | Passed local HTTPS staging gate, secure cookie, demo isolation, registration, login, mobile GPS, report, contractor, repair, inspector, recurrence, analytics, passport and PDFs. Photo and document bytes survived a web restart. Anonymous file reads denied. |

## Known issues and risks

- See [remaining hosting requirements](FINAL_RELEASE_REPORT.md#phase-12-requirements-and-limitations) before opening public access. Some technical language and exports remain in English.
- The Cloud browser cannot reach OpenStreetMap tiles. The offline panel, site list and retry control were verified. Check online tiles on the presentation network before the demo.
- This environment lacks a native Prisma download route. The pinned Prisma WebAssembly migration engine works here with Node 24.5+ and emits an experimental import warning.
- Seed evidence uses labelled illustrations. Use locally supplied, non-identifying photos to demonstrate actual uploads.
- For contractor analytics, sample sizes and active observation windows (`UNDER_OBSERVATION`) are excluded from recurrence-interval durability medians and flagged as insufficient for ranking below 2 completed approved repair cycles.
- Email uniqueness applies across a database. Use different test emails for live and demo registration when they share a development database.
- No pretrained detector weights are bundled by default (`detector_loaded: false`); an optional verified ONNX model + JSON manifest can be attached via `VISION_MODEL_PATH` without changing code. Without configured weights, the UI honestly states `"Detection unavailable"` and keeps manual classification active.
- On Windows, Playwright `SIGTERM` teardown leaves `.local/e2e-*` temp directories behind (`playwright.config.ts` now falls back to installed Chrome/Edge if Playwright's Chromium is not downloaded).
- See [PROJECT_AUDIT.md](PROJECT_AUDIT.md) and [HANDOFF.md](HANDOFF.md) for full bug, dependency, and Windows compatibility details.
