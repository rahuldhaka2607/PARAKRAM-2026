# RoadWatch AI · Phase 12 hosting guide

[RoadWatch AI](https://roadwatch-ai-8kif.onrender.com) · [API health](https://roadwatch-ai-8kif.onrender.com/api/health) · Render Free in Singapore runs [66a25a7](https://github.com/rahuldhaka2607/PARAKRAM-2026/commit/66a25a7564246617edeb7fbc0aff65cd7a90bdd2). The web client and Express share this origin. Automatic deploys are off.

## Render Free and Neon Free

The [Render blueprint](render.yaml) defines one Node web service on the free plan. [The hosted entry point](scripts/render.mjs) serves the Vite build and Express API from the same origin. The Render edge terminates HTTPS. Express listens on the assigned `PORT`. It uses `APP_ORIGIN` when set, otherwise `RENDER_EXTERNAL_URL`. Keep `NODE_ENV=production`, `DATASET=live` and the generated `JWT_SECRET`. A missing or invalid release mode blocks startup. Automatic deployments are off.

The hosted profile selects `MEDIA_STORE=postgres`. The ninth, additive migration creates private `ImageContent` and `RepairDocumentContent` tables. Prisma saves the bytes and metadata together. File reads require the existing case permissions. The app stores no evidence on the ephemeral web disk. The database backup must include both new tables. **Use a fresh hosted database** or separately migrate and verify all legacy filesystem payloads before changing storage modes. The migration leaves existing files untouched.

### Release verification

- Render started the protected deployment, ran nine migrations and verified restricted database privileges. Hosted staging exercised secure sign-in, complaint submission with coordinates, contractor assignment, repair, inspection, recurrence, analytics, passport and two PDF exports. After a Render restart, authenticated reads retrieved the JPEG and original private PDF. Anonymous requests returned 401.
- Neon Free hosts separate PostgreSQL 18 databases in the existing RoadWatch project. Synthetic records remain in `roadwatch_staging`. The fresh `roadwatch_live` database received all nine migrations and contained no accounts, reports or roads before publication. The default database was left untouched.
- The public deploy removed the owner URL, provisioning flag and staging key. Startup checked the homepage, map and reporting routes, dashboard API, demo restrictions, database and media readiness over loopback. Render marked the service live with `/api/health` configured. The deployment workspace blocked direct external HTTPS testing. Mobile layout, simulated GPS and unavailable tile handling passed local Chromium tests. Check real GPS, tiles, proxy headers and throttling on the target network.
- No privileged application account was created. The designated operator must register on the production website. Registration grants citizen access. An authorized database operator must confirm the person and account ID independently, then use the first-access procedure below on `roadwatch_live`. Never promote an account based on its email address alone. Keep synthetic testing on staging and leave the vision worker disabled on this plan.

### Prepare staging

1. Confirm that both accounts offer free resources. Do not continue if the selected plan or a required add-on has a charge. Choose a compatible region for the two services. Free capacity may sleep, throttle or run out of quota. Set spending controls where available. Monitor database bytes, compute, bandwidth and build minutes.
2. Reuse the existing **RoadWatch** Neon Free project in Singapore (PostgreSQL 18). Select `roadwatch_staging` for synthetic checks. The staging and live databases share the project's capacity. Use a separate, verified empty database for initial production setup. If a candidate database contains unrelated data, leave it untouched. Never copy staging into production or run the demo launcher or seeds on a hosted database.
3. Use a direct owner connection for migrations and a separate ordinary login role for the application. Use secure provider controls or a trusted SQL client with a private password prompt. Do not share connection strings, API tokens or screenshots of secrets. In an empty dedicated database, as the migration owner, the following grants let a previously created ordinary login named `roadwatch_app` access the application tables.

```sql
GRANT USAGE ON SCHEMA public TO roadwatch_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO roadwatch_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO roadwatch_app;
```

4. For a new installation only, in Render choose **New → Blueprint**, authorize only the RoadWatch repository, select `main` and review [render.yaml](render.yaml). Confirm one free web service. Supply `DATABASE_URL` with the ordinary role and `MIGRATION_DATABASE_URL` with the direct migration owner URL for the **same** database. Keep both in Render's protected environment. Remote connections use certificate verification. Use provider API keys only for provisioning, never as web service variables. The build needs dev dependencies for Prisma's WebAssembly runner.
5. Leave `RELEASE_MODE=staging`. Check that the build passes, migrations finish and Render health is green. The first deployment on an empty database should apply nine migrations. Repeating against the same database applies zero. After migration, revoke privileges on `public."_prisma_migrations"` from `roadwatch_app`. Remove `MIGRATION_DATABASE_URL` and redeploy. Restore it only for deliberate schema upgrades after backup. Review any remaining table permissions. Do not give the app role ownership or DDL privileges.
6. Open the assigned HTTPS URL. Staging requires HTTP Basic username `review` and the generated `STAGING_KEY` in addition to normal application login. Only `GET /api/health` bypasses this staging gate. Verify 401 on the homepage without credentials and 200 on health with live data, storage and database ready. Check that genuine ingress appends the client IP last before relying on `TRUST_PROXY_HOPS=1`. Retest rate limiting from two different networks. If the proxy chain differs, fix trust settings before release.
7. Run the acceptance checks below with synthetic records. Restart the app and retrieve a photo and private document through the signed-in API. Check the same paths anonymously for 401. A missing optional vision worker is expected on this plan. Verify manual submission, simulated outages and real map access. Record the real URL, release revision and results privately.

### Restricted role provisioning for the API-managed deployment

The API deployment can set `PROVISION_RUNTIME_ROLE=yes` **only during gated setup**. It supplies a direct owner URL and a separate runtime URL for the same host and database. The latter must have a new random login named `rw_stage_` or `rw_live_` plus 16 random lowercase hex digits and a 64-character random hex password. The [provisioning script](scripts/provision-runtime.mjs) creates the ordinary role, grants data access to owner-created application tables and verifies that the role cannot create tables or write the migration ledger. Use dedicated databases only. Remove the provisioning flag and owner URL before public traffic. New migrations that add tables need corresponding grants.

### Optional deployment checks

Set `VERIFY_DEPLOYMENT` only for the matching release. [The check](scripts/verify-deploy.mjs) uses the built app on a temporary loopback port before opening the service. It never sends credentials to a third party. Keep normal external HTTPS checks in place.

- `staging` requires the staging gate, a staging login and the database named `roadwatch_staging`. It creates synthetic records on the first empty run. Restart with the same staging key to verify private media, history, PDFs and analytics without creating the records again.
- `empty` requires the staging gate and a live login on a separate database. Use it only for the initial production setup to verify that there are no users, reports or road segments.
- `public` requires public release mode and a live login. It checks access to the homepage, core routes, dashboard, database and storage without submitting data.

### Publish, maintain and restart

- **Cutover** · Keep the gate closed. Point the service at the fresh production database with matching migration credentials, apply migrations, remove owner access as above, rotate the session key and set a new staging key. Arrange separate identity verification for the first administrator as described below. Confirm the live database contains no test complaints or demo users. Only after these checks, set `RELEASE_MODE=public` in **Render → service → Environment** and choose **Save and deploy**. Remove the staging key. Confirm the real homepage and `/api/health` from a signed-out browser. Run write tests on isolated staging or with authorized real records. Never fabricate public complaints.
- **Restart** · In **Render → roadwatch-ai → Manual Deploy → Restart service**, keep the current revision and settings. Wait for the service to be live. Open the service's HTTPS URL with `/api/health` appended. Expect HTTP 200, `database=true`, `storage=true` and `dataset=live`. Recheck a protected upload. A cold start can delay the first request.
- **Upgrade** · Back up PostgreSQL including media and test a restore. Run `npm run build` followed by `node --test scripts/test-hosted.mjs` on Linux with OpenSSL, Chromium and the repository dependencies installed. The test uses a new local PostgreSQL cluster, a temporary TLS certificate and simulated GPS. It never connects to the hosted service. Review and push the commit, then select **Manual Deploy → Deploy a specific commit** in Render. Apply migrations with the limited-time owner connection. Check health and the prior data before resuming traffic.
- **Rollback** · Pause writes, close the staging gate and use the last known compatible deploy from Render's Events page. Recheck the schema and access settings. A code rollback does not reverse migrations. Restore a matched backup separately if necessary. Never reset the live database. Rotate provider tokens after provisioning and remove obsolete credentials.
- **Limits** · PostgreSQL media consumes the same limited allowance as records. Before sustained use measure typical photo sizes and enforce retention and capacity limits. The free profile leaves FastAPI off to conserve memory. The separate loopback profile below supports it. No verified model is bundled.

## Alternative host with persistent disk

A small Linux host with persistent disk can serve the built web client, run Express and optionally run FastAPI. Use a dedicated PostgreSQL 17 database on private networking or a managed PostgreSQL service with TLS. For a low-cost trial, compare a free compute allowance plus a persistent disk with a managed PostgreSQL free tier such as Neon or Supabase. Check the provider's current volume persistence, sleep, region, storage, backup and connection limits. A static-only host cannot run this stack. An ephemeral app filesystem loses uploads on redeploy.

Use one public HTTPS origin. Only the reverse proxy listens publicly. Keep Express and optional vision in the **same network namespace as their callers**. Express binds to loopback and the API contacts FastAPI on loopback. On a container platform the ingress process must share the API's network namespace or relay traffic locally. A separate remote vision URL is not supported by the current client. Keep the database, file volume and service ports private.

### Build and migrate on a disk-backed host

1. Pin the reviewed Git revision. Use Node 24.5+ and npm in a Linux build environment matching the runtime CPU and OS for Sharp and bcrypt. Use a non-root service account. From the root run `npm ci --include=dev` and then `npm run build`. This generates Prisma, builds contracts, compiles the API and produces the static SPA. Keep the workspace layout, installed dependencies and built packages. The API needs `packages/contracts/dist` and its generated Prisma runtime.
2. Back up the target database and private media together. Test recovery in a separate environment before an upgrade. A new database must be empty. Use a direct database connection with migration privileges for the one-time job. Inject `DATABASE_URL` through the runner's secret store. Never print the URL or pass it as a shell argument.
3. Apply the nine migration directories once per release before admitting traffic. The command below invokes the repository's Prisma WebAssembly runner from the root. The job needs the migration files, schema and development dependencies. The second run should report zero pending migrations. Stop on failure and check the migration history. Do not reset the database or use schema push.

```sh
node --input-type=module -e 'import { migrate } from "./scripts/migrate.mjs"; const result = await migrate(process.env.DATABASE_URL); console.log(result.appliedMigrationNames.length)'
```

4. Start the API with the restricted application database account. Run `node apps/api/dist/index.js` under a supervisor from the workspace root. The compiled entry point reads the process environment directly. The development launcher, automatic demo seeding and `admin:create` are disabled in production.
5. For first access, have the designated administrator self-register on the target production database. Have an authorized database operator verify identity and elevate that specific active live account to `ADMINISTRATOR` in an audited transaction. Check the ID, dataset and origin and require exactly one affected row. Revoke existing sessions and sign in again. Assign the other staff roles through the admin UI. Keep public registration citizen-only.

### Runtime configuration on a disk-backed host

| Variable | Setting |
| --- | --- |
| `NODE_ENV` and `DATASET` | Set `production` and `live` explicitly. Use separate databases, keys and media for demo, staging and production. |
| `DATABASE_URL` | Dedicated PostgreSQL connection string from the secret store. Enforce TLS certificate verification for managed connections. Set pool sizes to stay inside the provider limit. |
| `JWT_SECRET` | Private high-entropy random value of at least 32 characters. Keep stable across restarts. Rotation invalidates sessions. |
| `APP_ORIGIN` | Exact canonical HTTPS origin, for example `https://roads.example.org`. No path or trailing slash. This governs write checks and PDF passport destinations. |
| `API_PORT` | Required. Choose an unused loopback port, conventionally `4100`. Route `/api/` there with the prefix intact. |
| `UPLOAD_DIR` | Required absolute path on a persistent private mount, writable by the service account. Create it before startup with restrictive permissions. Store photos and documents outside the web root. |
| `VISION_PORT` | Required even when the worker is absent. Conventionally `8100`. Keep this port private. |
| `VISION_TIMEOUT_MS` | Optional, defaults to `5000`. Unavailable analysis must leave manual submission usable. |
| `TRUST_PROXY_HOPS` | Defaults to `0`. Use `1` only for exactly one trusted proxy on every path that overwrites forwarding headers. Check the real ingress path before changing it. |
| Optional policy inputs | See [.env.example](.env.example) for proximity, ordered recurrence thresholds and five health weights totaling 100. No database, model or signing credentials belong in `VITE_*` variables. |

## HTTPS and files

Serve `apps/web/dist` with SPA history fallback. An example Nginx location configuration inside the site's TLS server block follows. Configure the certificate, canonical host, HTTP-to-HTTPS redirect and security headers at the edge. Replace the paths and ports with the actual deployment values.

```nginx
root /srv/roadwatch/apps/web/dist;
location /api/ {
    client_max_body_size 6m;
    proxy_pass http://127.0.0.1:4100;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_read_timeout 35s;
}
location / {
    try_files $uri $uri/ /index.html;
}
```

This example assumes a single direct proxy. Keep API responses uncached and pass cookies and Origin headers unchanged. Check `Secure`, `HttpOnly`, `SameSite=Lax` and the `__Host-` cookie prefix over TLS. Confirm per-client login throttling. The in-memory rate limiter is per process. Start with a single API instance. Multiple replicas require shared storage and a coordinated throttling plan.

The proxy allowance includes multipart overhead. The API enforces 5 MiB per image, checks up to 24 megapixels and re-encodes JPEG/PNG/WebP input. Private PDF attachments need a content scanning and retention policy before accepting untrusted uploads. The built-in PDF signature check alone does not classify content safety. Serve attachments through authorized API routes only. Monitor disk use, test file restores and preserve the dataset subdirectories.

## Optional vision

Use Python 3.12 with a virtual environment. From the repository root install `services/vision/requirements.txt` in that environment. Start the service from `services/vision` with the same virtual environment active.

```sh
python -m uvicorn app.main:app --host 127.0.0.1 --port "$VISION_PORT"
```

Keep `VISION_MODEL_PATH` and `VISION_MODEL_MANIFEST` unset without validated weights. OpenCV measures photo quality and geometric alignment. A missing detector is expected. Validate the health response and try an image with vision stopped. Map tiles also depend on external access. Check provider policy, attribution and capacity on the target network and verify offline list navigation.

## Acceptance and recovery

- Verify `GET /api/health` returns 200, `dataset=live`, `database=true` and `storage=true`. A missing optional service can report `vision=false`. Confirm that the demo story and demo accounts are inaccessible.
- Test a direct SPA reload, mobile HTTPS GPS and login return, role denial, logout, upload, authorized read and restart persistence. Scan a real QR code against the deployed origin. Check the public passport and PDF for private markers with a separate signed-out browser. Confirm the review and recurrence workflow against isolated staging data.
- Check backups, restore, monitoring, rate limits, secret rotation, request size limits, sanitized logs and outage alerts before public access. Collect response time and memory measurements for image analysis, exports and large histories.
- If a release fails, stop incoming writes, preserve diagnostic information without credentials and revert to the last compatible application build. If the schema is incompatible, recover the matched database and media snapshot in isolation, reconcile any intervening writes and verify the recovered stack before switching traffic.
