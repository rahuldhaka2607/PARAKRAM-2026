# RoadWatch AI · Phase 11.1 audit

**Every Repair Has a History.** Independent baseline for PARAKRAM 2026, reviewed on 22 December 2026 (Cloud host clock, UTC).

| Decision | Evidence |
| --- | --- |
| Tested revision | [`364080cba0ac45bd99c2f193c063647a8c693de2`](https://github.com/rahuldhaka2607/PARAKRAM-2026/commit/364080cba0ac45bd99c2f193c063647a8c693de2) · Phase 10 handover |
| Synchronization | The local branch was `work` with a clean tree. After fetching, HEAD, `origin/main` and GitHub's advertised `refs/heads/main` agreed. The audit documentation follows that revision. |
| Readiness | **Demo running with limitations. Hold public release.** Fix public data exposure, incorrect rates and inconsistent case decisions first. |
| 34 features | **19 verified working, 15 partially working**, 0 implemented but unverified, 0 broken end to end, 0 missing. The table defines the tested scope of each verdict. |
| 24 findings | **0 P0 · 6 P1 · 16 P2 · 2 P3**. These include 23 application findings and one P2 automated test defect. |
| Checks | Install, setup, build, 15/15 Node and 8/8 Python tests passed. **17/18 Chromium tests passed**. One dashboard assertion failed. |
| Change boundary | Documentation only. No application, dependency manifest, migration, committed test, UI or seed changes. No existing database reset, public deployment or Phase 11.2 implementation. |

## How to read the evidence

The review covered [AGENTS.md](AGENTS.md), [README](README.md), [PROGRESS](PROGRESS.md), [PROJECT_AUDIT](PROJECT_AUDIT.md), [HANDOFF](HANDOFF.md), [FINAL_HANDOVER](FINAL_HANDOVER.md), the [architecture](docs/ARCHITECTURE.md), [implementation plan](docs/IMPLEMENTATION_PLAN.md), remaining project docs, environment template, workspace manifests, schema and all eight SQL migrations. I compared those records with the web, API, shared contracts, vision service, launch scripts and tests at the revision above. Historical results belong to their original environments.

- **Suite** refers to the checked-in [API tests](apps/api/test), [vision tests](services/vision) and [Playwright specs](tests/e2e). The browser references below shorten `phase-seven.spec.ts` to “E7”, and so on. “Auth” means [auth.spec.ts](tests/e2e/auth.spec.ts).
- **Probe** refers to an additional browser interaction, fixture calculation or API read/write on a disposable database. The findings below describe the input, observed result and expected behavior. Temporary harnesses, local logs and screenshots stay outside version control. The visual review is recorded below.
- **Review** identifies a conclusion from source or a deployment prerequisite. I did not include unmeasured performance, speculative risks or external service availability in the defect counts.

## Reproduction and actual results

Linux, non-root account, Node 24.22.3, npm 11.19.1, Python 3.12.14, PostgreSQL 17, Prisma 7.8.0, Vite 7.3.8, OpenCV 5.1.0, Playwright 1.66.1 and system Chromium 156.0.8078.79. The environment already had a browser, a Python virtual environment and a persistent demo database. I stopped the previous development launcher cleanly before installing and restarted the stack through the repository script. npm used a writable cache under ignored `.local`.

Run the following in order at the repository root with the [documented prerequisites](README.md). The last command stays in the foreground.

| Command | Actual result |
| --- | --- |
| `npm ci` | Exit 0. Installed 446 packages in 15 s. npm reported six packages with install scripts missing from the npm approval list. Installation completed. This did not establish dependency security. |
| `npm run setup` | Exit 0. Prepared Python dependencies, generated the Prisma client and built shared contracts. |
| `npm run build` | Exit 0. Generation, contracts, API TypeScript and web build passed. Vite bundling took 6.61 s. |
| `npm run test` | Exit 0. Node/PostgreSQL **15 passed, 0 failed, 0 skipped** in 50.08 s. Python vision **8 passed** in 0.217 s. |
| `npm run test:e2e` | **Exit 1**. One Chromium worker ran all 18 tests in 2.8 min. 17 passed and one failed in [phase-four.spec.ts, line 37](tests/e2e/phase-four.spec.ts#L37). The earlier Phase 10 result of 18/18 was not reproduced. |
| `npm run dev:demo` | Running. Generated client, opened the existing PostgreSQL cluster with zero pending migrations, loaded four fictional accounts and six synthetic cases, started FastAPI, Express and Vite. |

**Browser failure, P2-15.** Filter the dashboard to Ghaziabad, open **Open complaints**, then look for “Mohan Nagar Link Road, Ghaziabad”. The URL had already changed to the active-filter map. Playwright still saw two dashboard elements with that text, in the queue and the activity feed. Its strict locator failed before the remaining assertions. The delayed route exit in [Shell.tsx](apps/web/src/components/Shell.tsx) is consistent with that timing.

A separate Playwright probe waited for the road **button** in the destination view. It verified the filtered route, road result, width, a critical report submission, the count changing from 6 to 7, persistence after reload and the severity drill-down. This narrows the failure to test synchronization in this run. The original suite result stays **17/18**.

**Isolation and persistence.** The API suite used disposable PostgreSQL data. The foundation test applied migrations, restarted the database, reran migration checks and verified stored records and dataset separation. Playwright used the dedicated demo test stack on ports 3100/4200/8200/55434. Additional fixtures used fresh temporary databases, including a separate stack on 3200/4300/8300/55435. Fresh clusters applied all eight migrations. Guided demo resets, extra reports, synthetic review text, volume fixtures and artificial error responses were confined to test runs. No migration or database connection error was observed during application verification.

### Running demo

| Check | Observation |
| --- | --- |
| Service chain | FastAPI health on port 8100, Express health on 4100 and the Vite proxy on 3000 responded successfully. The API reported a healthy database, storage and vision service in the demo dataset. Embedded PostgreSQL was on 55432. Browser uploads also reached the analysis endpoint in isolated tests. |
| Browser | The React dashboard rendered in shared Cloud desktop Chromium. It showed 6 reports, 4 open complaints, 2 verified repairs and 0 confirmed recurrences. The median observed interval was unavailable with no qualifying sample. |
| Stored records | Six sites, six defects and six reports across Ghaziabad, Noida and Delhi. Four repair submissions comprised two approved, one awaiting a decision and one rejected. ₹3,90,000 is the sum of **recorded amounts across statuses**. Payment and actual public expenditure cannot be inferred from it. |
| Inspection and health | Five roads scored and one had insufficient data. There was one pending inspection and zero overdue in this baseline. The Indirapuram seed includes a completed inspection. Use these observed counts when rehearsing. |
| Public surfaces | Tracking returned six entries, the guide returned seven steps, the roads CSV had a header and six data rows, and the public PDF returned HTTP 200 with extractable text. See P2-07 for pagination. |
| Limits | OpenStreetMap tile requests failed in this network. The offline panel and road list worked. The optional detector was unloaded. Only SSH was configured for Cloud access, with no HTTP preview URL to verify. The running development stack is local to this environment. |

## Architecture and behavior

| Layer | Implementation and responsibility |
| --- | --- |
| Browser | [React 19 SPA](apps/web/src/main.tsx), Vite, TypeScript, React Router 7, TanStack Query, Tailwind 4, Radix/shadcn-style controls, Lucide and Framer Motion. Recharts renders metrics. Leaflet uses OSM tiles with an offline view. The route shell, theme, language and session providers wrap lazy-loaded screens. |
| Contracts | npm workspaces share [@roadwatch/contracts](packages/contracts/src/index.ts) types, role/status vocabularies and Zod validation. The server remains responsible for authorization. |
| API | [Express 5](apps/api/src/app.ts) handles the same-origin JSON and multipart API. Auth/session, administration, case transitions, evidence, accountability, analytics, PDF generation, search, notifications and the demo guide are separate TypeScript modules. Prisma 7 with PostgreSQL persists changes. |
| Data | The [Prisma schema](apps/api/prisma/schema.prisma) has 14 models. A stable RoadSegment (SQL Site) groups Defects, Reports and Repairs. ReportSupport records endorsements. Contractor, Inspection, Verification and RepairDocument record work and review. Image belongs to one evidence parent. User, Session, Notification and ActivityLog preserve identity and events. |
| Integrity | [Eight migrations](apps/api/prisma/migrations) cover foundation, accounts/work, memory, severity, image analysis, expenditure, accountability and notifications. Dataset-scoped keys, report request uniqueness, partial indexes for submitted work and decisions, and image parent constraints protect writes. Demo/live separation and record origin are distinct concerns. |
| Evidence | [Multer and Sharp](apps/api/src/evidence.ts) validate and normalize photos to JPEG. Files live under configured private storage with database metadata. The API calls [FastAPI/OpenCV](services/vision) with a timeout. PDFKit and QRCode produce downloadable reports and passport links. CSV generation includes formula escaping. |
| Operations | [Setup](scripts/setup.mjs) prepares development tools. [The development launcher](scripts/dev.mjs) coordinates Prisma generation, embedded or configured PostgreSQL, migrations, optional demo data, vision, API and web. The pinned WebAssembly migration engine emitted an experimental import warning and worked. [Compose](compose.yaml) supplies the database only. |

### Request paths and roles

- Guests can open the dashboard, site list, history, public passport, tracking and public exports. The browser reads `/api/dashboard`, `/api/sites`, `/api/sites/:id/history`, `/api/sites/:id/passport`, `/api/track` and `/api/analytics/overview`. Field selection matters even for public pages that hide details visually.
- Users share a dashboard. Role-specific work appears in case lists, verification, inspection, accountability and admin screens. Citizens register, submit reports and evidence, support reports and give feedback. Officers manage assigned work, contractors and completion evidence. Inspectors review evidence, record decisions and assess recurrence. Administrators manage accounts, assignments, contractors and restricted analytics.
- [Case routes](apps/api/src/cases.ts) handle nearby matches, reports, support, review, repairs and actions. [Accountability routes](apps/api/src/accountability.ts) add warranties, protected documents, inspections, feedback and a queue. [Phase 8 routes](apps/api/src/phase8.ts) handle notification reads, tracking, search and the repeatable demonstration. Client route guards complement server checks. The forbidden destinations in P2-04/05 remained protected.
- The dashboard, map and analytics use shared filters and server data. Mutation success invalidates most cached queries. [Analytics](apps/api/src/analytics.ts) constructs the filtered workspace, then [advanced analytics](apps/api/src/analytics-advanced.ts) calculates trends, spending, overdue work and contractor comparisons.

### Rules that affect interpretation

1. **Location.** A bounding box narrows candidates. Haversine distance in metres, direction, road context and existing work inform the suggestions. With default settings the search radius starts at 25 m, adds at most 35 m of reported inaccuracy and caps at 60 m. A nearby site can contain a distinct defect. Distance alone cannot establish recurrence.
2. **Repair memory.** [The recurrence engine](apps/api/src/recurrence.ts) orders approved work by completion. A qualifying report must be observed strictly after completion and before the next approved completion. The first confirmed observation determines the interval for a cycle. Pending review, rejected and duplicate reports have separate handling. Assignment can disrupt pending state, as shown in P1-06.
3. **Durability.** Elapsed whole days use the difference in milliseconds divided by 86,400,000 and rounded down, with hours for same-day events. The observation date determines the interval even if review comes later. The default band boundaries are 30, 90 and 180 days. Median calculations exclude cycles still under observation. Report the sample size. The interval cannot establish when a road actually failed or who was responsible.
4. **Health and risk.** [Health scoring](apps/api/src/health-risk.ts) combines severity, recurrence, delay, density and inspection evidence with default weights of 30/25/20/15/10. Available factors are reweighted. Coverage and a five-band score are shown. Inspection priority adds deterministic points for severity, repair proximity, pending and confirmed recurrence, age/overdue work and support. These are prototype indicators. They do not estimate probabilities or certify engineering condition.
5. **Evidence and AI.** The running service measured image sharpness and exposure and compared images using ORB feature matches and geometric alignment with RANSAC. File hashes and perceptual similarity flag possible reuse for review. Manual reporting remained available when analysis was offline. No pretrained ONNX weights were loaded. Pothole recognition, accuracy, predictive durability and automated workmanship judgments were **unverified**.

## Feature verification

**Verified working** means that the named workflow succeeded within the evidence given. **Partially working** means that it worked in part with an observed failure or an important environmental limit. **Implemented but unverified** would require code without runtime confirmation of the core flow. **Broken** means that the core workflow failed entirely. **Missing** means no implementation was found. Shared issues are recorded once in the defect register even where several rows refer to them.

| # | Feature | Verdict | Observed evidence and limits |
| ---: | --- | --- | --- |
| 1 | Landing page | Verified working | E1 and E9 exercised navigation, lifecycle steps, recurrence toggle and the 18-day example. Inspected all four widths. |
| 2 | Registration | Verified working | Auth created a citizen and entered the authenticated workspace. The API suite exercised account and dataset restrictions. |
| 3 | Login and logout | Verified working | Auth and API tests verified sign-in, session refresh, profile, access gates and revocation on logout. Returning to a map pin is covered under #10. |
| 4 | Citizen dashboard | Verified working | Auth and a new browser submission verified dashboard entry, My Reports, refreshed totals and persistence. Secondary panel failure handling is tracked separately in P2-14. |
| 5 | Municipal officer dashboard | Partially working | Auth and E10 covered assigned work, submission and reassignment. The officer queue still offered duplicate-only work and an inaccessible Verify action, P1-05 and P2-05. |
| 6 | Inspector dashboard | Verified working | Auth, E3, E7 and E10 exercised verification, inspection, accountability, confirmation and rejection from an inspector session. |
| 7 | Administrator dashboard | Verified working | Auth and E10 exercised restricted access, contractor creation, complaint monitoring and officer reassignment. Shared accountability navigation has P2-05. |
| 8 | Road damage reporting | Verified working | Auth, E10 and a browser probe covered invalid input, required photo, a valid mobile submission and a new critical report visible after reload. |
| 9 | GPS location selection | Verified working | E10 supplied browser coordinates 28.632800, 77.219700 with 12 m accuracy. E4 exercised denial and manual fallback. No physical GPS field test. |
| 10 | Manual location selection | Partially working | E4 dragged a pin. Entered coordinates and signed-in deep links worked. Signing in from a guest link lost both coordinates, P2-03. |
| 11 | Image upload | Verified working | API, Auth, E5 and E10 exercised upload validation, normalization, authorized retrieval and preview. Reuse coverage is a separate check under #12. |
| 12 | Duplicate complaint detection | Partially working | E3 and API tests distinguished support, extra evidence and separate defects. Duplicate-only work remained assignable, self-support increased priority and older image reuse was missed, P1-05 and P2-10/11. |
| 13 | Interactive live map | Partially working | E4's second test passed layers, clustering, movable pin, tile failure and mobile layout. The filtered list worked in a separate probe. Online tile rendering could not be verified in Cloud. |
| 14 | Contractor assignment | Partially working | The normal assignment path succeeded. Assigning duplicate-only work succeeded too, and assignment made recurrence views disagree, P1-05/06. |
| 15 | Repair evidence submission | Verified working | Auth, E5, E6, E7 and E10 exercised completion photos, recorded amounts, documents and resubmission after rejection. |
| 16 | Inspector approval and rejection | Verified working | Auth and E10 exercised both decisions, the rejected case returning for rework and subsequent officer resubmission. |
| 17 | Road Repair Memory | Partially working | E3, E7 and E9 displayed a persistent multi-stage history. A pending alert disagreed with its cycle after assignment, P1-06. |
| 18 | Recurrence detection | Verified working | E3 and recurrence tests covered inspector confirmation, concurrent review, excluded reports and one counted event per cycle. The filtered rate and pending display have separate findings. |
| 19 | Observed repair durability | Verified working | Recurrence and analytics tests covered same-day intervals, delayed review, multiple cycles, a confirmed 18-day interval and exclusion of unresolved observation periods. |
| 20 | Inspection priority | Partially working | Six-factor arithmetic, risk cards and follow-ups worked. A reporter added their own support points and a KPI omitted a repaired road with follow-up work, P2-10/16. |
| 21 | Road Health Score | Partially working | Default scores, bands, redistribution and insufficient coverage passed. Valid inspection-only weights with missing inspection data produced a false zero, P2-09. |
| 22 | Contractor analytics | Partially working | E6 and API tests verified restricted charts, amounts, CSV and ranking suppression below two eligible cycles. Filtered overview and contractor calculations use different cohorts, P1-02 and P2-08. |
| 23 | AI image quality analysis | Verified working | Python, API and E5 verified blur, low exposure, usable images, timeouts and manual fallback. Verdict covers measured quality only. The optional detector was unavailable. |
| 24 | Before-and-after comparison | Verified working | Vision and E5 checked matched and unrelated image pairs, comparison UI and fallback. A match alone cannot validate repairs. |
| 25 | Digital Road Passport | Partially working | E7 exercised passport, QR, timeline and document access. Public responses included review text, tracking lost older IDs and a valid passport had a false browser title, P1-01/04 and P3-01. |
| 26 | Repair warranty tracking | Partially working | E7 and API checks saved terms and documents and scheduled 7/30/90-day follow-ups. Pre-start observations triggered warranty review, P1-03. |
| 27 | Citizen verification | Verified working | Auth and E7 exercised participation after approval, feedback and requests for reinspection, separate from the inspector decision. |
| 28 | Notifications | Partially working | E8 covered the centre and read actions. Two citizen links hit restricted pages and unread items beyond 50 were inaccessible, P2-04/06. |
| 29 | PDF and CSV downloads | Partially working | E6/E8 and direct downloads verified CSV rows, escaping, PDF text and response types. Two PDFs had four extra footer-only pages each, P2-07. |
| 30 | Hindi and English support | Partially working | E8/E10 verified switching and persistence. The 390 px Hindi views retained English labels and analysis text, P2-13. |
| 31 | Dark and light themes | Verified working | E9 checked both themes across six widths. E10 verified persisted dark mode on reload. Three additional Hindi/dark screens rendered at 390 px. |
| 32 | Mobile responsiveness | Verified working | Mobile reporting and review worked. No document overflow across the 80 primary captures. Narrow search hints and control density need polish, P3-02. |
| 33 | Database persistence | Verified working | The foundation suite restarted a real cluster and verified persistence and dataset isolation. The existing demo reopened with zero pending migrations. |
| 34 | Demonstration mode | Partially working | E8 and probes exercised the repeatable seven-step flow on disposable data and the 18-day example. Two step dates contradicted the passport, P2-12. |

## Prioritized defects

P0 means a critical stop such as demonstrated widespread data loss or a completely unusable application. P1 affects confidentiality, evidence, workflow integrity or core public claims. P2 affects a narrower workflow, configuration, output or the reliability of verification. P3 covers minor presentation and usability issues. No P0 surfaced in these checks. Each ID counts one issue, regardless of how many screens it affects. References use the tested revision, with server paths relative to [apps/api/src](apps/api/src) and web paths relative to [apps/web/src](apps/web/src).

### P1 · High priority · 6

| ID | Reproduction and impact | Source and acceptance criterion |
| --- | --- | --- |
| P1-01 | **Public responses expose review data.** An inspector entered a synthetic marker in review notes. An unauthenticated passport response contained it even though the page withheld details. A public PDF printed inspection findings, and a separate overdue fixture populated `overdueInspections[].inspectorName` for a guest. The PDF did not print that same review marker. Free text can contain identifying or internal information. | [cases.ts](apps/api/src/cases.ts#L305) shares history and passport construction. See also `recurrence.ts:628–875`, `pdf-report.ts:587`, `analytics-advanced.ts:252`. Define permitted public fields explicitly. Assert the absence of private markers across JSON, timeline, search, exports and PDFs while retaining authorized staff detail. |
| P1-02 | **A filtered observed recurrence rate reached 200%.** Two earlier approved cycles had their first confirmed observations today. The fixture also included one approved repair completed today. Today's overview divided two confirmed cycles by one eligible repair. A misleading rate can distort comparisons. | [analytics.ts](apps/api/src/analytics.ts#L389) includes cycles by observation or completion. [analytics-advanced.ts](apps/api/src/analytics-advanced.ts#L44) divides by a different repair set and computes contractor figures separately. Define one eligible repair cohort for both parts of each rate. Show observation events separately. Test cross-month cases and zero denominators without clamping. |
| P1-03 | **Warranty review fires before coverage starts.** Set a one-month warranty starting tomorrow and confirm an observation dated today. The resulting cycle still required warranty review. | `accountability.ts:80` accepts the start date. `cases.ts:1184` and [recurrence.ts](apps/api/src/recurrence.ts#L326) (also line 437) check only expiry. Apply agreed start and end boundaries consistently to pending alerts, confirmed cycles and derived outputs. Test before, on and after both dates. |
| P1-04 | **An older complaint cannot be tracked by its exact ID.** A full complaint UUID returned one result, then zero after adding 81 more recent defects to the same test dataset. The original record still existed. | [phase8.ts](apps/api/src/phase8.ts#L290) takes 80 recent candidates before filtering. Match authorized IDs and codes in the database before limiting results. Test at least 81 newer records and maintain dataset isolation. |
| P1-05 | **A duplicate-only defect still accepts work.** Mark the only report on a defect as duplicate. For the same site the dashboard counted one open complaint while the officer active list contained two. Assigning a contractor to the duplicate returned HTTP 204 and moved it to `ASSIGNED`. | `cases.ts:1198–1248` updates the report. The active list and action path still accept the defect. Retain the original evidence and exclude work with no actionable reports from both lists and writes. Preserve defects with another valid report. |
| P1-06 | **Assignment changes the meaning of a pending recurrence.** Assign a contractor before the inspector reviews a possible recurrence. The summary still counted one pending review and the alert said `PENDING_REVIEW`, but the repair cycle said `UNDER_OBSERVATION`. Inspector confirmation remained a separate action. | [cases.ts](apps/api/src/cases.ts#L1440) changes pending report status on assignment. `recurrence.ts:319` requires both pending flags while line 426 uses a different condition. Preserve the review decision independently of assignment and reconcile all three views through confirmation or dismissal. |

### P2 · Medium priority · 16

| ID | Observed defect | Source and next check |
| --- | --- | --- |
| P2-01 | **Support receipts cannot be tracked.** “Track publicly” uses the support record ID. The lookup returned zero results for that ID and one for the returned defect ID. | `pages/Report.tsx:208–249`, `cases.ts:1120`. Test the receipt link through to the correct complaint after support. |
| P2-02 | **Complaint results mix case and road history.** A fresh complaint with no repair inherited latest status `APPROVED` and ₹1,45,000 from the previously repaired road. | `phase8.ts:508–556`, `pages/Track.tsx`. Derive complaint fields from the selected defect. Clearly label any separate whole-road figures. Verify two different defects on one site. |
| P2-03 | **Sign-in drops a selected location.** As a guest open `/report-damage?lat=28.61000&lon=77.30500` and sign in as a citizen. Both coordinate inputs were empty. The same URL filled them when already signed in. | `lib/session.tsx` and `pages/Auth.tsx:23` retain only the pathname. Carry the validated local destination and search parameters through authentication. |
| P2-04 | **Citizen notifications lead to restricted pages.** Recurrence and follow-up notifications linked to `/accountability` and `/inspections`. Both displayed “Access restricted” for the recipient. | `cases.ts:140–154`, `main.tsx`. Choose links per recipient role and case. Keep staff checks in force and test links as the receiving user. |
| P2-05 | **Verify is unavailable to two roles that see it.** From Accountability, clicking Verify as an officer and as an administrator took both to a denied verification screen. | `pages/Accountability.tsx:262`, `main.tsx`. Hide unavailable actions or link to a permitted review summary. Retain inspector decision permissions. |
| P2-06 | **Unread notifications cannot all be inspected.** With 58 unread items the centre returned 50 and offered no next page. Local tabs only filtered that subset. Mark-all includes unseen items. | `phase8.ts:94`, `pages/NotificationsPage.tsx:46`. Add paging and consistent server filters. Verify access to the oldest unread record and clarify the scope of bulk actions. |
| P2-07 | **PDF footers create extra pages.** Parsing the Indirapuram public report and a completed guided-story report showed six physical pages each. Two body pages were followed by four pages containing footer text or page numbers alone. The numbering still read “Page 1 of 2” and “Page 2 of 2”. | [pdf-report.ts](apps/api/src/pdf-report.ts#L127) draws text below the body margin. Reserve footer space and check physical page count, page text and final numbering with a PDF reader. HTTP success and searchable text are insufficient. |
| P2-08 | **Reversed date filters collapse to one millisecond.** Passing 2 December 2026 as start and 1 December as end swapped already-expanded IST bounds. UTC output on 1 December ran from 18:29:59.999 to 18:30:00.000. | `analytics.ts:51`. Reject reversed dates or reorder calendar days before applying whole-day boundaries. Test forward, reversed and equal-day ranges. |
| P2-09 | **No available weighted evidence produces a critical score.** Use valid inspection weight 100, all other weights 0, an assigned low-severity confirmed defect and no inspection. Active weight was zero, yet the result was 0, Critical. | [health-risk.ts](apps/api/src/health-risk.ts#L323) initializes the sum to zero and skips every factor. Return insufficient data whenever no positive weight applies. Test custom weights alongside defaults. |
| P2-10 | **Self-support earns independent-support points.** The original reporter supported their own complaint, received HTTP 201 and increased that risk component from 0 to 2. | `cases.ts:1074`, `health-risk.ts:466–476`. Count distinct independent people per defect and keep additional evidence from the same author separate. |
| P2-11 | **Exact image reuse is missed at volume.** Identical file content matched at first. After adding 401 newer hashed image records the same comparison returned no exact match. | [vision.ts](apps/api/src/vision.ts#L186) limits candidates to 400. Look up exact hashes across authorized data first. Bound approximate matching separately and test old matches. |
| P2-12 | **Demo dates contradict the passport.** Completing the guided story dated assignment and verification at execution time, after the displayed recurrence. The passport placed assignment about 24 days ago, completion 20 days ago, approval 19 days ago and recurrence 2 days ago. The observed 18-day interval was correct. | `phase8.ts:730–770`, `pages/DemoGuide.tsx:157`. Use recorded event times for steps 2 and 4 in place of mutable update times. Compare all steps with the passport after replay. |
| P2-13 | **Hindi screens mix languages.** The 390 px Hindi/dark report retained “Road segment” and “Enter a new location”. Analytics headings and explanatory cards also retained English. | `pages/Report.tsx`, `pages/Analytics.tsx`, `components/HealthAndRiskCard.tsx`, map and history labels. Test translated content, validation, accessibility labels and fallback messages in both languages. |
| P2-14 | **A dashboard panel can disappear silently.** With only the analytics overview returning a simulated HTTP 503, primary totals remained but the chart group disappeared. There was no alert for that failure. The visible retry belonged to map tiles. | `pages/Dashboard.tsx:69–71,177,477`. Distinguish per-panel loading, empty, error and retry states. Also check site fetch failure because the component can default missing data to an empty list. |
| P2-15 | **Browser regression test targets transient content.** The suite failed because a text selector matched two elements as the dashboard exited. The separate destination-specific check passed. | [phase-four.spec.ts](tests/e2e/phase-four.spec.ts#L37). Wait for a unique map control or scope to the destination list. Retain the URL, filter, submission and reload assertions. Repeat full clean runs. |
| P2-16 | **Pending inspection drill-down omits repaired roads.** Adding a seven-day follow-up to a repaired road raised pending inspections from two to three. Applying the guest KPI’s active-only filter still returned two pending inspections. | `pages/Dashboard.tsx:162`, `analytics.ts:470`. Use a pending-inspection filter for the drill-down. Test both scheduled follow-ups and open damage, with guest visibility preserved. |

### P3 · Low priority · 2

| ID | Observation | Next check |
| --- | --- | --- |
| P3-01 | A valid `/roads/:id` passport rendered with the browser title “Page not found · RoadWatch AI”. `main.tsx:34` looks up static paths. | Verify the title for a valid dynamic route and a real missing page. |
| P3-02 | At 390 px, search hints in tracking and the map were truncated. Stacked filter and mode controls pushed the map and site list below the first viewport. | Inspect short visible labels, tap targets and the distance to the first useful result with long road names in both languages. |

## Visual review

Inspected **83 actual Chromium screenshots**. Twenty page and role combinations were each captured at four sizes in English/light mode. Three additional 390 px captures covered the dashboard, citizen report and contractor analytics in Hindi/dark mode. These were first viewports with reduced motion and synthetic data. The accompanying 21-page screenshot review is separate from the Git commit.

| Session | Pages inspected at all four sizes |
| --- | --- |
| Guest | Landing, login, registration, dashboard, live map, selected road history, passport, tracking, guide |
| Citizen | Report damage, My Reports, notifications |
| Municipal officer | Assigned cases, inspections |
| Inspector | Repair verification, accountability |
| Administrator | Administration, contractor analytics, recurrence analytics, settings |

| Viewport | What was visible | Main opportunity |
| --- | --- | --- |
| 1440 × 900 desktop | The split hero showed the primary actions. The side navigation, four top metrics, map/list split and history beside its timeline were readable. The case page displayed two status selectors. | Explain the purpose of each status selector and verify whether users need both. Preserve the clear distinction between road and case context. |
| 1366 × 768 laptop | Login and registration remained usable. Filters and actions took a large share of the dashboard and map height. Some charts and the lower part of the map required scrolling. | Keep the selected filter summary and the first useful result near each other. Check chart labels at laptop zoom levels. |
| 768 × 1024 tablet | Navigation collapsed into a drawer. The signed-in header search/shortcut wrapped. History moved below the summary. The login illustration disappeared and the form remained visible. | Check header wrapping with longer Hindi strings and keyboard focus when the drawer opens or closes. |
| 390 × 844 mobile | The landing actions and four top dashboard metrics fit. Registration and reporting stacked. Search hints clipped, map controls filled the initial view, notification categories wrapped over several rows and three export buttons preceded analytics. | Prioritize legible search guidance and access to map results. Inspect the median label, long account names and Hindi descriptions with increased text size. |

The 80 primary viewport checks found **zero document-level horizontal overflows** and recorded no uncaught page errors or API responses at 400 or above. A field can still truncate its contents inside a fitting document. Eight initial OSM requests failed with `net::ERR_TUNNEL_CONNECTION_FAILED`. Subsequent tile requests were deliberately blocked to inspect the offline state consistently. Map retry, list selection, modes and pin interaction were tested separately. These observations do not establish online tile quality, physical-device GPS accuracy, accessibility compliance or cross-browser compatibility. No visual redesign was made.

## Security and privacy

**Release blocker.** P1-01 demonstrates a public response boundary problem with synthetic markers. Existing tests for selected identity fields and image access do not cover the contents of every free-text field. Define which information may leave the staff workflow, then build the public payload from that list. Include inspection notes, descriptions, feedback, names, location precision, document metadata and exported text in privacy review.

| Area | Controls observed | Remaining decision or validation |
| --- | --- | --- |
| Authentication | [auth.ts](apps/api/src/auth.ts) uses bcrypt cost 11, signed HS256 JWTs with issuer, dataset audience and seven-day lifetime, a revocable session record and active-account checks. Cookies use HttpOnly and SameSite=Lax, plus Secure and the `__Host-` prefix in production. Session and logout tests passed. | Exercise expiry, simultaneous role changes and revocation through the intended proxy. Email uniqueness is database-wide. Avoid reusing development accounts across datasets. |
| Authorization | Role and dataset filters protect writes, photos and staff routes. Users following the wrong-role links were denied. `visibleCases` includes supporters for citizens and a broader set of cases for inspectors. | Agree on the minimum photo and document visibility for each participant, especially supporters. Test access separately for reporter, supporter, unrelated citizen, assigned/unassigned staff and guest. No privilege bypass was demonstrated by a denied link. |
| Requests and throttling | [http.ts](apps/api/src/http.ts) checks the write origin, browser fetch metadata, JSON or marked multipart requests and sets no-store, same-origin resource and MIME protections. Zod validates inputs. The login/registration limiter allows 30 failed attempts per 15 minutes. | Configure only trusted proxy hops for the actual deployment. Test per-client attribution. The in-process limit is local to one process. Review shared throttling and limits for expensive analysis and export requests. |
| Files | Photos are capped at 5 MiB and 24 million input pixels, decoded, rotated and re-encoded. Document storage uses generated keys and restricted filesystem permissions. | [accountability.ts](apps/api/src/accountability.ts#L161) recognizes a PDF by its leading bytes and saves the original. Validate content, define scanning, download and retention policies, and test orphan cleanup and backup recovery. |
| Demo and secrets | [config.ts](apps/api/src/config.ts) requires live data and an HTTPS origin in production. Production configuration checks passed. The demo permits a shared mutable guided story. | Keep the demo isolated. Use a secret manager for database and session credentials. Never publish development credentials, raw fixtures containing private material, uploads or local database files. |

The audit used ordinary application workflows and synthetic fixtures. It did not include a penetration test, exhaustive dependency advisory review or public exposure of the application.

## Performance, duplication and maintenance

- **Repeated data loading.** The dashboard, sites and analytics overview each call `loadFilteredWorkspace`. That path loads nested histories and filters much of the data in memory. The browser refreshes these queries every 60 seconds and several queues every 30 seconds. [useAction](apps/web/src/lib/session.tsx#L74) invalidates almost every non-session query after a successful mutation. Measure rows, query time, response bytes and duplicate refreshes on larger fixtures before adding caching. Isolate caches by dataset, viewer permissions and filters.
- **Scaling.** Repeated per-defect report filters and per-cycle repair lookups grow quickly on long histories. Use keyed lookups, database aggregates and paged results where measurements warrant them. The 50/80/400 limits already caused omissions in P2-06, P1-04 and P2-11. File buffering, PDF rendering and synchronous OpenCV work inside request handlers warrant concurrency and memory tests. No production latency or capacity target was measured.
- **Client delivery.** The production build emitted `StatusChart` at 453.17 kB (129.49 kB gzip), the index chunk at 387.41 kB (120.60 kB gzip) and React at 221.28 kB (68.84 kB gzip). These are individual emitted files. Profile actual route downloads and mobile interaction time before changing the lazy-loading boundaries.
- **Duplicated rules.** Tracking, history and PDF rendering separately assemble site data and decide what to show. The report form's quick proximity check uses 25 m while the canonical nearby endpoint considers GPS accuracy. Filter parsing, date handling and derived summaries span several modules. Centralize shared rules behind tests for public versus staff output. Large files such as `cases.ts`, `phase8.ts` and `pages/Cases.tsx` combine several workflows and make inconsistencies easy to miss.
- **Dependencies.** No production dependency was established as safe to remove. Generated Prisma code, the migration engine, build tools and native package scripts need separate consideration from application imports. Review the six npm script notices and lock reproducible Python versions for release. OpenCV, NumPy and python-multipart currently allow version ranges.
- **Policy questions.** The current month helper rolls 31 January 2026 plus one month to 3 March. The suite explicitly accepts this result. Decide whether contract terms require month-end clamping. Also define the reporting status of rejected and pending expenditure, the minimum evidence for contractor comparisons and how exports disclose their limits of 35 timeline entries and four case photos. These decisions are separate from the reproduced bugs.

## Deployment blockers and missing checks

1. **Public data and decision integrity.** Resolve the six P1 findings and add regression tests. Reconcile public and staff totals, dates, visibility and downloadable records before a public pilot.
2. **Repeatability.** Restore an unambiguous full Playwright run. Add coverage for multiple reporters, duplicate-only work, delayed review, range boundaries, exact lookups beyond the latest page, zero effective health weight and reminder links by recipient. Test secondary API failures, retry and conflicting edits. Inspect user-role controls after a rejected save and refetch.
3. **Runtime packaging.** The development command and database-only Compose file do not supply the full production runtime. Serve the built SPA with route fallback and same-origin API routing, supervise Express and FastAPI, keep PostgreSQL and vision private, and configure TLS, a canonical `APP_ORIGIN`, live dataset and secure secrets. Validate cookie behavior, uploads, PDF and QR destinations from the actual origin.
4. **Persistence and operations.** Plan a backed-up PostgreSQL migration, recovery drills, durable private upload storage, log redaction, health checks, capacity limits, alerts and rollback. Verify that database and file restores agree. No public hosting or production restore was attempted.
5. **Presentation environment.** Rehearse with live tile access under an appropriate provider policy and maintain the offline path. Check an unavailable vision service, real mobile GPS, physical QR scan, keyboard and screen reader use, browser zoom, longer translations, Firefox and WebKit. A personal Cloud HTTP preview would require port 3000 to be configured and the host, origin and authenticated writes to be verified. Keep private development addresses internal.
6. **Claims.** Keep the detector optional. Any later detection claim requires approved model provenance, an evaluation dataset, measured results and manual fallback. Describe risk, evidence similarity, expenditure and elapsed observations within their tested limits.

## Recommended refinement plan

These are proposals for later authorization. Phase 11.1 stops at the baseline.

| Phase | Focus | Evidence needed to finish |
| --- | --- | --- |
| 11.2 | Protect public outputs and restore decision integrity. Start with P1-01 and P2-15, then reproduce and address P1-02 through P1-06. | Public outputs exclude synthetic private markers. Cohort arithmetic and warranty boundaries pass. Old IDs resolve. Duplicates cannot receive work. Pending decisions agree. Run the full browser suite repeatedly with the original coverage. |
| 11.3 | Repair tracking, role navigation and notifications, P2-01 through P2-06. | A support receipt finds the right complaint. Pin details survive login. Every notification and visible role action reaches an authorized destination. A recipient can inspect all 58 messages. |
| 11.4 | Reconcile analytics and inspection priorities, P2-08/09/10/16. | Boundary fixtures, independent supporter counts, missing weights, follow-ups, filtered cards, charts and CSV agree. Document the warranty calendar and spending policy. |
| 11.5 | Verify evidence and reporting, P2-07/11. | Exact reuse remains detectable beyond 400 newer records. Document validation and access checks pass. Public and staff reports have correct physical pagination and export scope. |
| 11.6 | Align the guide, recovery states and data labels, P2-12/14. | Story, passport and PDF dates agree. Each dashboard data source can fail and recover independently. Demo data remains isolated and clearly identified. |
| 11.7 | Complete translations and responsive accessibility, P2-13 and both P3 issues. | Review the same four viewports in both languages and themes, including keyboard, text zoom, screen reader labels, narrow controls and route titles. |
| 11.8 | Measure scale and simplify shared logic. | Profile representative large histories, API queries, rendering, memory and concurrent uploads. Record before/after results with privacy and dataset isolation tests. |
| 11.9 | Prepare a private release candidate and operations runbook. | Exercise the intended TLS/proxy configuration, reproducible dependencies, migrations, backups, restore, storage, logging, throttling and rollback in isolation. |
| 11.10 | Repeat the independent audit and rehearse the final demonstration. | Record the exact revision, clean build and test results, cross-browser and mobile evidence, online/offline rehearsal, remaining risks and explicit release decision. Public deployment requires separate authorization. |
