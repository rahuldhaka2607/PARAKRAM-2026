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
import {
  computeInspectionRisk,
  computeRoadHealthBreakdown,
  healthLabelForScore,
} from '../src/health-risk.js'
import { openDatabase } from '../../../scripts/database.mjs'
import { migrate } from '../../../scripts/migrate.mjs'

test('Road Health Score fixture math: weights, bands, missing-data redistribution, duplicates & insufficient coverage', () => {
  const now = new Date('2026-06-30T12:00:00.000Z')
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000)

  // 1. Exact condition labels match 5 bands + Insufficient data
  assert.equal(healthLabelForScore(null), 'Unavailable (Insufficient data)')
  assert.equal(healthLabelForScore(100), 'Good')
  assert.equal(healthLabelForScore(85), 'Good')
  assert.equal(healthLabelForScore(84), 'Satisfactory')
  assert.equal(healthLabelForScore(70), 'Satisfactory')
  assert.equal(healthLabelForScore(69), 'Needs Attention')
  assert.equal(healthLabelForScore(50), 'Needs Attention')
  assert.equal(healthLabelForScore(49), 'Poor')
  assert.equal(healthLabelForScore(30), 'Poor')
  assert.equal(healthLabelForScore(29), 'Critical')
  assert.equal(healthLabelForScore(0), 'Critical')

  // 2. Empty and single unconfirmed pending observation -> Insufficient data
  const empty = computeRoadHealthBreakdown({
    now,
    defects: [],
    reports: [],
    repairs: [],
    inspections: [],
    confirmedRecurrences: 0,
    pendingRecurrences: 0,
  })
  assert.equal(empty.score, null)
  assert.equal(empty.coverageStatus, 'INSUFFICIENT')

  const singleUnconfirmed = computeRoadHealthBreakdown({
    now,
    defects: [{ id: 'd1', severity: 'HIGH', status: 'OPEN', createdAt: daysAgo(2) }],
    reports: [
      { id: 'r1', defectId: 'd1', status: 'PENDING', observedAt: daysAgo(2), recurrenceStatus: 'NONE' },
    ],
    repairs: [],
    inspections: [],
    confirmedRecurrences: 0,
    pendingRecurrences: 0,
  })
  assert.equal(singleUnconfirmed.score, null)
  assert.equal(singleUnconfirmed.coverageStatus, 'INSUFFICIENT')

  // 3. Duplicate reports excluded without double-counting & missing repair/inspection factors redistributed
  const baseInput = {
    now,
    defects: [{ id: 'd1', severity: 'HIGH' as const, status: 'ASSIGNED', createdAt: daysAgo(10) }],
    reports: [
      { id: 'r1', defectId: 'd1', status: 'CONFIRMED', observedAt: daysAgo(10), recurrenceStatus: 'NONE' },
    ],
    repairs: [],
    inspections: [],
    confirmedRecurrences: 0,
    pendingRecurrences: 0,
  }
  const scored = computeRoadHealthBreakdown(baseInput)
  assert.ok(scored.score !== null)
  assert.equal(scored.coverageStatus, 'LIMITED')
  assert.equal(scored.activeWeightTotal, 65) // severity(30) + delay(20) + density(15)
  assert.equal(scored.duplicateReportsExcluded, 0)

  const withDuplicates = computeRoadHealthBreakdown({
    ...baseInput,
    reports: [
      ...baseInput.reports,
      { id: 'dup1', defectId: 'd1', status: 'DUPLICATE', observedAt: daysAgo(9), recurrenceStatus: 'NONE' },
      { id: 'dup2', defectId: 'd1', status: 'DUPLICATE', observedAt: daysAgo(8), recurrenceStatus: 'NONE' },
      { id: 'dup3', defectId: 'd1', status: 'DUPLICATE', observedAt: daysAgo(7), recurrenceStatus: 'NONE' },
    ],
  })
  assert.equal(withDuplicates.score, scored.score)
  assert.equal(withDuplicates.duplicateReportsExcluded, 3)

  // Hand calculation verification on exact factor raw scores:
  // HIGH => 100-72 = 28; 10 days => 100-42 = 58; 1 unique defect => 75
  // Weighted score = (28*30 + 58*20 + 75*15) / 65 = (840 + 1160 + 1125) / 65 = 3125/65 = 48.07 -> 48 (Poor)
  assert.equal(scored.score, 48)
  assert.equal(scored.label, 'Poor')

  // 4. Configurable weights change the result deterministically
  const severityHeavy = computeRoadHealthBreakdown({
    ...baseInput,
    weights: { severity: 60, recurrence: 20, delay: 5, density: 5, inspection: 10 },
  })
  // Weighted = (28*60 + 58*5 + 75*5) / 70 = (1680 + 290 + 375) / 70 = 2345 / 70 = 33.5 -> 34
  assert.equal(severityHeavy.score, 34)
})

test('Inspection Risk fixture math: deterministic 6-factor points sum without ML probabilities', () => {
  const now = new Date('2026-06-30T12:00:00.000Z')
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000)

  const risk = computeInspectionRisk({
    now,
    openDefects: [{ id: 'd1', severity: 'CRITICAL', status: 'OPEN', createdAt: daysAgo(14) }],
    reports: [
      { id: 'r1', defectId: 'd1', status: 'CONFIRMED', observedAt: daysAgo(14), reporterId: 'u1', supportCount: 2 },
    ],
    approvedRepairs: [{ completedAt: daysAgo(32) }],
    overdueInspections: 1,
    confirmedRecurrences: 1,
    pendingRecurrences: 1,
    pendingIntervalDays: 18,
  })
  // CRITICAL(25) + <=30d post-repair(25) + 1 pending recurrence(10) + 1 confirmed(7) + 14d age & 1 overdue(7+3=10) + 2 supports(4) = 81
  assert.equal(risk.score, 81)
  assert.equal(risk.level, 'CRITICAL')
  assert.equal(risk.factors.length, 6)
  assert.match(risk.methodologyNote, /does not use machine learning/i)
})

test(
  'Phase 6 integration: expenditures, contractor ranking guard, excluded under-observation medians, overdue inspections & CSV export',
  { timeout: 120000 },
  async (t) => {
    const root = resolve(import.meta.dirname, '../../..')
    const local = resolve(root, '.local')
    mkdirSync(local, { recursive: true })
    const dir = mkdtempSync(resolve(local, 'phase6-'))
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
        body: m === 'GET' ? undefined : body instanceof FormData ? body : JSON.stringify(body ?? {}),
      })
      const text = await res.text()
      const data = res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text
      assert.equal(res.status, status, `${path} returned ${res.status}: ${text}`)
      return { data, cookie: res.headers.get('set-cookie')?.split(';')[0] ?? '', headers: res.headers }
    }

    const [citizen, officer, inspector, admin] = await Promise.all(
      ['citizen', 'officer', 'inspector', 'admin'].map(async (alias) => {
        return (await send('/auth/login', 200, '', { email: alias + '@roadwatch.test', password })).cookie
      }),
    )

    // 1. Admin analytics endpoint enforces ADMINISTRATOR role
    await send('/admin/analytics', 403, citizen)
    await send('/admin/analytics', 403, officer)
    await send('/analytics/export.csv?scope=contractors', 403)

    // 2. Public analytics overview works cleanly without leaking contractors to unauthenticated users
    const pubOverview = (await send('/analytics/overview', 200)).data
    assert.equal(pubOverview.contractorAnalytics, undefined)
    assert.equal(pubOverview.overview.totalRoads, 6)
    assert.equal(pubOverview.overview.totalRecordedExpenditureInr, 390000) // seeded sums: 85k+145k+62k+98k

    // 3. Create custom road with CSV-formula-like prefix to test CSV escaping, submit repair with expenditure ₹1,20,000
    const pngBytes = await sharp({
      create: { width: 64, height: 64, channels: 3, background: '#606060' },
    })
      .png()
      .toBuffer()

    const repForm = (details: object) => {
      const f = new FormData()
      f.set('details', JSON.stringify(details))
      f.set('photo', new Blob([new Uint8Array(pngBytes)], { type: 'image/png' }), 'road.png')
      return f
    }

    const created = (
      await send(
        '/reports',
        201,
        citizen,
        repForm({
          requestId: randomUUID(),
          category: 'Pothole',
          severity: 'CRITICAL',
          description: 'Formula test road damage near railway bridge.',
          location: {
            city: 'Noida',
            road: '=CMD|calc Railway Crossing Road',
            landmark: 'South Pillar',
            latitude: 28.591,
            longitude: 77.333,
          },
        }),
      )
    ).data

    const adminDataBefore = (await send('/admin/analytics', 200, admin)).data
    const firm0 = adminDataBefore.contractorAnalytics[0]
    await send('/cases/' + created.defectId + '/actions', 204, officer, {
      action: 'contractor',
      contractorId: firm0.id,
    })

    // Add overdue inspection (scheduled 48 hours ago, not yet inspected)
    const overdueTime = new Date(Date.now() - 48 * 3_600_000)
    const inspUser = await db.user.findFirstOrThrow({ where: { email: 'inspector@roadwatch.test' } })
    await db.inspection.create({
      data: {
        dataset: 'demo',
        defectId: created.defectId,
        inspectorId: inspUser.id,
        scheduledAt: overdueTime,
      },
    })

    // Submit repair with expenditure ₹1,20,000 and approve it -> remains under observation!
    const repairRes = (
      await send(
        '/cases/' + created.defectId + '/repairs',
        201,
        officer,
        repForm({ notes: 'Completed resurfacing with bill attached.', expenditureInr: 120000 }),
      )
    ).data
    await send('/cases/' + created.defectId + '/actions', 204, officer, {
      action: 'contractor',
      contractorId: firm0.id,
    }).catch(() => null)
    // Approve repair as inspector (defect is in AWAITING_REVIEW)
    await send('/cases/' + created.defectId + '/actions', 204, inspector, {
      action: 'verify',
      repairId: repairRes.id,
      decision: 'APPROVE',
      notes: 'Resurfaced cleanly and measured.',
    })

    // Create 2 confirmed recurrences on seeded repairs for firm[0] / firm[2] (Indirapuram = 12d, Outer Ring = 24d -> median = 18d)
    const repInd = await db.repair.findFirstOrThrow({
      where: { siteId: 'dddee000-0000-4000-a000-000000000303', status: 'APPROVED' },
    })
    const defInd = await db.defect.findFirstOrThrow({
      where: { siteId: 'dddee000-0000-4000-a000-000000000303' },
    })
    const obs12 = await db.report.create({
      data: {
        id: randomUUID(),
        dataset: 'demo',
        origin: 'submitted',
        siteId: defInd.siteId,
        defectId: defInd.id,
        observedAt: new Date(repInd.completedAt.getTime() + 12 * 86_400_000),
        description: 'Recurrence 12 days after Indirapuram repair.',
        photoKey: 'synth12.jpg',
        status: 'PENDING',
        possibleRecurrence: true,
        recurrenceStatus: 'PENDING_REVIEW',
        linkedRepairId: repInd.id,
      },
    })
    await send('/reports/' + obs12.id + '/review', 200, inspector, {
      outcome: 'CONFIRM_RECURRENCE',
      notes: 'Confirmed 12d failure.',
    })

    const repOuter = await db.repair.findFirstOrThrow({
      where: { siteId: 'dddee000-0000-4000-a000-000000000305', status: 'APPROVED' },
    })
    const defOuter = await db.defect.findFirstOrThrow({
      where: { siteId: 'dddee000-0000-4000-a000-000000000305' },
    })
    const obs24 = await db.report.create({
      data: {
        id: randomUUID(),
        dataset: 'demo',
        origin: 'submitted',
        siteId: defOuter.siteId,
        defectId: defOuter.id,
        observedAt: new Date(repOuter.completedAt.getTime() + 24 * 86_400_000),
        description: 'Recurrence 24 days after Outer Ring repair.',
        photoKey: 'synth24.jpg',
        status: 'PENDING',
        possibleRecurrence: true,
        recurrenceStatus: 'PENDING_REVIEW',
        linkedRepairId: repOuter.id,
      },
    })
    await send('/reports/' + obs24.id + '/review', 200, inspector, {
      outcome: 'CONFIRM_RECURRENCE',
      notes: 'Confirmed 24d failure.',
    })

    // 4. Verify median excludes ongoing under-observation cycle + exact expenditure + contractor sufficiency
    const adminAnalytics = (await send('/admin/analytics', 200, admin)).data
    assert.equal(adminAnalytics.overview.totalRecordedExpenditureInr, 390000 + 120000)
    assert.equal(adminAnalytics.overview.confirmedRecurrences, 2)
    assert.equal(adminAnalytics.overview.durabilitySampleSize, 2)
    assert.equal(adminAnalytics.overview.medianDurabilityDays, 18) // (12 + 24) / 2, excluding under-observation cycles
    assert.ok(adminAnalytics.overview.cyclesUnderObservation >= 1)
    assert.ok(adminAnalytics.overdueInspections.length >= 1)
    assert.equal(adminAnalytics.overdueInspections[0].siteId, created.siteId)
    assert.ok(adminAnalytics.overdueInspections[0].overdueHours >= 47)

    // Verify contractor with < 2 eligible cycles reports sufficientEvidence = false
    const cList = adminAnalytics.contractorAnalytics
    const insufficientContractor = cList.find((c: { eligibleCycles: number }) => c.eligibleCycles < 2)
    assert.ok(insufficientContractor)
    assert.equal(insufficientContractor.sufficientEvidence, false)
    assert.match(insufficientContractor.evidenceNote, /Insufficient evidence/i)

    // Verify road filter (siteId) & CSV export formula neutralization
    const roadFiltered = (await send('/analytics/overview?siteId=' + created.siteId, 200, admin)).data
    assert.equal(roadFiltered.overview.totalRoads, 1)
    assert.equal(roadFiltered.overview.totalRecordedExpenditureInr, 120000)

    const csvRes = await send('/analytics/export.csv?scope=roads&siteId=' + created.siteId, 200, admin)
    assert.match(csvRes.headers.get('content-type') || '', /text\/csv/)
    assert.ok(String(csvRes.data).includes("'=CMD|calc Railway Crossing Road"))

    const contractorCsv = await send('/analytics/export.csv?scope=contractors', 200, admin)
    assert.match(String(contractorCsv.data), /Contractor,City/)
  },
)
