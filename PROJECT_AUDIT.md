# RoadWatch AI — Project Audit Report

**Project:** RoadWatch AI (*Every Repair Has a History.*)  
**Repository:** `https://github.com/rahuldhaka2607/PARAKRAM-2026`  
**Audit Date:** 22 December 2026 (IST)  
**Baseline Commit Audited:** `e496ec3` (*Implement RoadWatch AI Phase 2 authentication, persistent records and role workflows*)  
**Scope:** Full read-only architecture, codebase, database, environment, and feature verification after transferring from GPT Codex (Phases 0–2 complete) to Google Antigravity on Windows 11. No application source code was modified.

---

## 1. Existing Architecture Summary

RoadWatch AI is a TypeScript npm-workspaces monorepo paired with a Python FastAPI vision microservice and an embedded/external PostgreSQL 17 persistence layer:

```text
Browser (React 19 + Vite 7 + Tailwind CSS v4 + TanStack Query + Leaflet + Recharts)
   │  Same-origin `/api` proxy (Vite dev server on :3000 -> Express on 127.0.0.1:4100)
   ▼
Express 5 API (apps/api)
   ├── Zod runtime validation + shared contracts (@roadwatch/contracts)
   ├── Origin / Sec-Fetch-Site / Content-Type write guard (http.ts)
   ├── Cookie-backed JWT + revocable DB Session auth (bcrypt cost 11)
   ├── Sharp image decoding/re-encoding -> private JPEG files (.local/uploads/<dataset>/)
   └── Prisma ORM 7.8.0 (@prisma/adapter-pg + pg) ──► PostgreSQL 17 (127.0.0.1:55432 or DATABASE_URL)
   │
   └── Health check HTTP probe (1500ms timeout) ──► FastAPI + OpenCV (services/vision on 127.0.0.1:8100)
```

### Key Architectural Guarantees Already in Place
- **Dataset Isolation (`demo` vs `live`):** Selected server-side via `DATASET` (`config.ts`). Every domain table includes a `dataset` column and composite foreign keys (`(id, dataset)` and `(id, siteId, dataset)`) so `demo` and `live` records cannot reference one another even at the SQL level. Live public reads (`app.ts`) additionally filter `origin: 'submitted'`.
- **Same-Origin Cookie + Revocable Database Session Auth:** JWT (`HS256`, 7-day expiry) stored in `HttpOnly`, `SameSite=Lax` cookie (`roadwatch` in dev, `__Host-roadwatch` with `Secure` in production). Every protected API request validates the JWT AND queries `Session` (`revokedAt: null`, `expiresAt > now`) and `User.active` (`auth.ts`).
- **Unified Case & Evidence Visibility Rule:** `visibleCases(user)` in [auth.ts](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/api/src/auth.ts#L31-L44) enforces identical row-level visibility for both `GET /api/cases` and `GET /api/images/:id`.
- **Idempotent & Concurrency-Safe Mutations:** `POST /api/reports` uses `(reporterId, requestId)` uniqueness for retry safety; `POST /api/cases/:id/repairs`, `POST /api/cases/:id/actions`, and `PATCH /api/admin/users/:id` run in `Serializable` Prisma transactions; partial unique SQL indexes enforce at most one pending repair claim per defect and one inspector decision per repair.
- **Zero-Config Local Persistence + Degraded Resilience:** `scripts/database.mjs` boots a private `embedded-postgres` (PG 17) cluster in `.local/pg17` if `DATABASE_URL` is unset, applies migrations via `@prisma/schema-engine-wasm` (`scripts/migrate.mjs`), and keeps the web + API stack operational even when FastAPI vision is offline or OpenStreetMap tiles fail to load.

---

## 2. Folder Structure

> **Important Path Note:** The opened IDE workspace directory is `C:\Users\rahul\Desktop\PARAKRAM 2026`, while the cloned Git repository root is nested at `C:\Users\rahul\Desktop\PARAKRAM 2026\PARAKRAM-2026`.

```text
PARAKRAM-2026/
├── AGENTS.md                        # Project working agreement, stack, and product invariants
├── PROGRESS.md                      # Phase checklist, verification log, and known issues
├── README.md                        # Setup, demo workflow, env boundaries, and test docs
├── compose.yaml                     # Optional Docker Compose PostgreSQL 17 service (port 55433)
├── package.json                     # Root workspace scripts & devDependencies
├── package-lock.json                # Locked npm dependency tree
├── playwright.config.ts             # E2E config (ports 3100/4200/8200/55434, --demo --e2e)
├── tsconfig.json                    # Shared TS base config (ES2022, NodeNext, strict)
├── .env.example                     # Safe environment template
├── docs/
│   ├── ARCHITECTURE.md              # System boundaries, data model summary, Phase 3+ target design
│   └── IMPLEMENTATION_PLAN.md       # 12-hour hackathon schedule & 3-minute demo script
├── packages/contracts/src/
│   └── index.ts                     # Shared Zod schemas, role labels, work statuses, TS types
├── apps/api/
│   ├── prisma/schema.prisma         # 12 models, 7 enums, composite FKs
│   ├── prisma/migrations/           # 20261101000000_foundation, 20261102000000_accounts_and_work
│   ├── prisma.config.ts             # Prisma 7 config pointing to DATABASE_URL
│   ├── src/                         # app.ts, auth.ts, admin.ts, cases.ts, config.ts, evidence.ts, http.ts, index.ts, seed.ts
│   └── test/                        # foundation.test.ts, auth.test.ts (node:test + embedded-postgres)
├── apps/web/
│   ├── public/                      # city.webp, lifecycle.webp, road.svg (brand/visual assets)
│   └── src/
│       ├── main.tsx                 # Router, React Query client, MotionConfig, lazy routes
│       ├── styles.css, forms.css    # Tailwind v4 theme variables (light/dark) and form layouts
│       ├── lib/                     # navigation.ts, queries.ts, session.tsx, theme.tsx, utils.ts
│       ├── components/              # Brand, Common, Forms, Notifications, Shell (+ ui/button, dialog, menu)
│       └── pages/                   # Home, Auth, Dashboard, StatusChart, MapPage, Report, Cases, History, Admin, Analytics, Profile, Settings
├── services/vision/
│   ├── app/main.py                  # FastAPI /health stub (reports ready, opencv version, detector_loaded=false)
│   ├── requirements.txt             # fastapi, uvicorn, opencv-python-headless, numpy, httpx
│   └── test_health.py               # Python unittest verifying /health contract
├── scripts/                         # database.mjs, dev.mjs, generate.mjs, migrate.mjs, setup.mjs, venv.mjs, vision-tests.mjs
└── tests/e2e/                       # phase-one.spec.ts, auth.spec.ts
```

---

## 3. Verified Technology Stack

| Layer | Expected / Configured | Observed Installed / Runtime Behavior |
| --- | --- | --- |
| Node.js / npm | Node `>=24.5`, npm workspaces | Node `v26.15.1`, npm `11.21.3` |
| Frontend | React, Vite, TS, Tailwind CSS, Leaflet, Recharts, TanStack Query | React `19.3.1` (caret `^19.2.3`), Vite `7.3.8` (`^7.3.0`), Tailwind CSS v4 (`@tailwindcss/vite`), Leaflet `^1.9.4`, Recharts `3.11.3` (`^3.6.0`), TanStack Query `5.108.9`, React Router `7.18.8`, Framer Motion `^12.23.26`, Radix UI (`Dialog`, `DropdownMenu`, `Slot`), Lucide React |
| Shared Contracts | Zod, TypeScript | Zod `4.3.6`, TypeScript `~5.9.3` |
| Backend API | Express.js, Prisma ORM, PostgreSQL 17, JWT, bcrypt, Multer, Sharp | Express `^5.2.1`, Prisma `7.8.0` (`@prisma/adapter-pg`, `@prisma/schema-engine-wasm`), `embedded-postgres` `17.12.0-beta.19`, `jsonwebtoken` `^9.0.3`, `bcrypt` `^6.0.0`, `multer` `^2.5.0`, `sharp` `^0.34.5`, `express-rate-limit` `^8.7.6` |
| Vision Service | Python 3.12, FastAPI, OpenCV | Host has **Python `3.15.1` only** (no Python 3.12); `.venv` pip install failed on `numpy==2.2.6` (no `cp315` wheel and no C compiler). FastAPI/OpenCV are currently unrunnable in `.venv`. |
| E2E Testing | Playwright | `@playwright/test` `1.66.1` (`^1.57.0`); Playwright browser cache absent, passes when `CHROMIUM_PATH` points to system Google Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`). |

---

## 4. Current Database Models & Constraints

Defined in [schema.prisma](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/api/prisma/schema.prisma) and enforced by [migration.sql](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/api/prisma/migrations/20261102000000_accounts_and_work/migration.sql):

### Enums (7)
`Dataset` (`live`, `demo`), `Origin` (`seeded`, `submitted`), `ReportStatus` (`PENDING`, `CONFIRMED`, `DUPLICATE`, `REJECTED`), `Role` (`CITIZEN`, `MUNICIPAL_OFFICER`, `INSPECTOR`, `ADMINISTRATOR`), `WorkStatus` (`OPEN`, `ASSIGNED`, `AWAITING_REVIEW`, `REWORK`, `REPAIRED`), `ClaimStatus` (`SUBMITTED`, `APPROVED`, `REJECTED`), `Decision` (`APPROVE`, `REJECT`).

### Models (12)
1. **`User`**: `id`, `dataset`, `origin`, `name`, `email` (`@unique`), `passwordHash`, `role`, `city?`, `active`, timestamps. Constraints: `canonical_email` CHECK (`email = lower(btrim(email))`), `demo_identity` CHECK (`dataset = 'demo' OR (origin = 'submitted' AND email NOT LIKE '%@roadwatch.test')`).
2. **`Session`**: `id`, `dataset`, `userId`, `createdAt`, `expiresAt`, `revokedAt?`. FK `(userId, dataset) -> User`.
3. **`RoadSegment` (`@@map("Site")`)**: `id`, `dataset`, `origin`, `city`, `road`, `landmark?`, `latitude`, `longitude`, timestamps. Constraint: `coordinates` CHECK (`latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180`).
4. **`Contractor`**: `id`, `dataset`, `origin`, `name`, `city`, `active`, timestamps. Unique `(dataset, name, city)`.
5. **`Defect`**: `id`, `dataset`, `origin`, `siteId`, `officerId?`, `contractorId?`, `category`, `status`, timestamps. Composite FKs to `RoadSegment`, `User`, `Contractor` scoped by `dataset`. Unique `(id, siteId, dataset)`.
6. **`Report`**: `id`, `dataset`, `origin`, `siteId`, `reporterId?`, `defectId?`, `requestId?`, `observedAt`, `description`, `photoKey`, `status`, timestamps. Unique `(reporterId, requestId)` for idempotency; composite FK `(defectId, siteId, dataset) -> Defect`.
7. **`Repair`**: `id`, `dataset`, `origin`, `siteId`, `defectId?`, `officerId?`, `contractorId?`, `completedAt`, `notes`, `photoKey?`, `status`, timestamps. Partial unique index `one_pending_claim` on `("defectId") WHERE "status" = 'SUBMITTED'`.
8. **`Inspection`**: `id`, `dataset`, `defectId`, `inspectorId`, `scheduledAt`, `inspectedAt?`, `findings?`, timestamps.
9. **`Verification`**: `id`, `dataset`, `repairId`, `reviewerId`, `role`, `decision`, `notes`, `createdAt`. Unique `(repairId, reviewerId)` and partial unique index `one_inspector_decision` on `("repairId") WHERE "role" = 'INSPECTOR'`.
10. **`Image`**: `id`, `dataset`, `uploaderId`, `reportId?`, `repairId?`, `storageKey` (`@unique`), `mimeType`, `byteSize`, `createdAt`. Constraint `one_evidence_parent` CHECK (`num_nonnulls("reportId", "repairId") = 1 AND "byteSize" > 0`).
11. **`Notification`**: `id`, `dataset`, `userId`, `defectId?`, `message`, `createdAt`, `readAt?`.
12. **`ActivityLog`**: `id`, `dataset`, `actorId`, `defectId?`, `action`, `targetId?`, `createdAt`.

---

## 5. Current API Endpoints

### Express API (`apps/api/src/*`, mounted under `/api`)
| Method & Path | Access | Behaviour |
| --- | --- | --- |
| `GET /api/health` | Public | Checks PostgreSQL query, writable `UPLOAD_DIR`, and FastAPI `/health` (1500ms timeout); returns 200 if DB+storage healthy (even if vision offline), else 503. |
| `GET /api/dashboard` | Public | RepeatableRead transaction returning dataset counts (`roads`, `reports`, `pending`, `repairs`) and 5 most recent reports. |
| `GET /api/sites` | Public | Lists all `RoadSegment` sites in active dataset (live enforces `origin: 'submitted'`). |
| `GET /api/sites/:id/history` | Public | Returns public `site` details and reverse-chronological dated report/repair summary events (no photos or user PII). |
| `POST /api/auth/register` | Public (rate-limited) | Strict Zod validation, rejects `@roadwatch.test` and extra fields, bcrypt hash (cost 11), creates `CITIZEN`, creates `Session` + `ActivityLog`, sets 7-day `HttpOnly` cookie. |
| `POST /api/auth/login` | Public (rate-limited) | Validates credentials with constant-time dummy hash fallback, enforces `allowed(user)`, issues cookie & revokes prior cookie session. |
| `GET /api/auth/session` | Public | Returns `{ user: User | null }` after verifying JWT + active DB session. |
| `GET /api/auth/me` | Protected (any role) | Returns `{ user }` or `401`. |
| `PATCH /api/auth/profile` | Protected (any role) | Updates `name` and `city`, logs `EDIT_PROFILE`. |
| `POST /api/auth/logout` | Public/Session | Revokes DB session, logs `LOGOUT`, clears cookie (`204`). |
| `GET /api/notifications` | Protected (any role) | Returns latest 15 notifications for `user.id`. |
| `POST /api/notifications/read` | Protected (any role) | Marks all unread notifications for `user.id` read (`204`). |
| `GET /api/cases` | Protected (any role) | Role-filtered defects via `visibleCases(user)` plus role-appropriate `contractors`, `inspectors`, `officers` lists. |
| `POST /api/reports` | Protected (`CITIZEN`) | Multipart upload (`photo` + JSON `details`), idempotent on `(reporterId, requestId)`, re-encodes photo via `sharp`, creates/links `RoadSegment`, auto-assigns same-city (or fallback) active officer, creates `Defect`, `Report`, `Image`, `ActivityLog`, `Notification`. |
| `POST /api/cases/:id/repairs` | Protected (`MUNICIPAL_OFFICER`) | Multipart completion evidence upload; requires assigned active contractor and status `ASSIGNED` or `REWORK`; creates `Repair` (`SUBMITTED`), `Image`, sets defect `AWAITING_REVIEW`. |
| `POST /api/cases/:id/actions` | Protected (action-scoped) | `officer` (`ADMINISTRATOR`), `contractor` (`MUNICIPAL_OFFICER` — also promotes `PENDING` reports on defect to `CONFIRMED`), `schedule` (`MUNICIPAL_OFFICER` — future IST time), `inspect` (`INSPECTOR`), `verify` (`INSPECTOR` approves/rejects claim; `CITIZEN` owner submits feedback on `APPROVED` repair). |
| `GET /api/images/:id` | Protected (any role) | Enforces `visibleCases(user)` against the parent defect before reading `.jpg` from `UPLOAD_DIR/<dataset>/`. |
| `GET /api/admin/users` | Protected (`ADMINISTRATOR`) | Lists all users in active dataset. |
| `PATCH /api/admin/users/:id` | Protected (`ADMINISTRATOR`) | Updates `role` (blocks self & seeded users) or `active` (blocks self, officers with open defects, inspectors with uninspected visits); revokes target's active sessions. |
| `POST /api/admin/contractors` | Protected (`ADMINISTRATOR`) | Creates contractor firm in active dataset. |
| `PATCH /api/admin/contractors/:id` | Protected (`ADMINISTRATOR`) | Updates contractor name/city or `active` toggle. |
| `GET /api/admin/analytics` | Protected (`ADMINISTRATOR`) | Returns contractor assignment/approved-repair counts and city report/approved-repair aggregates. |

### Python Vision Service (`services/vision/app/main.py`, port `8100`)
- `GET /health`: Returns `{"ready": True, "opencv": cv2.__version__, "detector_loaded": False}`. No analysis/upload endpoints implemented yet (Phase 5).

---

## 6. Local Environment & Command Execution Results

| Command | Result | Details Observed |
| --- | --- | --- |
| `npm ci` | **Passed** (outside sandbox) | Initial sandboxed attempt failed (`ENOTFOUND` on uncached `sharp`/tarballs and `EPERM` on workspace `symlink`). Outside sandbox: added 403 packages in 35s; npm 11.21.3 printed `allowScripts` warnings for 6 packages (`@embedded-postgres/windows-x64`, `@prisma/engines`, `bcrypt`, `esbuild`, `prisma`, `sharp`), though all verified native bindings (`bcrypt`, `sharp`, `esbuild`, `embedded-postgres`, `postgres.exe`, `initdb.exe`) loaded cleanly. |
| `npm run setup` | **Failed** (exit code 1) | Created `.venv`, then `pip install -r services/vision/requirements.txt` failed building `numpy==2.2.6` from sdist on host **Python 3.15.1** because no `cp315` wheel exists and no C compiler (`cl`/`gcc`/`clang`) is installed. |
| `npm run build` | **Passed** (exit code 0) | Prisma Client 7.8.0 generated in 166ms; `@roadwatch/contracts`, `@roadwatch/api`, and `@roadwatch/web` (`tsc --noEmit && vite build`) built cleanly in 7.56s. |
| `npm test` | **Partial Fail** (Node 4/4 passed; Python failed) | `@roadwatch/api` ran 4 tests across `auth.test.ts` and `foundation.test.ts` against isolated embedded PostgreSQL 17 and passed in 18.92s. `node scripts/vision-tests.mjs` failed with `ModuleNotFoundError: No module named 'fastapi'`. |
| `npm run test:e2e` (default) | **Failed** (0/9) | Failed without `CHROMIUM_PATH` because Playwright's bundled headless browser is not installed (`npx playwright install` not run) and `playwright.config.ts` checks Linux `/usr/bin/chromium`. |
| `npm run test:e2e` (`CHROMIUM_PATH` = system Chrome) | **Passed on re-run** (9/9 in 56.2s) | First run hit a 60s click timeout in test 2 (`auth.spec.ts:54`, 8/9 passed); targeted re-run of test 2 passed (27.6s), and full re-run passed **9/9** in 56.2s across 360px, 390px, and 1440px viewports (with Vision offline). |
| `npm run dev:demo` | **Started & Verified** | PostgreSQL 17 ready on `55432`, 2 migrations applied, 4 demo accounts + 6 cases seeded across Ghaziabad/Noida/Delhi, Express API ready on `4100`, Vite ready on **`http://localhost:3000/`**. Vision offline (`No module named uvicorn`), rest of stack operational. Live Chrome verification confirmed `h1`, Recharts SVG, 16 loaded OpenStreetMap tiles, 6 map markers, 0 broken images, 0 page errors, and 0 horizontal overflow at 390px. |

---

## 7. Feature Verification Matrix (23 Items)

| # | Feature | Status | Code & Runtime Verification Notes |
| --- | --- | --- | --- |
| 1 | Landing page (`/`) | **Working** | `Home.tsx`, `home.css`: hero, lifecycle sprite (`lifecycle.webp`), features, FAQ `<details>`, header/footer, mobile menu. Verified live at 360/390/1440px. |
| 2 | Registration (`/register`) | **Working** | Citizen-only (`CITIZEN`), strict schema, blocks `@roadwatch.test`, bcrypt + 7d HttpOnly cookie. Verified in `auth.test.ts`, `auth.spec.ts`. |
| 3 | Login (`/login`) | **Working** | Canonical email, dummy-hash timing mitigation, rate limiter (30/15m), demo email selector. Verified in `auth.test.ts`, `auth.spec.ts`, live UI. |
| 4 | Logout | **Working** | Revokes DB session, clears cookie, wipes Query cache, redirects to `/login`. Verified in `auth.test.ts`, `auth.spec.ts`. |
| 5 | Citizen dashboard (`/dashboard`, `/my-reports`) | **Working** | `/dashboard` displays real PostgreSQL counts, recent 5 reports, role quick links, Recharts `StatusChart`. Citizen personal queue on `/my-reports`. |
| 6 | Officer dashboard (`/my-reports`) | **Working** | Role-adapted as *Assigned complaints*; status filter, contractor assignment, IST inspection scheduling, repair photo/notes submission. |
| 7 | Inspector workflow (`/my-reports`, `/repair-verification`) | **Working (Phase 2 scope)** | Record findings on assigned `Inspection`s; approve or reject `SUBMITTED` repair claims. Report-level confirmation / duplicate marking (`DUPLICATE`/`REJECTED` review) is pending Phase 3. |
| 8 | Admin dashboard (`/admin`, `/my-reports`, analytics) | **Working** | User role/active toggles with session revocation, contractor CRUD/toggle, all-complaint officer assignment, contractor/city counts. `Recurrence Analytics` is currently city report/repair volume only (Phase 3+ pending). |
| 9 | Complaint submission (`/report-damage`) | **Working** | Citizen-only form, existing/new road segment, category, description, photo upload, idempotent `requestId`, receipt view. Verified in `auth.test.ts`, `auth.spec.ts`. |
| 10 | Image upload | **Working** | Multer 5 MB limit, Sharp decode/EXIF strip/resize <=1920px/JPEG re-encode, atomic DB+disk cleanup, auth-checked `GET /api/images/:id`. |
| 11 | GPS selection (`Report.tsx`) | **Working (manual + browser Geolocation)** | "Use current location" calls `navigator.geolocation.getCurrentPosition` with timeout/denied fallback + manual lat/lon inputs. Manual entry tested in E2E; browser geolocation prompt not automated in headless run. |
| 12 | Live map (`/live-map`) | **Working** | Leaflet + OSM attribution, 6 circle markers, bounds fit, site search filter, `?site=` deep link, 7.5s offline tile fallback + retry. Clicking map pins shows tooltip only (does not sync list selection). |
| 13 | Nearby road matching (`Report.tsx`) | **Working (client-side)** | Client-side Haversine (`metres()`) suggests existing sites within 25 m when coordinates are entered. Verified in `auth.spec.ts:75`. No server-side matching or inspector verification yet. |
| 14 | Contractor assignment | **Working** | Municipal officer assigns active contractor, moves defect to `ASSIGNED`, confirms `PENDING` reports. Verified in `auth.test.ts`, `auth.spec.ts`. |
| 15 | Repair submission | **Working** | Municipal officer uploads completion photo + notes (`POST /api/cases/:id/repairs`); requires active contractor & `ASSIGNED`/`REWORK`. Verified in `auth.test.ts`, `auth.spec.ts`. |
| 16 | Inspection approval | **Working** | Inspector approves `SUBMITTED` claim (`Repair -> APPROVED`, `Defect -> REPAIRED`). Verified in `auth.test.ts`, `auth.spec.ts`. |
| 17 | Inspection rejection | **Working** | Inspector rejects `SUBMITTED` claim (`Repair -> REJECTED` preserved in history, `Defect -> REWORK`). Verified in `auth.test.ts` (not exercised in E2E). |
| 18 | Citizen feedback | **Working** | Reporting citizen records separate `Verification` (`APPROVE`/`REJECT`) on an `APPROVED` repair without mutating repair/defect state. Verified in `auth.test.ts`, `auth.spec.ts`. |
| 19 | Notifications | **Working** | Topbar bell menu loads latest 15 notifications and marks all read (`POST /api/notifications/read`). No unread count/badge dot on the bell button itself. |
| 20 | Database persistence | **Working** | PostgreSQL 17 cluster in `.local/pg17` survives API and DB restarts without data loss. Verified in `foundation.test.ts`, `auth.test.ts`, `dev:demo`. |
| 21 | Profile and settings (`/settings`) | **Working** | Embedded `Profile.tsx` updates name & city (`PATCH /api/auth/profile`), logout button, light/dark toggle, live service health card. Verified in `auth.spec.ts`, live UI. |
| 22 | Mobile responsiveness | **Working** | Verified across all 13 routes at 360px, 390px, and 1440px in E2E + live Chrome check with 0 horizontal overflow (`scrollWidth <= innerWidth`), responsive drawer, and stacked grids. |
| 23 | Light and dark themes | **Working** | `ThemeProvider` persists `rw-theme` in `localStorage` and toggles `.dark` on `<html>`. Verified in `phase-one.spec.ts`. Minor dark-mode contrast gap on hardcoded Tailwind badges in `Cases.tsx` and `Dashboard.tsx`. |

---

## 8. Summary of Gaps, Bugs, Dependency & Windows Issues, and Technical Debt

### Partially Implemented & Missing Features (Aligned with Pending Roadmap)
- **Recurrence & Durability Engine (Phase 3):** No repair cycles, confirmed-recurrence rules, duplicate report linking, `floor((firstObservedAt - completedAt)/86400000)` elapsed-day calculations, or inspection priority ordering exist yet. `Report.status` (`DUPLICATE`, `REJECTED`) is never set by any API route; `CONFIRMED` is only set implicitly when an officer assigns a contractor.
- **Unified Map/Dashboard Filtering & Sync (Phase 4):** `/dashboard`, `/live-map`, and `/road-history` lack shared city/status/recurrence filters, and clicking a Leaflet marker on `/live-map` only opens a tooltip rather than selecting the site in the right-hand panel.
- **OpenCV Image Analysis Integration (Phase 5):** `services/vision` only exposes `GET /health`; Express does not send uploaded images to FastAPI, and `Image` has no stored dimension/blur/quality metrics yet.
- **Admin Recurrence Analytics (`Analytics.tsx`):** Currently displays city report and approved repair counts only.

### Existing Bugs & UX/Logic Edge Cases Found in Code
1. **Stale Seed Inspection on Already-Repaired Demo Site ([seed.ts](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/api/src/seed.ts#L163-L169)):** For `i === 3` (`Indirapuram Main Road`, status `REPAIRED`), `seed.ts` creates an uncompleted `Inspection` (`scheduledAt: day(1)` in the past, `inspectedAt: null`), leaving an overdue open inspection on a closed/repaired road.
2. **Missing State Guards on `schedule` and `officer` Actions ([cases.ts](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/api/src/cases.ts#L241-L288)):** Admins can reassign `officer` and officers can schedule inspections on already `REPAIRED` cases; `Cases.tsx` also keeps rendering the `Schedule inspection` form on `REPAIRED` defects.
3. **Stale Local Role State in Admin User Row ([Admin.tsx](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/web/src/pages/Admin.tsx#L11-L50)):** `const [role, setRole] = useState(item.role)` does not reset if `accounts` refetches or if a role change fails with `409` ("Reassign open complaints first").
4. **Inconsistent `landmark` Empty String Storage ([Report.tsx](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/web/src/pages/Report.tsx#L67) / [contracts](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/packages/contracts/src/index.ts#L77)):** Blank landmark submits `""` into nullable `RoadSegment.landmark` instead of `null`.
5. **Hardcoded Light-Mode Badge Colours ([Cases.tsx](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/web/src/pages/Cases.tsx#L298-L302), [Dashboard.tsx](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/web/src/pages/Dashboard.tsx#L40-L62)):** Status tags (`!bg-green-50 !text-green-800`, `!bg-orange-50 !text-orange-800`) and dashboard icon pills (`bg-blue-50`, `bg-amber-50`, `bg-green-50`, `bg-violet-50`) lack `dark:*` variants.
6. **Landing Feature Links for Unauthorized Roles ([Home.tsx](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/web/src/pages/Home.tsx#L31-L40)):** Feature cards link directly to role-restricted `/repair-verification` and `/recurrence-analytics`, leading officers or citizens to `Access restricted` screens.
7. **Missing Unread Indicator on Bell Icon ([Shell.tsx](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/web/src/components/Shell.tsx#L149-L157)):** Users only see unread notification styling after opening the bell dropdown.
8. **Production Reverse-Proxy Headers ([app.ts](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/api/src/app.ts), [auth.ts](file:///C:/Users/rahul/Desktop/PARAKRAM%202026/PARAKRAM-2026/apps/api/src/auth.ts#L53-L60)):** `app.set('trust proxy', ...)` is unset, so `express-rate-limit` behind a production reverse proxy would bucket all clients under the proxy IP.

### Dependency Problems
1. **Python 3.15 vs `numpy==2.2.6` (`services/vision/requirements.txt`):** Blocks `npm run setup`, `npm test` (vision half), and FastAPI runtime on machines running Python 3.15 without C++ build tools.
2. **`.venv` Broken Partial Creation Masking (`scripts/setup.mjs` & `scripts/dev.mjs`):** `setup.mjs` creates `.venv` before `pip install` fails, so `dev.mjs` sees `.venv\Scripts\python.exe` exists and skips failing early, starting with Vision permanently offline.
3. **npm 11 `allowScripts` Warnings:** npm `11.21.3` warns on 6 packages with install scripts not approved via `allowScripts` (all native modules loaded properly here, but future npm policies could disable unapproved scripts).
4. **Prisma WASM Experimental Warning:** `@prisma/schema-engine-wasm` emits Node `ExperimentalWarning: Importing WebAssembly module instances` on every migration/startup.

### Windows 11 Compatibility Issues
1. **`playwright.config.ts` Executable Fallback:** Only checks `/usr/bin/chromium` (Linux). Windows needs `npx playwright install chromium` or `CHROMIUM_PATH` pointing to Chrome/Edge.
2. **Orphaned `.local/e2e-*` Directories (`scripts/dev.mjs`):** On Windows, Playwright `webServer` teardown terminates the process without triggering Node's `SIGTERM` cleanup callback, leaving `.local/e2e-*` Postgres clusters behind after every `npm run test:e2e` run.
3. **Workspace Symlink `EPERM` in Restricted Shells:** `npm ci` workspace linking (`@roadwatch/web`, `@roadwatch/api`, `@roadwatch/contracts`) fails with `EPERM, syscall symlink` inside restricted Windows sandboxes.
4. **POSIX File Permissions Ignored:** `0o700` / `0o600` flags in `database.mjs`, `dev.mjs`, `evidence.ts`, and `seed.ts` are no-ops on Windows NTFS.
5. **`scripts/setup.mjs` `npm_execpath` Assumption:** Running `node scripts/setup.mjs` directly outside `npm run setup` fails because `process.env.npm_execpath` is `undefined`.

### Technical Debt
- `apps/api/src/cases.ts` (421 lines) combines site history, report intake, repair uploads, notifications/activity logging, and all 5 case actions in one module; it will benefit from splitting into domain services once Phase 3 recurrence logic is introduced.
- `apps/web/src/pages/Cases.tsx` (411 lines) mixes citizen tracking, officer assignment/repair upload, inspector findings/verification, and admin officer assignment in one deeply nested component.
- `Report.tsx` computes Haversine matching solely on the client against the full `/api/sites` list; server-side bounding-box + Haversine query will be needed as site count scales.
- No ESLint or automated test for `apps/web` unit components outside Playwright E2E.

---

## 9. Recommendations for Phase 3 Onward

1. **Unblock Python Environment First (Before Phase 5 / Full `npm test`):** Install Python 3.12 (e.g., via `uv python install 3.12` or python.org 3.12) or update `venv.mjs` / `setup.mjs` to select Python 3.12 cleanly and verify `.venv` packages before `dev.mjs` treats Vision as ready.
2. **Harden Windows E2E & Cleanup:** Add Windows Chrome/Edge fallback paths or document `npx playwright install chromium` for Windows, and sweep stale `.local/e2e-*` directories at `--e2e` startup or via Playwright `globalTeardown`.
3. **Implement Phase 3 Domain Rules Server-Side:** Add explicit report triage (`CONFIRMED`, `DUPLICATE`, `REJECTED` with duplicate-target reference), verified site-match tracking, deterministic repair-cycle recurrence calculation (`floor((observedAt - completedAt) / 86400000)`), and priority queue sorting inside transactional/service helpers in `apps/api`, backed by unit + integration tests matching the Indiranagar 18-day worked example.
4. **Add Dedicated Image & Analytics Modularity:** Keep `Cases.tsx` and `cases.ts` modular before adding Phase 3 recurrence fields, Phase 4 filter query keys, and Phase 5 OpenCV image quality persistence.
