# Hackathon Demo Data

[Open the dashboard](https://roadwatch-hackathon.onrender.com/dashboard) · [Presenter login](https://roadwatch-hackathon.onrender.com/login) · [Health](https://roadwatch-hackathon.onrender.com/api/health)

RoadWatch AI uses fictional cases, organisations and people. The locations are approximate examples around Ghaziabad, Noida and Delhi. The figures do not represent government statistics, inspections, expenditure or endorsements. No government dataset was imported.

## Verified release

Render Free in Singapore reported [08cee71](https://github.com/rahuldhaka2607/PARAKRAM-2026/commit/08cee7143c1879e4a6442b8f0e0df08766ed2a4e) live. Neon Free hosts this service's separate database. The gated checks verified sign-in, role restrictions, exports, evidence and the initial dataset. The public server checked the homepage, health, dashboard, illustration, summary and CSV over loopback before opening its port. Direct HTTPS checks from the deployment workspace were blocked by its network policy.

The starting snapshot contains 100 complaints across 40 locations. Of the 50 repair claims, 45 are approved and five await inspection. The remaining 50 complaints have no repair claim. The dashboard therefore shows 45 resolved and 55 pending. Of 20 confirmed recurrences, 15 are under warranty, 10 are escalated and six have recorded missed response deadlines. These groups overlap. The briefing covers the full seeded set, while the dashboard filters apply to the charts and KPIs below it.

## Present the demo

1. Open the demo dashboard. Check the **Hackathon Demo Data** banner. Expand **Explore repair evidence, departments and warranty cases**. Pick a defect type to compare damage, repair and recurrence. The nine generated illustrations in [the source sheet](scripts/hackathon/evidence.png) are reused across fictional cases.
2. Follow a road link to its Digital Road Passport. The interval measures time to the next observed damage. Download the redacted PDF. Use the map and road history to compare nearby sites.
3. Use the administrator view for contractor performance, inspection activity, expenditure estimates and the accountability queue. A warranty review means a recurrence was observed during coverage. Only simulated missed response deadlines have violation events. No finding of contractor fault is implied.
4. Use different browser profiles for different roles. Use only fictitious information and synthetic uploads. No public registration is allowed. Changes persist across restarts.

## Private sign-in

Open Render → **roadwatch-hackathon** → **Environment**. Reveal only the needed password in a private window, away from screen sharing. Choose the matching account in the demo login selector. Never share Render or database access with judges.

| Role | Login | Render secret name |
| --- | --- | --- |
| Citizen | `citizen@roadwatch.test` | `DEMO_CITIZEN_PASSWORD` |
| Municipal administrator | `admin@roadwatch.test` | `DEMO_ADMIN_PASSWORD` |
| Contractor | `contractor@roadwatch.test` | `DEMO_CONTRACTOR_PASSWORD` |
| Inspector | `inspector@roadwatch.test` | `DEMO_INSPECTOR_PASSWORD` |

Each password is generated separately. To rotate one, set that variable to a new unique random 24–48 character password in Render and choose **Save and deploy**. Startup updates its bcrypt hash and revokes old sessions for that account. Other roster identities have no distributed password. The contractor can see its assigned work and has no municipal assignment or verification powers.

## Isolation and testing

- The demo uses a separate Free service and the `roadwatch_hackathon` PostgreSQL database. Normal production settings reject demo data. The isolated profile requires a dedicated `rw_demo_` login, `HACKATHON=isolated`, `DATASET=demo`, production cookies, a distinct signing key and private PostgreSQL media. No production migration or production deployment is required.
- On first setup only, run the gated deployment with the matching migration URL, `PROVISION_RUNTIME_ROLE=yes`, `CHECK_HACKATHON=yes` and a private staging key. The seed verifies its database and role, writes an empty database transactionally and never resets existing data. Remove the owner URL, provisioning flag, check flag and staging key before selecting `RELEASE_MODE=hackathon`. Public startup runs read-only checks that tolerate later changes.
- On Node 24 with dependencies and Chromium installed, run `npm run build` and `node scripts/hackathon/test.mjs`. The test creates a disposable local PostgreSQL instance. It checks the isolation guards, all four roles, aggregate counts, evidence permissions, exports, server restart and responsive layouts. Set `CHROMIUM_PATH` if needed.
- Render free hours and Neon quotas are shared. Open the site before presenting to allow for cold starts. Restart only **roadwatch-hackathon** from **Manual Deploy → Restart service**. Check `/api/health` for `dataset=demo`, database and storage readiness. Manual reporting works without the optional vision worker. Suspend the demo after the event to conserve shared hours.
