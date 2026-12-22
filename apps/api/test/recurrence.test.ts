import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { once } from 'node:events'
import { createServer, type AddressInfo } from 'node:net'
import { spawnSync } from 'node:child_process'
import sharp from 'sharp'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/client.js'
import { configSchema } from '../src/config.js'
import { createApp } from '../src/app.js'
import { analyzeSiteMemory, classifyPriorityBand, computeInterval } from '../src/recurrence.js'
import { openDatabase } from '../../../scripts/database.mjs'
import { migrate } from '../../../scripts/migrate.mjs'

test('priority bands and same-day vs multi-day intervals match prototype rules', () => {
  const repairAt = new Date('2025-06-04T04:30:00.000Z') // 04 Jun 2025, 10:00 IST
  const sameDay6h = computeInterval(repairAt, new Date('2025-06-04T10:30:00.000Z'))!
  assert.equal(sameDay6h.elapsedDays, 0)
  assert.equal(sameDay6h.elapsedHours, 6)
  assert.equal(sameDay6h.label, '6 hours (same-day)')
  assert.equal(classifyPriorityBand(sameDay6h.elapsedDays).label, 'Very Early Recurrence')

  assert.equal(classifyPriorityBand(0).label, 'Very Early Recurrence')
  assert.equal(classifyPriorityBand(30).label, 'Very Early Recurrence')
  assert.equal(classifyPriorityBand(31).label, 'Early Recurrence')
  assert.equal(classifyPriorityBand(90).label, 'Early Recurrence')
  assert.equal(classifyPriorityBand(91).label, 'Moderate Recurrence')
  assert.equal(classifyPriorityBand(180).label, 'Moderate Recurrence')
  assert.equal(classifyPriorityBand(181).label, 'Long-Term Recurrence')
})

test('documented 18-day Indiranagar worked example, delayed review, multiple cycles and no recurrence', () => {
  const site = {
    id: randomUUID(),
    road: '100 Feet Road',
    city: 'Bengaluru',
    landmark: 'Indiranagar',
    direction: 'Northbound',
    latitude: 12.9716,
    longitude: 77.6412,
    origin: 'seeded' as const,
  }
  const contractor = {
    id: randomUUID(),
    name: 'Indiranagar Infra',
    city: 'Bengaluru',
    active: true,
    origin: 'seeded' as const,
  }

  const d0 = randomUUID()
  const r1 = randomUUID()
  const r2 = randomUUID()
  const repA = randomUUID()
  const repB = randomUUID()
  const repRejected = randomUUID()
  const repUnrelated = randomUUID()

  const repair1At = new Date('2025-06-04T04:30:00.000Z') // 04 Jun 2025, 10:00 IST
  const obsAAt = new Date('2025-06-22T04:30:00.000Z') // 22 Jun 2025, 10:00 IST (18 days later)
  const reviewAAt = new Date('2025-06-26T03:30:00.000Z') // Delayed review after Repair #2!
  const obsBAt = new Date('2025-06-23T05:30:00.000Z') // 23 Jun 2025, 11:00 IST (duplicate)
  const repair2At = new Date('2025-06-25T06:30:00.000Z') // 25 Jun 2025, 12:00 IST

  const result = analyzeSiteMemory({
    site,
    defects: [
      { id: d0, origin: 'seeded', category: 'Pothole', status: 'REPAIRED', createdAt: repair1At, contractor },
    ],
    reports: [
      {
        id: repA,
        origin: 'submitted',
        defectId: d0,
        observedAt: obsAAt,
        createdAt: obsAAt,
        description: 'Damage returned on repaired patch.',
        gpsAccuracy: 10,
        direction: 'Northbound',
        status: 'CONFIRMED',
        possibleRecurrence: true,
        recurrenceStatus: 'CONFIRMED',
        linkedRepairId: r1,
        duplicateOfId: null,
        reviewedAt: reviewAAt,
        reviewNotes: 'Delayed confirmation: clearly same resurfaced section.',
        images: [{ id: randomUUID() }],
        supports: [],
      },
      {
        id: repB,
        origin: 'submitted',
        defectId: d0,
        observedAt: obsBAt,
        createdAt: obsBAt,
        description: 'Duplicate photo of the same pothole.',
        gpsAccuracy: 12,
        direction: 'Northbound',
        status: 'DUPLICATE',
        possibleRecurrence: false,
        recurrenceStatus: 'NONE',
        linkedRepairId: null,
        duplicateOfId: repA,
        reviewedAt: new Date('2025-06-23T06:00:00.000Z'),
        reviewNotes: 'Duplicate of Report A.',
        images: [{ id: randomUUID() }],
        supports: [],
      },
      {
        id: repRejected,
        origin: 'submitted',
        defectId: d0,
        observedAt: new Date('2025-06-26T04:30:00.000Z'),
        createdAt: new Date('2025-06-26T04:30:00.000Z'),
        description: 'False alarm after Repair #2.',
        gpsAccuracy: 15,
        direction: 'Northbound',
        status: 'REJECTED',
        possibleRecurrence: false,
        recurrenceStatus: 'REJECTED',
        linkedRepairId: null,
        duplicateOfId: null,
        reviewedAt: new Date('2025-06-26T05:00:00.000Z'),
        reviewNotes: 'No road damage found.',
        images: [],
        supports: [],
      },
      {
        id: repUnrelated,
        origin: 'submitted',
        defectId: d0,
        observedAt: new Date('2025-06-27T04:30:00.000Z'),
        createdAt: new Date('2025-06-27T04:30:00.000Z'),
        description: 'Separate waterlogging near drain.',
        gpsAccuracy: 10,
        direction: 'Northbound',
        status: 'CONFIRMED',
        possibleRecurrence: false,
        recurrenceStatus: 'UNRELATED',
        linkedRepairId: null,
        duplicateOfId: null,
        reviewedAt: new Date('2025-06-27T05:00:00.000Z'),
        reviewNotes: 'Unrelated drainage issue.',
        images: [],
        supports: [],
      },
    ],
    repairs: [
      {
        id: r1,
        origin: 'seeded',
        startedAt: null,
        completedAt: repair1At,
        createdAt: repair1At,
        notes: 'First repair completed.',
        status: 'APPROVED',
        defectId: d0,
        contractor,
        images: [{ id: randomUUID() }],
        verifications: [],
      },
      {
        id: r2,
        origin: 'submitted',
        startedAt: null,
        completedAt: repair2At,
        createdAt: repair2At,
        notes: 'Second repair completed.',
        status: 'APPROVED',
        defectId: d0,
        contractor,
        images: [{ id: randomUUID() }],
        verifications: [],
      },
    ],
    inspections: [],
    logs: [],
    thresholds: { veryEarlyDays: 30, earlyDays: 90, moderateDays: 180 },
    authorizedDefectIds: new Set([d0]),
  })

  assert.equal(result.summary.confirmedRecurringCount, 1)
  assert.equal(result.cycles.length, 2)
  assert.equal(result.cycles[0].cycleNumber, 1)
  assert.equal(result.cycles[0].recurrenceCount, 1)
  assert.equal(result.cycles[0].elapsedDays, 18)
  assert.equal(result.cycles[0].durationLabel, '18 days')
  assert.equal(result.cycles[0].priorityLabel, 'Very Early Recurrence')
  assert.equal(result.cycles[1].cycleNumber, 2)
  assert.equal(result.cycles[1].recurrenceCount, 0)
  assert.equal(result.cycles[1].status, 'UNDER_OBSERVATION')
})

test(
  'duplicate matching, support, additional evidence, distinct defects, recurrence confirmation and concurrency',
  { timeout: 90000 },
  async (t) => {
    const root = resolve(import.meta.dirname, '../../..')
    const local = resolve(root, '.local')
    mkdirSync(local, { recursive: true })
    const dir = mkdtempSync(resolve(local, 'recurrence-'))
    const socket = createServer().listen(0, '127.0.0.1')
    await once(socket, 'listening')
    const DATABASE_PORT = (socket.address() as AddressInfo).port
    socket.close()

    const cluster = await openDatabase({ DATABASE_PORT }, dir)
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: cluster.url }) })
    const password = randomBytes(20).toString('hex')
    const settings = {
      DATASET: 'demo' as const,
      NODE_ENV: 'development' as const,
      DATABASE_URL: cluster.url,
      UPLOAD_DIR: dir,
      API_PORT: 4100,
      VISION_PORT: 8100,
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

    const server = createApp(db, configSchema.parse(settings)).listen(0, '127.0.0.1')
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
        body:
          m === 'GET'
            ? undefined
            : body instanceof FormData
              ? body
              : JSON.stringify(body ?? {}),
      })
      const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null
      assert.equal(res.status, status, `${path} returned ${res.status}: ${data?.error || ''}`)
      return { data, cookie: res.headers.get('set-cookie')?.split(';')[0] ?? '' }
    }

    const bytes = await sharp({
      create: { width: 40, height: 40, channels: 3, background: '#cccccc' },
    })
      .png()
      .toBuffer()
    const makeForm = (details: object) => {
      const f = new FormData()
      f.set('details', JSON.stringify(details))
      f.set('photo', new Blob([bytes], { type: 'image/png' }), 'damage.png')
      return f
    }

    const citizenA = (
      await send('/auth/register', 201, '', {
        name: 'Riya Kapoor',
        email: 'riya@example.org',
        password,
      })
    ).cookie
    const citizenB = (
      await send('/auth/register', 201, '', {
        name: 'Dev Patel',
        email: 'dev@example.org',
        password,
      })
    ).cookie
    const officer = (
      await send('/auth/login', 200, '', { email: 'officer@roadwatch.test', password })
    ).cookie
    const inspector = (
      await send('/auth/login', 200, '', { email: 'inspector@roadwatch.test', password })
    ).cookie

    // 1. First-time complaint on a new road segment with direction and GPS accuracy
    const receipt1 = (
      await send(
        '/reports',
        201,
        citizenA,
        makeForm({
          requestId: randomUUID(),
          category: 'Pothole',
          description: 'Large pothole near Gate 2 approach.',
          gpsAccuracy: 10,
          location: {
            city: 'Ghaziabad',
            road: 'Vaishali Link Road',
            landmark: 'Metro Gate 2',
            direction: 'Northbound',
            latitude: 28.65,
            longitude: 77.34,
          },
        }),
      )
    ).data
    assert.equal(receipt1.possibleRecurrence, false)

    // 2. Nearby matching detects the unresolved defect; direction conflict flags opposite carriageway
    const matchSame = (
      await send(
        '/sites/nearby?lat=28.65005&lon=77.34005&accuracy=10&category=Pothole&direction=Northbound',
        200,
        citizenB,
      )
    ).data
    assert.equal(matchSame.hasSimilarDamage, true)
    assert.equal(matchSame.candidates[0].directionConflict, false)
    assert.equal(matchSame.candidates[0].unresolvedDefects.length, 1)

    const matchOpposite = (
      await send(
        '/sites/nearby?lat=28.65005&lon=77.34005&category=Pothole&direction=Southbound',
        200,
        citizenB,
      )
    ).data
    assert.equal(matchOpposite.candidates[0].directionConflict, true)
    assert.equal(matchOpposite.hasSimilarDamage, false)

    // 3. Support Existing Report once; prevent repeated support from same account (409)
    await send('/reports/' + receipt1.id + '/support', 201, citizenB, {
      notes: 'Saw the exact pothole this morning.',
    })
    await send('/reports/' + receipt1.id + '/support', 409, citizenB, {})

    // 4. Add Additional Evidence preserves citizen B's report & timestamp without inflating unique defects
    const addEvidence = (
      await send(
        '/reports',
        201,
        citizenB,
        makeForm({
          requestId: randomUUID(),
          category: 'Pothole',
          description: 'Close-up photo showing water inside same pothole.',
          submissionMode: 'additional',
          targetDefectId: receipt1.defectId,
          location: { siteId: receipt1.siteId },
        }),
      )
    ).data
    assert.equal(addEvidence.defectId, receipt1.defectId)

    // 5. Report Different Damage creates a distinct defect (not merged automatically)
    const distinctReport = (
      await send(
        '/reports',
        201,
        citizenB,
        makeForm({
          requestId: randomUUID(),
          category: 'Waterlogging',
          description: 'Separate drainage waterlogging 10m further ahead.',
          submissionMode: 'distinct',
          location: { siteId: receipt1.siteId },
        }),
      )
    ).data
    assert.notEqual(distinctReport.defectId, receipt1.defectId)

    // Complete Cycle #1 repair on Defect 1 (officer review -> contractor -> start_repair -> upload -> inspector approve)
    const contractorId = (await send('/cases', 200, officer)).data.contractors[0].id
    await send('/cases/' + receipt1.defectId + '/actions', 204, officer, {
      action: 'review',
      notes: 'Verified kerb damage for patching.',
    })
    await send('/cases/' + receipt1.defectId + '/actions', 204, officer, {
      action: 'contractor',
      contractorId,
    })
    await send('/cases/' + receipt1.defectId + '/actions', 204, officer, {
      action: 'start_repair',
      notes: 'Bitumen crew mobilized.',
    })
    const repair1 = (
      await send(
        '/cases/' + receipt1.defectId + '/repairs',
        201,
        officer,
        makeForm({ notes: 'Patch excavated and sealed.' }),
      )
    ).data
    await send('/cases/' + receipt1.defectId + '/actions', 204, inspector, {
      action: 'verify',
      repairId: repair1.id,
      decision: 'APPROVE',
      notes: 'Surface flush and compacted.',
    })

    // 6. Same-day recurrence reported after approved repair on Vaishali Link Road
    const recReport = (
      await send(
        '/reports',
        201,
        citizenA,
        makeForm({
          requestId: randomUUID(),
          category: 'Pothole',
          description: 'Asphalt crumbled again on the repaired patch same day.',
          location: { siteId: receipt1.siteId },
        }),
      )
    ).data
    assert.equal(recReport.possibleRecurrence, true)

    // Also submit a duplicate recurrence report to ensure duplicates don't inflate recurrence count
    const dupRecReport = (
      await send(
        '/reports',
        201,
        citizenB,
        makeForm({
          requestId: randomUUID(),
          category: 'Pothole',
          description: 'Another photo of the same reopened patch.',
          location: { siteId: receipt1.siteId },
        }),
      )
    ).data

    // Unrelated nearby defect marked UNRELATED does not count toward recurrence
    await send('/reports/' + distinctReport.id + '/review', 200, inspector, {
      outcome: 'MARK_UNRELATED',
      notes: 'Separate stormwater drain issue, not road resurfacing.',
    })

    // 7. Concurrent review race on recReport: only one succeeds (200), concurrent attempt gets 409
    const reviewResponses = await Promise.all([
      fetch(base + '/reports/' + recReport.id + '/review', {
        method: 'POST',
        headers: { cookie: inspector, 'x-roadwatch': '1', 'content-type': 'application/json' },
        body: JSON.stringify({
          outcome: 'CONFIRM_RECURRENCE',
          notes: 'Confirmed same-day failure on Cycle #1.',
        }),
      }),
      fetch(base + '/reports/' + recReport.id + '/review', {
        method: 'POST',
        headers: { cookie: inspector, 'x-roadwatch': '1', 'content-type': 'application/json' },
        body: JSON.stringify({
          outcome: 'CONFIRM_RECURRENCE',
          notes: 'Concurrent second click should fail.',
        }),
      }),
    ])
    const statuses = reviewResponses.map((r) => r.status).sort()
    assert.deepEqual(statuses, [200, 409])

    // Mark dupRecReport as DUPLICATE of recReport
    await send('/reports/' + dupRecReport.id + '/review', 200, inspector, {
      outcome: 'MARK_DUPLICATE',
      duplicateOfId: recReport.id,
      notes: 'Duplicate observation of reopened patch.',
    })

    // Complete Cycle #2 repair -> Verify Cycle #1 preserves recurrence and Cycle #2 has 0 recurrences
    await send('/cases/' + recReport.defectId + '/actions', 204, officer, {
      action: 'contractor',
      contractorId,
    })
    const repair2 = (
      await send(
        '/cases/' + recReport.defectId + '/repairs',
        201,
        officer,
        makeForm({ notes: 'Full base rebuild completed.' }),
      )
    ).data
    await send('/cases/' + recReport.defectId + '/actions', 204, inspector, {
      action: 'verify',
      repairId: repair2.id,
      decision: 'APPROVE',
      notes: 'Cycle 2 rebuild approved.',
    })

    const history = (await send('/sites/' + receipt1.siteId + '/history', 200)).data
    assert.equal(history.summary.totalComplaints, 5)
    assert.equal(history.summary.uniqueDefectCount, 3) // Defect1, DistinctDefect, RecurrenceDefect (duplicate shell excluded)
    assert.equal(history.summary.confirmedRecurringCount, 1)
    assert.equal(history.summary.approvedRepairCount, 2)
    assert.equal(history.cycles.length, 2)
    assert.equal(history.cycles[0].recurrenceCount, 1)
    assert.equal(history.cycles[0].elapsedDays, 0)
    assert.equal(history.cycles[1].recurrenceCount, 0)
    assert.equal(history.cycles[1].status, 'UNDER_OBSERVATION')
    assert.ok(history.timeline.some((e: { kind: string }) => e.kind === 'INITIAL_COMPLAINT'))
    assert.ok(history.timeline.some((e: { kind: string }) => e.kind === 'LINKED_COMPLAINT'))
    assert.ok(history.timeline.some((e: { kind: string }) => e.kind === 'OFFICER_REVIEW'))
    assert.ok(history.timeline.some((e: { kind: string }) => e.kind === 'CONTRACTOR_ASSIGNMENT'))
    assert.ok(history.timeline.some((e: { kind: string }) => e.kind === 'REPAIR_STARTED'))
    assert.ok(history.timeline.some((e: { kind: string }) => e.kind === 'COMPLETION_EVIDENCE'))
    assert.ok(history.timeline.some((e: { kind: string }) => e.kind === 'INSPECTION_RESULT'))
    assert.ok(history.timeline.some((e: { kind: string }) => e.kind === 'RECURRENCE_OBSERVATION'))
    assert.ok(history.timeline.some((e: { kind: string }) => e.kind === 'RECURRENCE_CONFIRMATION'))
    assert.ok(history.timeline.some((e: { kind: string }) => e.kind === 'SUBSEQUENT_REPAIR'))
    // Public history hides private evidence image IDs from unauthenticated callers
    assert.ok(history.timeline.every((e: { evidenceImageId: string | null }) => e.evidenceImageId === null))
  },
)
