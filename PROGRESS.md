# RoadWatch AI development checklist

**Status** · Phase 1 complete. Guest navigation and the service foundation are ready. See [local setup](README.md) for commands and [the architecture](docs/ARCHITECTURE.md) for planned workflows.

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
- [x] Read dashboard counts, recent reports and site locations from PostgreSQL via Express. Separate demo and live reads. No data is seeded on startup.
- [x] Support Leaflet with OpenStreetMap attribution, site list and tile failure recovery. Display service status and unavailable feature explanations.
- [x] Document startup and verify the build, browser layouts, restart, persistence, missing configuration and degraded service behaviour.

## Pending

### Phase 2 · Reporting

- [ ] Implement JWT authentication, bcrypt password hashing, role checks and explicit labelled demo fixtures. Extend dataset isolation to writes and files.
- [ ] Add location entry, nearby candidates, photo validation, report submission, receipts and site history.
- [ ] Test invalid uploads, repeat submissions, access boundaries, dataset isolation and reopening saved evidence.

### Phase 3 · Repair history

- [ ] Implement reviews, duplicate handling, repair completion, cycle history and inspection reasons.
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

### Other features awaiting backend work

- [ ] Connect My Reports, notifications and profile editing to authenticated accounts.
- [ ] Define contractor attribution and the evidence needed for comparisons before enabling contractor analytics.
- [ ] Add administrator workflows after the authorisation model is in place.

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

## Known issues and risks

- The Cloud browser cannot reach OpenStreetMap tiles. The offline panel, site list and retry control were verified. Check online tiles on the presentation network before the demo.
- This environment lacks a native Prisma download route. The pinned Prisma WebAssembly migration engine works here with Node 24.5+ and emits an experimental import warning.
- Login, registration, report submission, verification and administration are intentionally unavailable in the guest build. The display counts are real database reads. The browser chart test uses an isolated fixture.
- No pretrained detector has been selected. The proposed baseline measures image quality only.
