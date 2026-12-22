# RoadWatch AI — Engineering Handoff

**From:** GPT Codex (Phases 0–2) + Google Antigravity (Audit, Phase 3, Phase 4 & Phase 5)  
**Date:** 22 December 2026 (IST)  
**Repository:** `https://github.com/rahuldhaka2607/PARAKRAM-2026` (Branch `main`)

---

## 1. Repository & Working Directory Orientation

- **IDE Workspace Root:** `C:\Users\rahul\Desktop\PARAKRAM 2026`
- **Actual Git & npm Workspace Root:** `C:\Users\rahul\Desktop\PARAKRAM 2026\PARAKRAM-2026`  
  Always `cd` into `PARAKRAM-2026` before running `npm`, `git`, `npx`, or `node scripts/*.mjs`.

---

## 2. Current Implementation Snapshot (Phases 0–5 Complete)

- **Shared Contracts (`packages/contracts`):** Zod schemas & TypeScript contracts covering `Severity`, `SharedFilters`, enriched `sitesSchema` / `dashboardSchema` / `healthSchema` (`visionDetails`), Phase 3 recurrence types, and Phase 5 image analysis, detection, perceptual reuse review, and photo comparison contracts (`ImageAnalysisSummary`, `VisionPreviewResponse`, `PhotoComparisonResult`, `reuseReviewSchema`, `comparePhotosSchema`).
- **Database (`apps/api/prisma`):** PostgreSQL 17 with 5 non-destructive migrations (`20261101000000_foundation`, `20261102000000_accounts_and_work`, `20261222000000_phase3_repair_memory`, `20261222010000_phase4_severity`, `20261222020000_phase5_image_analysis`), 13 models, dataset-scoped composite foreign keys, and persistent OpenCV quality metrics, detection metadata, SHA-256 + 64-bit dHash values, and human reuse review columns on `Image` plus `predictedCategory` / `manualCategoryOverride` on `Report`.
- **Vision Service (`services/vision`):**
  - `requirements.txt` updated to binary-wheel ranges compatible with Python 3.12–3.15 (`opencv-python-headless>=4.11,<6`, `numpy>=2.2.6,<3`, `python-multipart>=0.0.9`).
  - `app/analysis.py`: OpenCV quality metrics (resolution, Laplacian blur variance, brightness, contrast, over/underexposure ratios, usability & recommendations), 64-bit perceptual dHash, and SHA-256.
  - `app/detector.py`: Optional CPU ONNX YOLO detector (`cv2.dnn.readNetFromONNX`) gated on `VISION_MODEL_PATH` + verified metadata JSON manifest; defaults to `detector_loaded: false` without fabricating predictions or confidence.
  - `app/comparison.py`: ORB + BFMatcher + RANSAC homography alignment returning visual surface difference overlay when viewpoint/lighting alignment succeeds, or explicit honest limitation messages without claiming structural strength, depth, or fraud.
- **Backend (`apps/api/src`):**
  - `vision.ts` & `evidence.ts`: Resilient Vision client with `VISION_TIMEOUT_MS`, non-blocking submission fallback (`UNAVAILABLE`/`TIMEOUT`), dataset-isolated exact & perceptual reuse flagging (`dhash` Hamming distance `<= 5`), `/api/images/preview`, `/api/images/:id/analyze` (retry), `/api/images/:id/reuse-review` (staff confirmation/dismissal), and `/api/cases/:id/compare`.
  - `analytics.ts`, `recurrence.ts`, `cases.ts`, `app.ts`: Synchronized map/dashboard analytics, repair-cycle recurrence engine, case detail serialization, and live Vision health details.
- **Frontend (`apps/web/src`):**
  - `components/PhotoCompare.tsx`: Interactive before/after comparison supporting draggable slider, side-by-side view, aligned visual change overlay, zoom/pan, and full-screen modal.
  - `components/ImageQualityBadge.tsx`: Quality telemetry card, retry-analysis button, reuse warning banner, and inline staff reuse review form.
  - Updated `Report.tsx`, `Cases.tsx`, `RecurrenceAlert.tsx`, and `Settings.tsx` alongside existing Map, Dashboard, History, and Admin views.

---

## 3. Verified Commands & Windows 11 Environment Notes

- **Setup:** `npm run setup` — installs `.venv` cleanly on Windows 11 (Python 3.15.1) with prebuilt binary wheels and generates/builds workspaces.
- **Build:** `npm run build` — passes cleanly (Prisma client generation, `@roadwatch/contracts`, `@roadwatch/api`, `@roadwatch/web`).
- **Tests:** `npm test` — **9/9** `@roadwatch/api` Node/PostgreSQL integration tests pass (`auth`, `foundation`, `recurrence`, `dashboard-map`, `vision-integration`) AND **8/8** Python Vision tests (`test_health.py` + `test_analysis.py`) pass.
- **E2E Browser Tests:** `npm run test:e2e` — **13/13** Playwright Chromium tests pass (`auth`, `phase-one`, `phase-three`, `phase-four`, `phase-five`) with live FastAPI OpenCV Vision active on port `8200`.
- **Local Demo Stack:** `npm run dev:demo` starts embedded PostgreSQL (`55432`), FastAPI Vision (`8100`), Express API (`4100`), and Vite (`http://localhost:3000/`).

### Remaining Environment Notes
1. **No Default Pretrained Detector Weights Bundled:** By design, `detector_loaded` is `false` until a verified ONNX model and manifest are supplied via `VISION_MODEL_PATH`; all manual damage reporting, OpenCV quality checks, photo comparison, and reuse hashing remain active.
2. **Playwright Leftover Temp Dirs:** On Windows, `npm run test:e2e` may leave `.local/e2e-*` temp folders after teardown; safe to remove without touching `.local/pg17`, `.local/uploads`, or `.local/*password*` / `jwt-secret`.

---

## 4. Non-Negotiable Architecture & Product Guardrails

1. Preserve the existing React/Vite/Express/Prisma/PostgreSQL/FastAPI architecture and visual assets.
2. Preserve `demo` vs `live` dataset isolation in all queries, foreign keys, analytics, hashes, and file routes.
3. Never fabricate AI detections, confidence scores, heatmaps, structural strength/depth/fraud claims, or durability/health numbers without underlying database records.
4. Keep `Asia/Kolkata` (`IST`) formatting and zero secrets in code/logs/`VITE_*`.

---

## 5. Next Action

Phase 5 is verified, documented, cleanly tested, and pushed to `main`. **Wait for the user's Phase 6 instructions** before starting Phase 6.
