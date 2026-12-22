# RoadWatch AI implementation plan

**Every Repair Has a History.** · 12-hour hackathon baseline + Phase 3–12 continuation roadmap

The demonstration should answer one question for a particular stretch of road. **When did damage first reappear in the records after the last repair, and why should an inspector visit now?**

Use one Ghaziabad location for the walkthrough. The Phase 2 synthetic dataset also covers Noida and Delhi. Start with a labelled fictional repair, submit fresh evidence at the same site, review it, then record another repair. Refresh to show that both repair cycles remain visible. The [architecture and folder structure](ARCHITECTURE.md) describe the proposed design. Track actual work in the [development checklist](../PROGRESS.md), and see [PROJECT_AUDIT.md](../PROJECT_AUDIT.md) and [HANDOFF.md](../HANDOFF.md) for the Phase 2 transfer baseline.

## Post-transfer execution roadmap (Phases 3–12)

Phases 0, 1, and 2 are complete and verified. Following the transfer to Google Antigravity, ongoing development will proceed sequentially across **Phases 3 through 12** based on the user's explicit per-phase prompts (per [AGENTS.md](../AGENTS.md), no later phase begins until instructed):

- **Phases 3–6 (Baseline continuation targets below):** Repair history and recurrence tracking (Phase 3), map/dashboard filter synchronization (Phase 4), OpenCV image evidence pipeline (Phase 5), and full rehearsal/hardening (Phase 6) — subject to user confirmation and updates in each phase prompt.
- **Phases 7–12 (Upcoming user-directed expansion phases):** Reserved in [PROGRESS.md](../PROGRESS.md) and populated as each phase prompt is issued by the user after Phase 3.

## Proposed schedule (Original 12-hour baseline)

Times are elapsed hours from the start of implementation. Each window includes testing and fixes. The user's phase prompts determine the actual scope.

| Phase | Window | Deliverable | Exit check |
| --- | --- | --- | --- |
| 1. Foundation | 00:00–01:30 | Set up workspaces, configuration, service health checks, PostgreSQL and Prisma migrations, an empty web shell and a root development command. | Start from documented prerequisites. Verify web → API → database and vision health. Restart and verify persistence. |
| 2. Accounts and reporting | 01:30–04:00 | Add persistent sessions and all four roles. Support reports, uploads, assignments, inspection records, completion claims, verification, administration and public history. Include labelled fixtures. | Submit a real request, reopen the saved photo and report after refresh, and reject invalid inputs and unauthorised writes. |
| 3. Repair history | 04:00–07:00 | Extend reviews to confirmed recurrence, duplicate handling, elapsed days and inspection prioritisation. | Demonstrate two repair cycles at one site. Test duplicate reports, parallel roads, same-day recurrence and a repair with no later observation. |
| 4. Map and dashboard | 07:00–09:00 | Connect the Leaflet map, site list, history, queue and Recharts dashboard to the same stored data. | Verify filters and counts against database fixtures. Submit a report and see affected views update. Repeat with map tiles blocked. |
| 5. Image evidence | 09:00–10:00 | Connect FastAPI and OpenCV for genuine measurements of uploaded images. | Run a real image through the service. Verify manual review still works on timeout, invalid input or absent model. |
| 6. Rehearsal | 10:00–12:00 | Freeze features, finish responsive and failure states, test the integrated system, write startup and demo notes, and rehearse twice. | Pass builds and tests, restart without losing history and complete the demo on desktop and mobile without editing the database. |

## Product walkthrough

| Screen | User task | Evidence of success |
| --- | --- | --- |
| Explore | Find a road using a map pin or searchable list. | Both open the same stable site URL. The list works without tiles. |
| Report damage | Choose a site or place a new pin, verify the road and direction, attach a photo and submit. | A receipt links to the saved, pending report. A retry cannot create another copy. |
| Site history | Compare dated evidence before and after a repair. | A chronological timeline shows the repair, subsequent observations, review decisions and any measured interval. |
| Inspections | Understand the priority reason, review evidence and record a decision or completed repair. | The queue changes and the dated action stays in the site history. |
| Dashboard | Check open work, repeat damage and observed intervals. | Counts and chart labels identify the data scope and link back to the relevant records. |

On mobile, put the road name, status, primary action and latest event first. On desktop, keep map and list selection in sync. Use text alongside status colours. Retain form inputs on recoverable errors and show the next useful action on empty screens.

## Three-minute demonstration target after recurrence tracking

For the working Phase 2 walkthrough, follow the [local demonstration](../README.md#local-demonstration).

1. **0:00–0:30** · Open the demo dataset for Ghaziabad. Identify the demo banner and a previously repaired site on Indirapuram Main Road. Show the repair date and earlier evidence.
2. **0:30–1:15** · Submit a photo against that site, then a second photo as a separate report of the same damage. Show the two pending reports under one site in the inspection queue. Explain its priority. The previous repair has no confirmed recurrence yet.
3. **1:15–2:15** · Use an inspector session to confirm the location and damage. Show the first observed date, elapsed days and updated dashboard. Review a second report for the same damage and verify the recurrence count holds steady.
4. **2:15–3:00** · Record a new repair. Refresh the site URL to show both repairs, the earlier measured interval and the new observation period. End with the updated queue.

Prepare two signed-in browser sessions and local sample images before presenting. Use separate demo sites for each rehearsal or a fresh isolated demo dataset. Anchor the demo repair a few days before seeding so the live submission demonstrates early recurrence. Preserve the original fixture dates on repeat seed runs.

## Scope decisions under time pressure

- Protect reporting, persistent evidence, site identity, inspection decisions, repair history, honest metrics, a working map/list and the full rehearsal window.
- Focus the presentation on a single city, the four role handoffs, one queue and one useful chart. Reduce visual polish and filter options first. A pretrained model and Cloudinary can wait until after the demo.
- If GPS is denied, allow pin placement or manual coordinates. If tiles fail, keep list search and coordinate entry working. If image analysis fails, show its status and continue manual review. If storage or the database fails, preserve the form and show a retryable error without claiming success.
