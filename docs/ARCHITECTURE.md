# RoadWatch AI architecture and folder structure

Phase 8 implements guest access, public complaint tracking (`/track`), bilingual Hindi & English UI switching, authenticated role workflows, private photo & supporting document storage, PostgreSQL repair memory/recurrence tracking, synchronized Leaflet map & dashboard analytics, OpenCV image quality/comparison/reuse analysis, explainable road health, inspection risk, expenditure & contractor analytics, shareable public Digital Road Passports with QR codes, downloadable PDF inspection reports (`/api/sites/:id/report.pdf` redacted public, `/api/cases/:id/report.pdf` authorized), categorized notifications (`/notifications`), role-scoped advanced search (`/api/search`), warranty review flagging, configurable 7/30/90/custom follow-up inspections, separate extended citizen feedback, the unified Accountability Dashboard, and the dev-only repeatable 18-day guided demonstration (`/demo`). See the [development checklist](../PROGRESS.md).

## System boundaries

```mermaid
flowchart LR
  Web["React + Vite"] -->|"/api"| API["Express + Zod"]
  Web -->|"Leaflet tiles"| Tiles["OpenStreetMap"]
  API -->|"Prisma"| DB[("PostgreSQL")]
  API -->|"Validated evidence"| Files[("Local image files")]
  API -->|"Quality, comparison, hashing"| Vision["FastAPI + OpenCV"]
```

- **Web** uses React Router for shareable site URLs, TanStack Query for server data and Recharts for aggregates. After a mutation, refresh affected history, queue, map and dashboard queries. Include data scope and filters in query keys.
- **Express** authenticates requests, checks roles, validates inputs, owns all writes and computes history and metrics. Use a same-origin development proxy for `/api`. Keep database access and secrets on the server.
- **PostgreSQL** stores the evidence trail. Prisma migrations make setup repeatable. Store photo files outside the public web directory and reference them by opaque storage keys.
- **FastAPI** exposes `/health`, `/analyze` (OpenCV blur variance, brightness, contrast, exposure ratios, resolution usability, SHA-256 + 64-bit dHash, and optional `VISION_MODEL_PATH` ONNX detection), and `/compare` (ORB keypoint matching + RANSAC homography alignment with visual diff overlay). It has no database access. Express uses explicit timeouts (`VISION_TIMEOUT_MS`) and keeps manual reporting and review usable independently.

## Repository layout

```text
.
├── AGENTS.md                 Permanent project instructions
├── PROGRESS.md               Development checklist, checks and known issues
├── README.md                 Existing repository overview
├── docs/
│   ├── IMPLEMENTATION_PLAN.md
│   └── ARCHITECTURE.md
├── apps/
│   ├── web/src/              Routes, feature screens, UI components and API client
│   └── api/
│       ├── src/              HTTP routes, auth, evidence and seed.ts
│       └── prisma/           Schema and migrations
├── packages/contracts/src/   Shared Zod schemas and inferred TypeScript types
├── services/vision/app/      Python endpoints and image measurements
├── scripts/                  Local service startup and readiness checks
└── tests/e2e/                Cross-service demo and regression scenarios
```

The root npm workspace manifest, lockfile, ignore rules and `.env.example` define development setup. API integration tests live under `apps/api/test`. Keep actual environment files, runtime uploads and database volumes out of Git.

**Local workflow.** After dependency setup, `npm run dev` at the root starts local PostgreSQL or connects to a configured instance, checks readiness, applies pending migrations and starts the web, API and vision services. Use the explicit `npm run dev:demo` command to seed and launch a demonstration. See [local setup](../README.md) for Docker Compose, the administrator bootstrap and verification commands.

## Persistent records

| Record | Essential fields and purpose |
| --- | --- |
| User | Normalised unique email, bcrypt hash, role, name, city, dataset, origin and active status. Public registration creates citizens. |
| Session | Random JWT identifier, user, dataset, expiry and revocation time. The API checks current access on every protected request. |
| RoadSegment | Stable location ID, city, road, landmark and WGS84 coordinates. Maps to the original PostgreSQL `Site` table to preserve existing IDs and links. |
| Defect | Complaint at a segment with current status, assigned municipal officer and contractor. |
| Report | Reporter, defect, observation, description, photo key, origin and request ID. A repeat submission returns the original receipt. |
| Contractor | Registered firm, city and availability for assignments. |
| Repair | One completion claim, officer, contractor, segment, submission time, notes, optional recorded expenditure (`expenditureInr` in INR), optional `contractRef`, `warrantyMonths`, `warrantyStartsAt`, `warrantyExpiresAt`, and status. Rejected claims survive resubmission. |
| RepairDocument | Private supporting PDF/image document (`WORK_ORDER`, `WARRANTY_DOC`, `COMPLETION_CERT`, `INVOICE`, `OTHER`) attached to a repair claim and served behind access-checked `GET /api/documents/:id`. |
| Inspection | Assigned inspector, defect, scheduled time, optional follow-up preset metadata (`intervalDays`, `inspectionKind`, `notes`), actual visit time and findings. |
| Verification | One decision per reviewer and repair with role snapshot, `citizenOutcome` (`VISIBLE_IMPROVEMENT`, `DAMAGE_REMAINS`, `DAMAGE_RETURNED`), `requestedReinspection`, optional follow-up `evidenceImageId`, notes and date. A partial unique index allows only one inspector decision per repair; citizen feedback never overrides official inspector confirmation. |
| Image | File key, uploader, byte count, MIME type, SHA-256, perceptual dHash, OpenCV quality metrics, analysis status/error, optional detector metadata, and human-reviewed reuse status (`NONE`, `PENDING_REVIEW`, `CONFIRMED_REUSE`, `DISMISSED`). A database constraint requires exactly one report or repair parent. |
| Notification | Recipient, optional complaint, `category` (`NotificationCategory`), `actionUrl`, message, creation and read time. |
| ActivityLog | Actor, action, time and related complaint or target ID. |

The [Prisma schema](../apps/api/prisma/schema.prisma) defines dataset-aware foreign keys. Legacy reports and repairs retain their old links, with nullable new fields to allow upgrades. Fresh reports and repairs are written with their parent complaint and image metadata in one transaction.

Store timestamps in UTC and render with `en-IN` and `Asia/Kolkata`. Use server time for new observations and completions in the first implementation. Store the review time separately. Index events by site and time. Use unique request IDs per actor to make retries safe. Serialise competing decisions and repairs at the same site in database transactions.

**Data separation.** Use a server-selected dataset (`demo` or `live`) for every read and write, including file access, reviews and aggregates. Enforce matching dataset ownership across links. Label demo screens and distinguish `seeded` records from submissions made during the demo. Reject seed operations in live mode. Use stable fixture keys to prevent repeat seeds from duplicating or changing earlier events.

## Location and repair history targets

Phase 2 suggests locations within 25 m using Haversine distance, saves a chosen or new segment and shows a timeline. The following design extends this into verified recurrence in later phases.

1. **Suggest nearby sites.** Validate coordinates and use a bounding box followed by Haversine distance. Start with a configurable 25 m search radius. Show road, direction, distance and nearby landmarks. Keep separate sites for parallel roads, flyovers and opposite carriageways. A user may choose a candidate or create a new site. The inspector verifies the match before it affects durability.
2. **Review the evidence.** A new report opens inspection work. Pending, rejected and duplicate reports contribute no confirmed recurrence. Multiple observations of one unresolved defect can add evidence. A duplicate points to the original report at the same site. An initial confirmed defect without an earlier repair is baseline damage.
3. **Define each cycle.** For each completed repair, find the earliest confirmed damage observation at the verified site strictly after completion and before the next repair. Use observation time even when review happens later. Count at most one recurrence per repair. A late review updates the applicable historical cycle. It cannot reopen a newer repair for an earlier observation.
4. **Measure the interval.** Display whole elapsed days as `floor((firstObservedAt - completedAt) / 86400000)` using milliseconds. Show both dates, with hours for intervals under a day. If no later confirmed observation exists, show “No confirmed recurrence recorded” and the observation window. Exclude such cycles from the median. Observations cannot establish the exact failure time or prove uninterrupted service.
5. **Prioritise inspections.** Use one row per site with outstanding reviews. First show pending observations within 30 days after a repair, then other pending observations after repair, then sites with no earlier repair. Within each group sort by prior confirmed recurrences, then oldest pending submission. Display the reason, such as “Reported 8 days after repair”. A priority flag is a prompt for inspection. Track confirmed unresolved damage separately until the next repair.

The 25 m and 30-day values are demo defaults to test with local users. Neither is a municipal standard.

### Worked example with fictional demo data

| Indiranagar, Bengaluru · IST | Event | Expected result |
| --- | --- | --- |
| 04 Jun 2025, 10:00 | Inspector records a repair | New cycle opens. No measured recurrence yet. |
| 22 Jun 2025, 10:00 | A reporter submits a photo at the same site | The site enters the early inspection group. |
| 23 Jun 2025, 09:00 | Inspector confirms the 22 June observation | One recurrence, **18 days** after repair. |
| 23 Jun 2025, 11:00 | Inspector marks a second report as a duplicate | The count remains one and the interval remains 18 days. |
| 25 Jun 2025, 12:00 | Inspector records another repair | The previous interval stays visible. A new cycle opens. |

## API and failure handling

The following routes are relative to `/api`. Express validates writes with Zod and checks the request origin. Each role reads the same cases and photos under the same visibility rule. Citizens see their own reports, officers see their assignments, inspectors see assigned inspections and cases with repair claims, and administrators see all complaints in the active dataset.

| Route | Behaviour |
| --- | --- |
| `POST /auth/register`, `POST /auth/login` | Create a citizen or check credentials. Issue a seven-day HttpOnly cookie tied to a database session. |
| `GET /auth/session`, `GET /auth/me`, `PATCH /auth/profile`, `POST /auth/logout` | Read optional or required identity, edit name and city, or revoke and clear the session. |
| `GET /sites`, `GET /sites/:id/history`, `GET /sites/:id/passport`, `GET /sites/:id/report.pdf`, `GET /track` | Return public locations, repair timelines, INR expenditure breakdowns, Digital Road Passports, public complaint tracking, and redacted PDF dossiers without private photos, repair documents, or account data. |
| `POST /reports`, `GET /cases`, `GET /search`, `GET /cases/:id/report.pdf`, `GET /images/:id` | Submit a citizen complaint and return a receipt, run role-scoped advanced search, list visible cases, generate authorized case PDFs with embedded photos + QR codes, and serve authorised evidence. |
| `POST /cases/:id/actions`, `POST /cases/:id/repairs`, `POST /cases/:id/citizen-feedback` | Assign an officer or contractor, schedule 7/30/90/custom follow-ups or record a visit, verify a claim, upload completion evidence (with contract & warranty metadata), or submit separate citizen post-repair feedback. |
| `PATCH /repairs/:id/warranty`, `POST /repairs/:id/documents`, `GET /documents/:id` | Record contract references, warranty durations, and INR expenditures, and store/serve private supporting PDF/image documents with case-access checks. |
| `GET /inspections`, `GET /accountability/queue` | Serve upcoming/overdue/completed follow-up inspection views and the role-scoped accountability queue (early recurrences, warranty reviews, overdue inspections, repeated locations, unverified claims, and audit history). |
| `GET /notifications`, `GET /notifications/centre`, `POST /notifications/read`, `POST /notifications/:id/read` | List categorized account updates alongside follow-up and active warranty reminders, and mark one or all notifications read. |
| `GET /admin/users`, `PATCH /admin/users/:id` | List accounts, change role or enable and disable access. Revoke affected sessions. |
| `POST /admin/contractors`, `PATCH /admin/contractors/:id`, `GET /admin/analytics` | Manage firms and read filtered city, road health, inspection risk, recurrence, expenditure and contractor analytics. |
| `GET /dashboard`, `GET /analytics/overview`, `GET /analytics/export.csv`, `GET /health` | Serve public dataset totals, explainable road health & risk breakdowns, CSV exports and service health without credentials (excluding staff-only contractor details when unauthenticated). |
| `GET /demo/story`, `POST /demo/story` | Development-only (`DATASET=demo && NODE_ENV!==production`) repeatable 7-step 18-day recurrence showcase advancing/resetting isolated `dddee900-...` records without modifying user submissions. |

**Evidence.** Limit file size and decoded dimensions, verify file contents, strip metadata and generate storage names. Clean up orphaned files after failed writes. Serve evidence through access-checked routes. A saved report survives a vision timeout.

**Analysis & reuse.** Measure actual image dimensions, Laplacian blur variance, brightness, contrast and over/underexposure from OpenCV (`POST /analyze`), and compute exact SHA-256 + perceptual dHash similarity within the active dataset (`POST /api/images/preview`, `POST /api/images/:id/analyze`, `POST /api/images/:id/reuse-review`). Flagged potential reuse requires human review before drawing conclusions. Without verified ONNX weights (`VISION_MODEL_PATH` + manifest), show “Detection unavailable” and omit predictions and confidence; if a model is configured, record the version, only display actual boxes/confidence it returns, and preserve citizen manual category overrides (`predictedCategory`, `manualCategoryOverride`). Before/after comparison (`POST /api/cases/:id/compare` -> `/compare`) aligns compatible photos geometrically and explains viewpoint/lighting limitations honestly without claiming depth, structural strength, or fraud.

**Map reliability.** Keep OpenStreetMap attribution visible, respect tile usage limits and avoid bulk downloads. If tiles are unavailable, preserve site search, coordinates, history and reporting. Never require geolocation permission or a third-party geocoder to complete the demo.
