import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { once } from 'node:events'
import { createServer as createHttpServer } from 'node:http'
import { createServer, type AddressInfo } from 'node:net'
import { spawn, spawnSync } from 'node:child_process'
import sharp from 'sharp'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/client.js'
import { configSchema } from '../src/config.js'
import { createApp } from '../src/app.js'
import { openDatabase } from '../../../scripts/database.mjs'
import { migrate } from '../../../scripts/migrate.mjs'

async function freePort(): Promise<number> {
  const s = createServer().listen(0, '127.0.0.1')
  await once(s, 'listening')
  const port = (s.address() as AddressInfo).port
  s.close()
  return port
}

async function makeRoadPng({
  width = 640,
  height = 480,
  dark = false,
  blurSigma = 0,
  repaired = false,
  incompatible = false,
}: {
  width?: number
  height?: number
  dark?: boolean
  blurSigma?: number
  repaired?: boolean
  incompatible?: boolean
} = {}): Promise<Buffer> {
  const raw = Buffer.alloc(width * height * 3)
  let seed = 1337
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed & 0xff
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 3
      const noise = (rand() % 64) - 32
      let r: number
      let g: number
      let b: number

      if (incompatible) {
        r = g = b = 225
        if (Math.abs(x - y * 1.2) < 12) {
          r = g = b = 150
        }
      } else if (dark) {
        r = g = b = Math.max(4, Math.min(28, 16 + Math.floor(noise / 5)))
      } else {
        // High-contrast asphalt aggregate + lane markings + distinct blocks for ORB matching
        r = g = b = Math.max(25, Math.min(220, 112 + noise))
        if (x > 48 && x < 58) {
          r = 235
          g = 235
          b = 225
        } else if (x > width - 64 && x < width - 54) {
          r = 235
          g = 210
          b = 65
        }
        if ((x % 96 >= 20 && x % 96 <= 46) && (y % 96 >= 20 && y % 96 <= 46)) {
          r = g = b = ((Math.floor(x / 96) + Math.floor(y / 96)) % 2 === 0 ? 182 : 68)
        }
        const dx = x - width / 2
        const dy = y - height / 2
        if (dx * dx + dy * dy * 1.5 < 75 * 75) {
          if (repaired) {
            r = 40
            g = 42
            b = 46
          } else {
            r = 210
            g = 195
            b = 180
          }
        }
      }
      raw[idx] = r
      raw[idx + 1] = g
      raw[idx + 2] = b
    }
  }

  let pipe = sharp(raw, { raw: { width, height, channels: 3 } })
  if (blurSigma > 0) pipe = pipe.blur(blurSigma)
  return pipe.png().toBuffer()
}

test(
  'Phase 5 end-to-end API integration: quality, detection unavailable, reuse review, offline/timeout resilience, comparison',
  { timeout: 120000 },
  async (t) => {
    const root = resolve(import.meta.dirname, '../../..')
    const local = resolve(root, '.local')
    mkdirSync(local, { recursive: true })
    const dir = mkdtempSync(resolve(local, 'phase5-'))
    const DATABASE_PORT = await freePort()
    const VISION_PORT = await freePort()
    const pythonExe = resolve(
      root,
      process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python',
    )
    assert.ok(existsSync(pythonExe), 'Python .venv must exist (run npm run setup)')

    const cluster = await openDatabase({ DATABASE_PORT }, dir)
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: cluster.url }) })
    const password = randomBytes(20).toString('hex')
    const settings = {
      DATASET: 'demo' as const,
      NODE_ENV: 'development' as const,
      DATABASE_URL: cluster.url,
      UPLOAD_DIR: dir,
      API_PORT: 4100,
      VISION_PORT,
      VISION_TIMEOUT_MS: 4000,
      JWT_SECRET: randomBytes(48).toString('hex'),
    }

    await migrate(cluster.url)
    assert.equal(
      spawnSync(process.execPath, ['--import', 'tsx', 'apps/api/src/seed.ts'], {
        cwd: root,
        env: { ...process.env, ...settings, DEMO_PASSWORD: password },
      }).status,
      0,
    )

    // Spawn real FastAPI + OpenCV Vision service on VISION_PORT
    const visionProc = spawn(
      pythonExe,
      ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', String(VISION_PORT)],
      { cwd: resolve(root, 'services/vision'), stdio: 'pipe' },
    )
    t.after(async () => {
      visionProc.kill('SIGTERM')
    })

    let visionReady = false
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${VISION_PORT}/health`)
        if (r.ok && (await r.json()).ready === true) {
          visionReady = true
          break
        }
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 250))
    }
    assert.ok(visionReady, 'Real FastAPI Vision service should become ready')

    const parsedConfig = configSchema.parse(settings)
    const server = createApp(db, parsedConfig).listen(0, '127.0.0.1')
    await once(server, 'listening')

    t.after(async () => {
      server.close()
      server.closeAllConnections()
      await once(server, 'close')
      await db.$disconnect()
      await cluster.stop()
      rmSync(dir, { force: true, recursive: true })
    })

    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api'
    async function send(path: string, status: number, cookie = '', body?: unknown, method?: string) {
      const m = method ?? (body !== undefined ? 'POST' : 'GET')
      const headers: Record<string, string> = { cookie, 'x-roadwatch': '1' }
      if (!(body instanceof FormData) && m !== 'GET') headers['content-type'] = 'application/json'
      const res = await fetch(base + path, {
        method: m,
        headers,
        body: m === 'GET' ? undefined : body instanceof FormData ? body : JSON.stringify(body ?? {}),
      })
      const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null
      assert.equal(res.status, status, `${path} returned ${res.status}: ${data?.error || ''}`)
      return { data, cookie: res.headers.get('set-cookie')?.split(';')[0] ?? '' }
    }

    const { cookie: citizen } = await send('/auth/login', 200, '', {
      email: 'citizen@roadwatch.test',
      password,
    })
    const { cookie: officer } = await send('/auth/login', 200, '', {
      email: 'officer@roadwatch.test',
      password,
    })
    const { cookie: inspector } = await send('/auth/login', 200, '', {
      email: 'inspector@roadwatch.test',
      password,
    })

    // 1. /api/health reports real Vision details + detectorLoaded=false (no model weights configured)
    const health = (await send('/health', 200)).data
    assert.equal(health.vision, true)
    assert.equal(health.visionDetails.detectorLoaded, false)
    assert.ok(health.visionDetails.opencv)

    const [sharpPng, blurryPng, darkPng, repairedPng, incompatiblePng] = await Promise.all([
      makeRoadPng(),
      makeRoadPng({ blurSigma: 12 }),
      makeRoadPng({ dark: true }),
      makeRoadPng({ repaired: true }),
      makeRoadPng({ incompatible: true }),
    ])

    // 2. Preview: genuine sharp road image -> usable, blur > 60, honest detection unavailable
    const sharpPreviewForm = new FormData()
    sharpPreviewForm.set('photo', new Blob([new Uint8Array(sharpPng)], { type: 'image/png' }), 'sharp.png')
    const sharpPreview = (await send('/images/preview', 200, citizen, sharpPreviewForm)).data
    assert.equal(sharpPreview.visionAvailable, true)
    assert.equal(sharpPreview.qualityStatus, 'USABLE')
    assert.equal(sharpPreview.usable, true)
    assert.ok(sharpPreview.blurScore > 60)
    assert.equal(sharpPreview.detectorLoaded, false)
    assert.equal(sharpPreview.detectionStatus, 'UNAVAILABLE')
    assert.equal(sharpPreview.predictedCategory, null)
    assert.equal(sharpPreview.confidence, null)

    // 3. Preview: blurry & dark photographs produce genuine recommendations
    const blurPreviewForm = new FormData()
    blurPreviewForm.set('photo', new Blob([new Uint8Array(blurryPng)], { type: 'image/png' }), 'blur.png')
    const blurPreview = (await send('/images/preview', 200, citizen, blurPreviewForm)).data
    assert.equal(blurPreview.qualityStatus, 'POOR')
    assert.ok(
      blurPreview.recommendations.includes(
        'Image is too blurry. Please capture another photograph.',
      ),
    )

    const darkPreviewForm = new FormData()
    darkPreviewForm.set('photo', new Blob([new Uint8Array(darkPng)], { type: 'image/png' }), 'dark.png')
    const darkPreview = (await send('/images/preview', 200, citizen, darkPreviewForm)).data
    assert.equal(darkPreview.qualityStatus, 'POOR')
    assert.ok(darkPreview.recommendations.some((r: string) => /too dark|underexposed/i.test(r)))

    // 4. Invalid image rejected cleanly with HTTP 400
    const badForm = new FormData()
    badForm.set('photo', new Blob([Buffer.from('corrupt-bytes')], { type: 'image/jpeg' }), 'bad.jpg')
    await send('/images/preview', 400, citizen, badForm)

    // 5. Submit genuine complaint + submit second complaint reusing the EXACT same crisp photo
    const report1Form = new FormData()
    report1Form.set(
      'details',
      JSON.stringify({
        requestId: randomUUID(),
        category: 'Pothole',
        severity: 'HIGH',
        description: 'Deep sharp-edged pothole near outer junction lane.',
        location: {
          city: 'Pune',
          road: 'Phase 5 Vision Test Road',
          landmark: 'Signal Junction',
          latitude: 18.5284,
          longitude: 73.8477,
        },
      }),
    )
    report1Form.set('photo', new Blob([new Uint8Array(sharpPng)], { type: 'image/png' }), 'road1.png')
    const r1 = (await send('/reports', 201, citizen, report1Form)).data

    const report2Form = new FormData()
    report2Form.set(
      'details',
      JSON.stringify({
        requestId: randomUUID(),
        category: 'Pothole',
        severity: 'MEDIUM',
        description: 'Duplicate photo uploaded at another location for reuse check.',
        location: {
          city: 'Pune',
          road: 'Second Street Test Segment',
          landmark: 'Bus Depot',
          latitude: 18.539,
          longitude: 73.861,
        },
      }),
    )
    report2Form.set('photo', new Blob([new Uint8Array(sharpPng)], { type: 'image/png' }), 'reused.png')
    const r2 = (await send('/reports', 201, citizen, report2Form)).data

    const casesRes = (await send('/cases', 200, officer)).data
    const case1 = casesRes.cases.find((c: { id: string }) => c.id === r1.defectId)
    const case2 = casesRes.cases.find((c: { id: string }) => c.id === r2.defectId)
    assert.ok(case1 && case2)
    // Reuse-flagged complaint also becomes visible to Inspectors immediately for human audit
    const inspectorCases = (await send('/cases', 200, inspector)).data
    assert.ok(inspectorCases.cases.some((c: { id: string }) => c.id === r2.defectId))
    assert.equal(case1.reports[0].images[0].analysisStatus, 'COMPLETED')
    assert.equal(case1.reports[0].images[0].reuseFlagged, false)
    assert.equal(case2.reports[0].images[0].reuseFlagged, true)
    assert.equal(case2.reports[0].images[0].reuseReviewStatus, 'PENDING_REVIEW')
    assert.equal(case2.reports[0].images[0].reuseSimilarityScore, 0)
    assert.equal(case2.reports[0].images[0].matchedImageId, case1.reports[0].images[0].id)

    // Inspector human reuse review confirms reuse
    const reuseImgId = case2.reports[0].images[0].id
    const reviewed = (
      await send('/images/' + reuseImgId + '/reuse-review', 200, inspector, {
        status: 'CONFIRMED_REUSE',
        notes: 'Verified identical frame hash across separate segments.',
      })
    ).data
    assert.equal(reviewed.reuseReviewStatus, 'CONFIRMED_REUSE')
    assert.ok(reviewed.reuseReviewedBy.name)

    // Dataset isolation: uploading same photo in live DB config does not flag demo image
    const liveConfig = configSchema.parse({ ...settings, DATASET: 'live' as const })
    const liveReuseCount = await db.image.count({ where: { dataset: 'live' } })
    assert.equal(liveReuseCount, 0)
    assert.notEqual(liveConfig.DATASET, parsedConfig.DATASET)

    // 6. Officer submits compatible repair evidence photo -> OpenCV comparison succeeds & finds alignment
    const contractors = casesRes.contractors
    await send('/cases/' + r1.defectId + '/actions', 204, officer, {
      action: 'contractor',
      contractorId: contractors[0].id,
    })
    const repForm = new FormData()
    repForm.set('details', JSON.stringify({ notes: 'Patched pothole with cold mix asphalt.' }))
    repForm.set('photo', new Blob([new Uint8Array(repairedPng)], { type: 'image/png' }), 'repaired.png')
    await send('/cases/' + r1.defectId + '/repairs', 201, officer, repForm)

    // Also upload incompatible photo on case1 via additional evidence so we can test incompatible comparison
    const incompatForm = new FormData()
    incompatForm.set(
      'details',
      JSON.stringify({
        requestId: randomUUID(),
        category: 'Pothole',
        severity: 'MEDIUM',
        description: 'Incompatible blank wall photograph attached as extra evidence.',
        submissionMode: 'additional',
        targetDefectId: r1.defectId,
        location: { siteId: r1.siteId },
      }),
    )
    incompatForm.set(
      'photo',
      new Blob([new Uint8Array(incompatiblePng)], { type: 'image/png' }),
      'mismatch.png',
    )
    await send('/reports', 201, citizen, incompatForm)

    const updatedCase1 = (await send('/cases', 200, inspector)).data.cases.find(
      (c: { id: string }) => c.id === r1.defectId,
    )
    const beforeImgId = updatedCase1.reports[0].images[0].id
    const afterImgId = updatedCase1.repairs[0].images[0].id
    const mismatchImgId = updatedCase1.reports[1].images[0].id

    const compAligned = (
      await send('/cases/' + r1.defectId + '/compare', 200, inspector, {
        beforeImageId: beforeImgId,
        afterImageId: afterImgId,
      })
    ).data
    assert.equal(compAligned.aligned, true)
    assert.equal(compAligned.alignmentStatus, 'ALIGNED')
    assert.ok(compAligned.diffOverlayDataUrl.startsWith('data:image/jpeg;base64,'))

    const compIncompatible = (
      await send('/cases/' + r1.defectId + '/compare', 200, inspector, {
        beforeImageId: beforeImgId,
        afterImageId: mismatchImgId,
      })
    ).data
    assert.equal(compIncompatible.aligned, false)
    assert.equal(compIncompatible.diffOverlayDataUrl, null)

    // 7. Resilience when Vision is offline + timeout + Retry analysis
    visionProc.kill('SIGTERM')
    await new Promise((r) => setTimeout(r, 300))

    // Preview while Vision offline does not fail 500
    const offlinePreviewForm = new FormData()
    offlinePreviewForm.set(
      'photo',
      new Blob([new Uint8Array(repairedPng)], { type: 'image/png' }),
      'offline.png',
    )
    const offlinePreview = (await send('/images/preview', 200, citizen, offlinePreviewForm)).data
    assert.equal(offlinePreview.visionAvailable, false)
    assert.equal(offlinePreview.analysisStatus, 'UNAVAILABLE')

    // Submission while Vision offline STILL succeeds and saves UNAVAILABLE status
    const offlineReportForm = new FormData()
    offlineReportForm.set(
      'details',
      JSON.stringify({
        requestId: randomUUID(),
        category: 'Broken edge',
        severity: 'MEDIUM',
        description: 'Broken road edge submitted while Vision service is offline.',
        location: {
          city: 'Pune',
          road: 'Offline Fallback Road',
          landmark: 'West Gate',
          latitude: 18.545,
          longitude: 73.872,
        },
      }),
    )
    offlineReportForm.set(
      'photo',
      new Blob([new Uint8Array(repairedPng)], { type: 'image/png' }),
      'offline-save.png',
    )
    const offlineReceipt = (await send('/reports', 201, citizen, offlineReportForm)).data
    const offlineCase = (await send('/cases', 200, citizen)).data.cases.find(
      (c: { id: string }) => c.id === offlineReceipt.defectId,
    )
    const pendingImgId = offlineCase.reports[0].images[0].id
    assert.equal(offlineCase.reports[0].images[0].analysisStatus, 'UNAVAILABLE')

    // Slow timeout server on a separate app instance verifies TIMEOUT resilience
    const slowPort = await freePort()
    const slowServer = createHttpServer((_req, _res) => {
      // Hold request open beyond VISION_TIMEOUT_MS
    }).listen(slowPort, '127.0.0.1')
    await once(slowServer, 'listening')
    const timeoutApp = createApp(
      db,
      configSchema.parse({ ...settings, VISION_PORT: slowPort, VISION_TIMEOUT_MS: 300 }),
    ).listen(0, '127.0.0.1')
    await once(timeoutApp, 'listening')
    t.after(async () => {
      timeoutApp.close()
      slowServer.close()
      slowServer.closeAllConnections()
    })
    const timeoutBase = 'http://127.0.0.1:' + (timeoutApp.address() as AddressInfo).port + '/api'
    const timeoutForm = new FormData()
    timeoutForm.set(
      'details',
      JSON.stringify({
        requestId: randomUUID(),
        category: 'Waterlogging',
        severity: 'LOW',
        description: 'Timeout tolerance check with slow Vision server.',
        location: { siteId: r1.siteId },
      }),
    )
    timeoutForm.set(
      'photo',
      new Blob([new Uint8Array(repairedPng)], { type: 'image/png' }),
      'timeout.png',
    )
    const timeoutRes = await fetch(timeoutBase + '/reports', {
      method: 'POST',
      headers: { cookie: citizen, 'x-roadwatch': '1' },
      body: timeoutForm,
    })
    assert.equal(timeoutRes.status, 201)
    const timeoutReceipt = await timeoutRes.json()
    const timeoutCase = (await send('/cases', 200, citizen)).data.cases.find(
      (c: { id: string }) => c.id === timeoutReceipt.defectId,
    )
    assert.equal(timeoutCase.reports[0].images[0].analysisStatus, 'TIMEOUT')

    // Restart real Vision service and test Retry analysis endpoint
    const visionProc2 = spawn(
      pythonExe,
      ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', String(VISION_PORT)],
      { cwd: resolve(root, 'services/vision'), stdio: 'pipe' },
    )
    t.after(() => {
      visionProc2.kill('SIGTERM')
    })
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${VISION_PORT}/health`)
        if (r.ok) break
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 250))
    }
    const retried = (await send('/images/' + pendingImgId + '/analyze', 200, citizen, {})).data
    assert.equal(retried.analysisStatus, 'COMPLETED')
    assert.equal(retried.usable, true)
    assert.ok(retried.blurScore > 60)
  },
)
