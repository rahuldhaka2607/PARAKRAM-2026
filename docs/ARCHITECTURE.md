# RoadWatch AI architecture and folder structure

This describes the target architecture for the [12-hour plan](IMPLEMENTATION_PLAN.md). Phase 1 implements guest access, the service foundation, read-only dashboard and site queries, and service health. Authenticated writes, evidence uploads, inspections, recurrent damage calculations and detection are pending. See [the development checklist](../PROGRESS.md) for the current boundary.

## System boundaries

```mermaid
flowchart LR
  Web["React + Vite"] -->|"/api"| API["Express + Zod"]
  Web -->|"Leaflet tiles"| Tiles["OpenStreetMap"]
  API -->|"Prisma"| DB[("PostgreSQL")]
  API -->|"Validated evidence"| Files[("Local image files")]
  API -->|"Image bytes"| Vision["FastAPI + OpenCV"]
```

- **Web** uses React Router for shareable site URLs, TanStack Query for server data and Recharts for aggregates. After a mutation, refresh affected history, queue, map and dashboard queries. Include data scope and filters in query keys.
- **Express** authenticates requests, checks roles, validates inputs, owns all writes and computes history and metrics. Use a same-origin development proxy for `/api`. Keep database access and secrets on the server.
- **PostgreSQL** stores the evidence trail. Prisma migrations make setup repeatable. Store photo files outside the public web directory and reference them by opaque storage keys.
- **FastAPI** receives validated image bytes from Express. It has no database access. Use an explicit timeout and keep the manual workflow usable independently.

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
│       ├── src/              HTTP routes, auth, domain logic and storage adapters
│       └── prisma/           Schema, migrations and seed entry point
├── packages/contracts/src/   Shared Zod schemas and inferred TypeScript types
├── services/vision/app/      Python endpoints and image measurements
├── scripts/                  Local service startup and readiness checks
└── tests/e2e/                Cross-service demo and regression scenarios
```

The root npm workspace manifest, lockfile, ignore rules and `.env.example` define development setup. API integration tests live under `apps/api/test`. Keep actual environment files, runtime uploads and database volumes out of Git.

**Local workflow.** After dependency setup, `npm run dev` at the root starts local PostgreSQL or connects to a configured instance, checks readiness, applies pending migrations and starts the web, API and vision services. Keep demo seeding explicit, repeatable and separate from startup. Document prerequisites and failure messages. Never reset stored data on launch.

## Persistent records

| Record | Essential fields and purpose |
| --- | --- |
| User | ID, email, bcrypt password hash and role. Reporters submit evidence. Inspectors review reports and record repairs. |
| Site | Stable ID, dataset, city, road, landmark or carriageway, WGS84 latitude and longitude. Several repair cycles can share one site. |
| Report | ID, proposed site, reporter, observation time, submission time, description, photo key, origin and request ID. Preserve the original evidence. |
| Review | Report, inspector, decision, verified site, reason and review time. Confirm damage, classify a duplicate with a reference, or reject. |
| Repair | ID, site, inspector, completion time, record time, notes and evidence key. Each completion adds a record. |
| Image analysis | Report, status, method, version and actual measurements. Model outputs are nullable. |

Store timestamps in UTC and render with `en-IN` and `Asia/Kolkata`. Use server time for new observations and completions in the first implementation. Store the review time separately. Index events by site and time. Use unique request IDs per actor to make retries safe. Serialise competing decisions and repairs at the same site in database transactions.

**Data separation.** Use a server-selected dataset (`demo` or `live`) for every read and write, including file access, reviews and aggregates. Enforce matching dataset ownership across links. Label demo screens and distinguish `seeded` records from submissions made during the demo. Reject seed operations in live mode. Use stable fixture keys to prevent repeat seeds from duplicating or changing earlier events.

## Location and repair history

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

Proposed routes below are relative to `/api`. Enforce role and dataset checks server-side. Validate inputs with Zod and return safe field-level errors.

| Route | Behaviour |
| --- | --- |
| `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` | Verify bcrypt hashes, issue a short-lived JWT in an HttpOnly, SameSite cookie, check session state and clear the cookie. Use Secure cookies over HTTPS and validate origins for writes. |
| `GET /sites`, `GET /sites/:id/history` | List or locate sites and return ordered events, evidence and repair intervals. |
| `POST /reports`, `GET /reports/:id` | Accept a photo and existing site ID or new location. Persist the report and return its receipt and analysis status. |
| `GET /inspections`, `POST /reports/:id/review` | Rank pending sites with reasons and save inspector decisions. Reject conflicting decisions. |
| `POST /sites/:id/repairs` | Record completion against confirmed open damage. Keep every earlier event. |
| `GET /dashboard` | Apply the same dataset and city filters as the list. Return pending site count, confirmed open sites, cycles with recurrence and median days among those cycles with sample size. Show an empty state for no observations. |
| `GET /health` | Report database readiness and vision availability without leaking configuration. |

**Evidence.** Limit file size and decoded dimensions, verify file contents, strip metadata and generate storage names. Clean up orphaned files after failed writes. Serve evidence through access-checked routes. A saved report survives a vision timeout.

**Analysis.** Begin with actual image dimensions and a focus measure from OpenCV. Label them as image quality information. Without a validated detector, show “Detection unavailable” and omit predictions and confidence. If a model is added, record the version and only display outputs it actually returns. Keep review decisions human-controlled.

**Map reliability.** Keep OpenStreetMap attribution visible, respect tile usage limits and avoid bulk downloads. If tiles are unavailable, preserve site search, coordinates, history and reporting. Never require geolocation permission or a third-party geocoder to complete the demo.
