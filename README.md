# PARAKRAM-2026

## RoadWatch AI

**[Hackathon Demo Data](https://roadwatch-hackathon.onrender.com/dashboard)** · [Presenter guide and private account setup](HACKATHON.md). This separate demo uses fictional records and generated illustrations.

[RoadWatch AI](https://roadwatch-ai-8kif.onrender.com) · [API health](https://roadwatch-ai-8kif.onrender.com/api/health) · [Operations guide](DEPLOYMENT.md#publish-maintain-and-restart)

**Every Repair Has a History.** Follow complaints, evidence, inspections, warranties and repairs at a persistent road location. Public visitors can use the [dashboard](http://localhost:3000/dashboard), [map](http://localhost:3000/live-map), [road history](http://localhost:3000/road-history), public [report tracking](http://localhost:3000/track), shareable Digital Road Passports (`/roads/:id` with QR codes & redacted PDF downloads), and bilingual English / हिन्दी UI switching. Authenticated roles manage role-specific work queues, categorized [notification centres](http://localhost:3000/notifications), follow-up inspection schedules (`/inspections`), and the unified Accountability Dashboard (`/accountability`). In `demo` mode, `/demo` provides a repeatable 7-step 18-day recurrence showcase without altering submitted records. See [PROGRESS.md](PROGRESS.md) and [FINAL_HANDOVER.md](FINAL_HANDOVER.md) for the complete architecture, API inventory, and QA release verification.

Phase 11.2 closes the [Phase 11.1 audit](PHASE_11_AUDIT.md). See the [release report](FINAL_RELEASE_REPORT.md) for the verified workflows and limitations, and the [hosting guide](DEPLOYMENT.md) for Phase 12. Phase 12 adds a [Render and Neon deployment profile](DEPLOYMENT.md#render-free-and-neon-free) with private staging, single-origin hosting and PostgreSQL media. The local development workflow still uses files.

### Start locally

Use a non-root account, Node.js 24.5 or newer, npm and Python 3.12 or newer (3.12–3.15 supported via prebuilt wheels in `services/vision/requirements.txt`) with venv and pip. Run these one-time setup steps from the repository root.

```sh
npm ci
npm run setup
```

Run **one** of these development commands at a time.

| Command | Result |
| --- | --- |
| `npm run dev` | Starts all services in the selected dataset. The default `live` dataset starts empty. |
| `npm run dev:demo` | Selects `demo`, seeds it and starts all services. Use this for the hackathon. |

Open [RoadWatch AI](http://localhost:3000/) or [log in](http://localhost:3000/login) on the machine running the app. Stop with Ctrl+C. Restart with the same command. Use Ctrl/⌘ + K to search the workspace. Profile & Settings shows individual service status.

### Local demonstration

Set `DEMO_PASSWORD` in a private root `.env` based on [.env.example](.env.example) or let the first demo launch generate a random value in `.local/demo-password`. Open that private file locally to read it. Use at least 10 non-padding characters and at most 72 UTF-8 bytes. The demo email selector fills only the email field.

| Role and email | Try this in the demo |
| --- | --- |
| Citizen · `citizen@roadwatch.test` | Submit a photo and location in Report Damage, then open My Reports. Verify an approved repair in Repair Verification. |
| Municipal Officer · `officer@roadwatch.test` | In Assigned complaints, open Mohan Nagar Link Road. Assign a contractor, schedule an inspection in IST and upload completion evidence. |
| Inspector · `inspector@roadwatch.test` | Open Repair Verification and review Vikas Marg or a new claim. Approve or request rework. Open Inspections to record findings on assigned visits. |
| Administrator · `admin@roadwatch.test` | Open Admin Panel to manage users and contractors. Use All complaints to assign officers. Check city totals and contractor counts. |

Use the profile menu to log out before changing roles. Inspectors decide repair claims. The reporting citizen's later feedback is a separate record. Rejected claims remain in history when new evidence is submitted.

All six seed complaints across Ghaziabad, Noida and Delhi are fictional. Seed images are labelled illustrations. Records created in demo mode stay in the demo dataset. Repeating the seed preserves progress. Changing the demo password and rerunning the seed revokes old demo account sessions. With the local server stopped, use `DATASET=demo npm run db:seed` to seed without starting the app. You can also set `DATASET=demo` in your private environment and run `npm run db:seed`.

### Reading the results

- Track a report or support receipt with its complaint code. Repair status, costs and milestones follow the complaint. Open the passport for the full road history. Keep identifying details out of public location fields. Public records omit private narratives, staff findings, reviewer identities and uploaded evidence.
- Analytics rates use approved repairs completed in the selected IST dates. A later confirmed observation counts against its original repair. Monthly observations use their own dates. No eligible repairs means the rate is unavailable. Warranty alerts use the observation timestamp and inclusive coverage dates.
- A possible recurrence needs an inspector decision even after contractor assignment. A duplicate-only complaint retains its evidence and cannot receive work. Self-support cannot raise priority. Use the pending inspection dashboard link to find follow-ups on repaired roads as well.

### Live development accounts

Public registration creates a citizen. An administrator can change other users' roles or disable accounts, which revokes their sessions. To create the first local administrator, stop the app, set `DATASET=live`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your private development environment, and run `npm run admin:create` once with a new email. Remove those two credentials, run `npm run dev` and log in. Promote registered citizens to municipal officer and inspector as needed. New complaints prefer an active officer in the same city, then another active officer. If no officer is available, an administrator can assign one later.

### Database and storage

- Default startup generates the Prisma client, compiles contracts, starts private PostgreSQL 17 on loopback port 55432 and applies migrations. Configure optional recurrence priority thresholds (`VERY_EARLY_DAYS`, `EARLY_DAYS`, `MODERATE_DAYS`) and Road Health Score factor weights (`HEALTH_WEIGHT_*` summing to `100`) in `.env`. No system PostgreSQL installation is needed. Keep `.local/pg17`, `.local/db-password`, `.local/jwt-secret` and `.local/uploads` together. Keep them out of Git.
- For an existing development PostgreSQL instance, set `DATABASE_URL` to a dedicated database where the account can apply migrations. Use separate production infrastructure.
- For Docker Compose, set `POSTGRES_PASSWORD` in the private root `.env` to a new random URL-safe value. Set `DATABASE_URL` to `postgresql://roadwatch:<same-value>@127.0.0.1:55433/roadwatch`, replacing the placeholder privately. Run `docker compose up -d --wait db`, then start the app as above. Stop the app before `docker compose stop db`. The named volume preserves data.
- The web app on port 3000 proxies `/api` to Express on loopback port 4100. FastAPI listens on loopback port 8100 (`VISION_TIMEOUT_MS` defaults to `5000`). Vite binds all interfaces for development previews. Use a trusted network and localhost for browser geolocation. If a port is busy, change it in `.env`.
- Uploaded JPG, PNG and WebP files are limited to 5 MB and 24 megapixels. The server decodes and re-encodes them as private JPEGs. Road names, landmarks, coordinates and event dates are public. Avoid identifying people or number plates.
- The map fits stored sites. The list and coordinates remain usable without OpenStreetMap tiles. FastAPI runs genuine OpenCV image quality measurements, ORB feature-aligned before/after comparisons, SHA-256 and perceptual dHash reuse checks, and optional ONNX detection when verified weights are configured via `VISION_MODEL_PATH` (defaulting cleanly to `"Detection unavailable"` when omitted). Reports and repairs remain submittable and reviewable if Vision is offline or times out.

### Authentication and production boundary

Email addresses are trimmed, lowercased and globally unique within the database. Passwords use bcrypt. A seven-day JWT in a same-origin HttpOnly, SameSite=Lax cookie references a revocable database session. The API checks the user's current role, dataset and record access. Use a private strong `JWT_SECRET` of at least 32 characters. Development generates one if unset.

The development launcher, seed and administrator bootstrap refuse production mode. A production API requires `NODE_ENV=production`, `DATASET=live`, its own signing secret and an exact HTTPS `APP_ORIGIN` without a trailing slash. Serve the web and API under that origin via HTTPS. Cookies use Secure and the `__Host-` prefix in production. Demo accounts and the reserved `@roadwatch.test` domain are unavailable there. Keep credentials out of `VITE_*` variables. Configure `TRUST_PROXY_HOPS` only for a verified, fixed proxy chain. See [DEPLOYMENT.md](DEPLOYMENT.md) for the production entry point, migrations and private storage requirements.

### Verification

| Command or URL | What to expect |
| --- | --- |
| [Health](http://localhost:3000/api/health) | Database, storage and vision availability and active dataset |
| [Dashboard API](http://localhost:3000/api/dashboard) | Counts and recent reports from PostgreSQL |
| [Analytics API](http://localhost:3000/api/analytics/overview) | Road health scores, inspection risk breakdown, trends, expenditures and CSV export (`/api/analytics/export.csv`) |
| [Sites API](http://localhost:3000/api/sites) | Locations, Digital Road Passports (`/api/sites/:id/passport`), and redacted public PDF dossiers (`/api/sites/:id/report.pdf`) |
| [Public Track API](http://localhost:3000/api/track) | Sanitized public complaint tracking (`/track`) without reporter PII or private evidence |
| [Guided Demo](http://localhost:3000/demo) | Repeatable development-only 7-step 18-day recurrence workflow (`DATASET=demo` only; rejected in production) |
| `npm run build` | Generate Prisma client, compile contracts and API, type-check and bundle the web app |
| `npm run test` | Isolated PostgreSQL integration, configuration, authorisation and FastAPI checks |
| `npm run test:e2e` | Chromium desktop and mobile checks with separate PostgreSQL, uploads and credentials on ports 3100, 4200, 8200 and 55434 |

Run build, API and vision tests, then browser tests in order. Prisma generation rewrites files used by running tests. The isolated [release regression](apps/api/test/refinement.test.ts) checks a synthetic 18-day observation across two months. Install Poppler's `pdftotext` for the extra PDF text, page numbering and redaction assertions.

Browser tests use `CHROMIUM_PATH`, then system Chromium at `/usr/bin/chromium`, then Playwright's Chromium. If needed, run `npx playwright install chromium`. The Prisma migration runner uses a version-matched WebAssembly engine. Node may print an experimental import notice. Upgrade the Prisma packages and schema engine together.

See the [architecture](docs/ARCHITECTURE.md), [engineering handover](FINAL_HANDOVER.md), and [hackathon schedule](docs/IMPLEMENTATION_PLAN.md).
