# PARAKRAM-2026

## RoadWatch AI

**Every Repair Has a History.** Follow the reports, inspections and repairs attached to a road location.

Phase 1 includes a guest workspace, all 13 page routes, database-backed dashboard totals and a map with a site list. The submission guide and disabled account forms explain the workflows still to come. See [PROGRESS.md](PROGRESS.md) for current scope.

### Start locally

Use a non-root account with Node.js 24.5 or newer, npm, and Python 3.12 with venv and pip. Run these commands from the repository root. The first two are one-time setup steps.

```sh
npm ci
npm run setup
npm run dev
```

Open [the landing page](http://localhost:3000/) or [the dashboard](http://localhost:3000/dashboard) on the machine running the app. Use the dashboard search button or Ctrl/⌘ + K to find a page. Appearance and sidebar preferences are local to the browser. Stop the development session with Ctrl+C. Restart with `npm run dev`.

### Configuration and data

- No credentials are required for the default local setup. To override the defaults, use a private root `.env` based on [the example](.env.example). Keep configuration, uploads and database files outside version control.
- The development command generates the Prisma client, compiles contracts, starts a private PostgreSQL 17 cluster on port 55432 and applies pending migrations. Data persists in `.local/pg17`. Keep the generated password file with this cluster. Local images will use `.local/uploads`.
- If you supply `DATABASE_URL`, use a dedicated development PostgreSQL database with permission to create tables. The command applies migrations to that database. Use a different database for production.
- The default dataset is `live` and starts empty. `DATASET=demo` selects the separately labelled demo scope. No fixtures are automatically inserted.
- Vite serves the web app on port 3000 and proxies `/api` to Express on loopback port 4100. FastAPI listens on loopback port 8100. The web server binds all interfaces for development previews. Use it on a trusted network.
- The migration runner uses Prisma's version-matched WebAssembly engine and PostgreSQL adapter. Node may print an experimental WebAssembly import notice. Upgrade the Prisma packages and matching schema engine together.
- Direct access to OpenStreetMap tiles is needed for the basemap. If tiles fail, the site list stays available. The map starts in Bengaluru. Site coordinates only appear for stored records.
- Only service readiness is implemented for OpenCV. JWT and bcrypt are installed for the planned account phase. This guest build should not be used to store personal information.

### Check the installation

| Command or URL | What to expect |
| --- | --- |
| [Health](http://localhost:3000/api/health) | Database, storage and vision availability and the active dataset |
| [Dashboard API](http://localhost:3000/api/dashboard) | Counts and recent reports from PostgreSQL |
| [Sites API](http://localhost:3000/api/sites) | Sites for the current dataset |
| `npm run build` | Generate Prisma client, compile contracts and API, type-check and build the web app |
| `npm test` | Isolated PostgreSQL integration, configuration and FastAPI checks |
| `npm run test:e2e` | Playwright checks at desktop and phone widths. Reuses the dev server or starts one. |

Browser tests use `CHROMIUM_PATH`, then system Chromium at `/usr/bin/chromium`, then Playwright's Chromium. If none is installed, run `npx playwright install chromium`. If a port is busy, change its value in `.env` and restart. If the API or vision service is unavailable, check Profile & Settings for the individual service status.

See the [architecture](docs/ARCHITECTURE.md) and [hackathon schedule](docs/IMPLEMENTATION_PLAN.md).
