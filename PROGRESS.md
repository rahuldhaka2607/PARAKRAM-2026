# RoadWatch AI development checklist

**Status** · Phase 2 implementation complete. Authentication, PostgreSQL persistence and role workflows are in place. See [local setup](README.md) for commands and [the architecture](docs/ARCHITECTURE.md) for planned workflows.

## Completed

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

## Pending

### Phase 3 · Repair history

- [ ] Extend review to confirm location matches and duplicate observations. Derive repair cycles, recurrence intervals and inspection priority reasons.
- [ ] Test a first report, ambiguous locations, a same-day event, late review, duplicate, second repair and no recurrence.
- [ ] Check concurrent actions and confirm the worked example yields one recurrence after 18 days.

### Phase 4 · Map and dashboard

- [ ] Extend the map, site list and dashboard with shared filters, timeline navigation and invalidation after writes.
- [ ] Reconcile counts and median sample size against persisted events. Test empty results, failed tiles, denied GPS and refresh after writes.

### Phase 5 · Image evidence

- [ ] Connect genuine OpenCV measurements. Show analysis status and omit unavailable predictions.
- [ ] Test a valid image, malformed image, absent detector and service timeout. Verify the saved report remains reviewable.

### Phase 6 · Rehearsal

- [ ] Verify every visible control, keyboard navigation, mobile and desktop layouts, and loading, success, empty and error states.
- [ ] Rebuild, restart and run the complete regression suite. Check secrets, demo labels and persistence.
- [ ] Document the demo setup and recovery steps. Rehearse twice, including a run without tiles or vision.

### Later analytics

- [ ] Define the evidence and sample size needed for durability comparisons. Contractor analytics currently show assignments and approved repair counts.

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

## Known issues and risks

- The Cloud browser cannot reach OpenStreetMap tiles. The offline panel, site list and retry control were verified. Check online tiles on the presentation network before the demo.
- This environment lacks a native Prisma download route. The pinned Prisma WebAssembly migration engine works here with Node 24.5+ and emits an experimental import warning.
- Seed evidence uses labelled illustrations. Use locally supplied, non-identifying photos to demonstrate actual uploads.
- The administrator recurrence page reports city volumes only. Confirmed recurrence and durability intervals need Phase 3 review rules.
- Email uniqueness applies across a database. Use different test emails for live and demo registration when they share a development database.
- No pretrained detector has been selected. The proposed baseline measures image quality only.
