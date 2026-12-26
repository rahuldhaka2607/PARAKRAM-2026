# RoadWatch AI · Phase 11.2 release report

**24 of 24 audit findings addressed** · 6 high, 16 medium, 2 low. The [Phase 11.1 audit](PHASE_11_AUDIT.md) is the historical baseline. The next step is Phase 12 private staging. Public access depends on the infrastructure checks below. No hosting was purchased or deployed.

## Verification record

Linux Cloud workspace, Node 24.22.3, PostgreSQL 17, Python 3.12 and Chromium. The existing dependencies were reused. Builds and dependent tests ran sequentially. The [release tests](apps/api/test/refinement.test.ts) use a disposable database, generated credentials and synthetic images. Poppler was available for PDF text checks.

| Command or check | Result |
| --- | --- |
| `npm run build` | Passed Prisma generation, contracts, Express compilation, web type checking and Vite bundling. |
| `npm run test` | Passed 17/17 Node tests including PostgreSQL integration, with zero skipped. Passed 8/8 Python tests. |
| `npm run test:e2e` | Passed 19/19 Chromium tests in 4.5 minutes after correcting the initial three failures. |
| Local production-mode smoke test | The migration runner applied eight migrations, then zero on repeat. The compiled API started against the isolated live dataset. Database and storage passed with vision offline. Demo access and a foreign-origin write returned 403. Registration returned 201 with a host-only Secure, HttpOnly, SameSite=Lax cookie at path `/`. TLS termination itself was outside this local check. |

The initial Chromium run passed 16/19. The route exit transition could remount a just-opened complaint. Two text changes dropped the passport privacy notice and the count excluded from the durability median. The final UI mounts each new route once, retains its entrance transition and restores both explanations. All existing workflow assertions were retained. The original dashboard selector now identifies the road button, and a separate browser test covers login return and partial dashboard failure. After this run, the final Hindi accessibility, map, photo, history and QR edits passed a separate TypeScript and Vite web build. A focused rerun passed all 11 affected Chromium checks in 3.3 minutes, including the new road selector, pending inspection link and browser title assertions.

## Audit decisions

| Finding | Status | Change and evidence |
| --- | --- | --- |
| P1-01 | Fixed | Public history, passport, nearby results, dashboard, tracking, analytics, CSV and PDF omit restricted narrative and identities. Anonymous search is denied. Synthetic private markers remained available to the authorized inspector. An overdue fixture checked inspector name redaction. |
| P1-02 | Fixed | Both terms of the rate use approved repairs completed in the selected interval. A 20 January repair with a 7 February observation gave 100% for January, no rate for February without a repair, then 0% for February after a separate approval. The observation appears in February trends. |
| P1-03 | Fixed | One warranty predicate covers alerts, decisions and demo logic. Tests cover before start, both inclusive boundaries and after expiry. Missing start falls back to completion. |
| P1-04 | Fixed | Database predicates precede the result limit. Complaint UUID, report UUID and printed code found a case behind 81 newer records. |
| P1-05 | Fixed | Assignment and repair submission returned 409 on a duplicate-only case. The report remained stored and the original actionable case stayed visible. |
| P1-06 | Fixed | Assignment preserves inspector review. The cycle, site count and alert stayed pending until confirmation, then changed together. |
| P2-01 | Fixed | Support receipts use the linked defect ID. The browser follows the public tracking link and checks the result. |
| P2-02 | Fixed | Repair status, costs and milestones follow the complaint. A new complaint inherited neither the road's repair status nor its costs. Health remains site-wide. |
| P2-03 | Fixed | Both login redirects preserve the query on a recognized route. Chromium checked both coordinates. |
| P2-04 | Fixed | Both notification feeds resolve links by current role. Citizen reminders lead to My Reports instead of restricted staff pages. |
| P2-05 | Fixed | Accountability offers Verify only to inspectors. Server-side role checks remain in force. |
| P2-06 | Fixed | The centre filters before paging 50 rows at a time with an ID tie-breaker. The distinct IDs from two pages matched the unread count. |
| P2-07 | Fixed | Footer rendering stays inside each physical page. Extracted pages contained body text, correct numbering and the permitted 18-day interval. |
| P2-08 | Fixed | Date strings are ordered before applying full IST day bounds. Forward and reversed ranges matched. |
| P2-09 | Fixed | Zero available weight yields a null score and insufficient evidence. Tested with all weight on missing inspections. |
| P2-10 | Fixed | Self-support returned 409. Independent support succeeded. Scoring deduplicates people and excludes active reporters from support points. |
| P2-11 | Fixed | Exact hashes are looked up across the dataset before the 400-image perceptual comparison. The fixture adds 401 newer records. |
| P2-12 | Fixed | Assignment and approval use the historical demonstration events. The seven timestamps were ordered and the interval remained 18 days. |
| P2-13 | Fixed | Hindi now covers the reported road selector, analytics headings and explanations, health and priority labels, map and history controls. Scope and language limits are described below. |
| P2-14 | Fixed | A simulated overview 503 left working totals visible. The failed panel showed an alert and Retry restored the chart. |
| P2-15 | Fixed | The Playwright check asserts the destination URL, named road button and viewport width. It passed on the filtered Ghaziabad map. |
| P2-16 | Fixed | A pending inspection filter replaces the open-work shortcut. A repaired site with a scheduled follow-up is included. |
| P3-01 | Fixed | A direct passport URL displayed Digital Road Passport in the browser title. |
| P3-02 | Fixed | Shorter hints and a two-column mobile control group leave room for the map. Desktop and 390 px checks covered search and tile failure. |

## Demonstration and feature coverage

The isolated API workflow registered a citizen, submitted a photo, found nearby damage, linked an independent supporter, assigned a contractor and submitted a repair photograph. The inspector approved the repair. A synthetic observation 18 days after completion produced a possible recurrence. A second assignment preserved that decision for the inspector. Confirmation updated history, health, inspection risk, durability and analytics. Public passport and PDF checks verified both the permitted interval and the absence of private text. The guided story separately checked its labelled historical dates. The interval measures time to observation and does not establish the moment of failure or contractor fault.

| Original feature numbers | Final checks |
| --- | --- |
| 1–7 | Landing, registration, session, logout, role restrictions, citizen and staff queues, admin controls. |
| 8–13 | Reports, granted and denied GPS, manual pin, login return, photo validation, duplicate support, map modes and offline list. |
| 14–22 | Assignment, completion evidence, approval, rejection and rework, repair memory, recurrence, observed intervals, priority, weighted health and contractor analytics. |
| 23–29 | OpenCV image quality and alignment, reuse, offline fallback, QR passport, warranty and follow-ups, citizen feedback, notifications and PDF/CSV downloads. |
| 30–34 | Language persistence, themes, responsive layouts, PostgreSQL restart and isolation, guided demonstration. |

The visual review covered dashboard, map, history, passport, tracking, report submission, notifications and two analytics views at 1440×900 and 390×844. All 18 English first viewports fit the document width. The same nine pages also fit at 390 px in Hindi and dark mode. No unexpected API responses or page errors were recorded in that sweep. Additional checks exercised the Hindi map legend, history section, road selector and contractor expenditure label. The UI retains the existing brand with aligned actions, responsive cards, compact map controls, clearer recurrence and inspection markers, consolidated passport actions and explicit failure recovery.

## Phase 12 requirements and limitations

Use the [deployment guide](DEPLOYMENT.md) for exact commands and settings. Host the built SPA and `/api` under one HTTPS origin. Configure `NODE_ENV=production`, `DATASET=live`, `DATABASE_URL`, `JWT_SECRET`, `APP_ORIGIN`, `API_PORT`, `VISION_PORT` and a persistent private `UPLOAD_DIR`. Set `TRUST_PROXY_HOPS` only for a verified proxy chain. Use a separate migration account, restricted runtime access and an audited first administrator. Keep credentials out of Git, browser variables and logs.

- Before opening access, verify real TLS, forwarding headers, client throttling, mobile GPS, QR destination, uploads after restart, backup recovery, attachment safety and monitoring. No provider, physical-device, load or penetration test was performed.
- OpenStreetMap tile requests were blocked in Cloud. Offline list navigation and retry worked. Verify online tiles on the presentation network.
- No validated detector was loaded. OpenCV measurements, comparison and manual reporting remain available. Human review is required for recurrence and reuse.
- The Hindi checks cover the cited UI surfaces. Names, user text, English exports, some technical messages and server-generated text may remain in English. Public location fields must exclude identifying text.
- Private media uses a filesystem. Exact matches search the dataset, while approximate image comparison remains limited to 400 candidates. Monitor long histories and export sizes under staging load.
