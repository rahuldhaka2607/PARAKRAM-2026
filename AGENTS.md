# RoadWatch AI

**Every Repair Has a History.**

Build a road infrastructure accountability and repair durability platform for Indian cities. The 12-hour hackathon goal is a reliable live demonstration. A road location keeps its history across repairs. Use that history to identify recurring damage, measure the time until damage is observed again and prioritise inspections.

## Working agreement

- Read [PROGRESS.md](PROGRESS.md), the [implementation plan](docs/IMPLEMENTATION_PLAN.md) and the [architecture](docs/ARCHITECTURE.md) before changing code. Check the working tree for existing work.
- Follow the user's current phase prompt. Treat the proposed schedule, design defaults and thresholds as adjustable. A checklist entry alone does not authorise starting a later phase.
- Preserve working functionality in every phase. Never delete unrelated files or overwrite user changes. Keep changes small, modular and easy to understand.
- Maintain a single command at the repository root to run all required services, with documented prerequisites. Provide a root `.env.example` with safe placeholders. Never expose API keys, database credentials, passwords or signing secrets in the repository, browser bundle, logs, fixtures or responses.
- After every phase, run the relevant tests and builds, check previous workflows and fix errors before declaring completion. Record what ran, what passed, what could not run and why. Keep completed tasks, pending tasks and known issues current in `PROGRESS.md`.

## Publish each completed phase

- Once the phase checks pass and `PROGRESS.md` is current, automatically commit the completed phase and push directly to `main` in [rahuldhaka2607/PARAKRAM-2026](https://github.com/rahuldhaka2607/PARAKRAM-2026). The user has authorised this for future phases.
- Fetch the latest `main`, preserve concurrent work and review the staged changes. Include only the project's phase files. Exclude secrets, private environment files, `node_modules`, virtual environments, local databases, uploads and generated build output. Keep the safe `.env.example` template.
- Use a descriptive commit message with the phase number. Push without force, verify the commit on GitHub's `main` and provide its link in the phase summary. Report any unresolved conflict or access failure. Wait for the user's next phase prompt before starting another phase.

## Technology choices

| Area | Stack |
| --- | --- |
| Web | React with Vite, TypeScript, Tailwind CSS, shadcn/ui, Lucide React, Framer Motion, React Router, TanStack Query, Recharts, Leaflet with OpenStreetMap |
| API | Node.js, Express.js, TypeScript, PostgreSQL, Prisma ORM, JWT authentication, bcrypt, Zod validation, pdfkit, qrcode |
| Image analysis | Python, FastAPI and OpenCV. A pretrained pothole detector is optional (`VISION_MODEL_PATH`). |
| Images | Local persistent file storage in development (`UPLOAD_DIR`). Cloud object storage is optional for production. |

## Product and data requirements

- Deliver working end-to-end flows using real backend APIs and persistent database storage. Calculate dashboard statistics from stored records. Never hardcode totals, trends or chart values.
- Give each repair site a stable identity. Preserve earlier reports, reviews and repairs. Use distance to suggest nearby sites, and require evidence and human review to establish recurrence. Keep duplicate reports from inflating counts.
- Describe durability as an observed interval. Show the underlying dates and distinguish repairs still under observation. Avoid claims about the exact failure time, fault or workmanship.
- Identify seeded demonstration records clearly wherever they appear. Keep demonstration activity separate from real data, including metrics and inspection queues.
- Never fabricate AI detections, predictions or confidence scores. Label measured image properties accurately. Preserve manual reporting and review when analysis is unavailable.
- Every visible button and control must work. Omit unfinished actions. Provide loading, error, retry where appropriate, success and empty states. Check desktop and mobile layouts, keyboard use and readable labels.
- Use realistic Indian locations and examples, Indian date and number formats, and explicit IST for local times. Use fictional, clearly labelled demo events.
- Optimise for a live presentation. Rehearse the core workflow with a fresh start, a page refresh, unavailable map tiles and unavailable image analysis. Prioritise a dependable repair timeline over optional features.
