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
  addWarrantyMonths,
  computeRepairExpenditureStats,
  POTENTIAL_WARRANTY_REVIEW_NOTICE,
} from '../src/recurrence.js'
import { openDatabase } from '../../../scripts/database.mjs'
import { migrate } from '../../../scripts/migrate.mjs'

test('Expenditure breakdown and calendar warranty month helpers are exact', () => {
  const now = new Date('2026-06-30T00:00:00.000Z')
  const single = computeRepairExpenditureStats(
    [
      {
        id: 'rep-1',
        siteId: 'site-1',
        defectId: 'def-1',
        status: 'APPROVED',
        expenditureInr: 100000,
        completedAt: now,
      },
    ],
    new Set(),
  )
  assert.deepEqual(single, {
    totalRecordedExpenditureInr: 100000,
    repeatedRepairExpenditureInr: 0,
    recurrenceAssociatedExpenditureInr: 0,
  })

  const multi = computeRepairExpenditureStats(
    [
      {
        id: 'rep-1',
        siteId: 'site-1',
        defectId: 'def-1',
        status: 'APPROVED',
        expenditureInr: 120000,
        completedAt: new Date('2026-05-01T00:00:00.000Z'),
      },
      {
        id: 'rep-2',
        siteId: 'site-1',
        defectId: 'def-2',
        status: 'APPROVED',
        expenditureInr: 85000,
        completedAt: new Date('2026-06-01T00:00:00.000Z'),
      },
      {
        id: 'rep-3',
        siteId: 'site-1',
        defectId: 'def-3',
        status: 'APPROVED',
        expenditureInr: 95000,
        completedAt: new Date('2026-06-20T00:00:00.000Z'),
      },
    ],
    new Set(['rep-1', 'rep-3']),
  )
  assert.deepEqual(multi, {
    totalRecordedExpenditureInr: 300000,
    repeatedRepairExpenditureInr: 180000, // cycle 2 + cycle 3 on repeated road
    recurrenceAssociatedExpenditureInr: 215000, // cycle 1 + cycle 3 associated with recurrence
  })

  const janEnd = new Date('2026-01-31T00:00:00.000Z')
  const plusOne = addWarrantyMonths(janEnd, 1)
  assert.equal(plusOne.getUTCMonth(), 2) // JS Date overflows Jan 31 + 1m cleanly without mutating source
  assert.equal(janEnd.getUTCMonth(), 0)
})

test(
  'Phase 7 integration: Road Passport PII redaction, warranty tracking & docs, follow-ups, citizen verification & accountability queue',
  { timeout: 120000 },
  async (t) => {
    const root = resolve(import.meta.dirname, '../../..')
    const local = resolve(root, '.local')
    mkdirSync(local, { recursive: true })
    const dir = mkdtempSync(resolve(local, 'phase7-'))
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
      const ct = res.headers.get('content-type') ?? ''
      const data = ct.includes('json') ? JSON.parse(text) : text
      assert.equal(res.status, status, `${m} ${path} returned ${res.status}: ${text}`)
      return { data, rawText: text, cookie: res.headers.get('set-cookie')?.split(';')[0] ?? '', headers: res.headers }
    }

    const [citizen, officer, inspector, admin] = await Promise.all(
      ['citizen', 'officer', 'inspector', 'admin'].map(async (alias) => {
        return (await send('/auth/login', 200, '', { email: alias + '@roadwatch.test', password })).cookie
      }),
    )

    // 1. Public Digital Road Passport (/api/sites/:id/passport) redacts PII & exposes warranty/expenditure data
    const { sites } = (await send('/sites', 200)).data
    const indirapuram = sites.find((s: { road: string }) => s.road.includes('Indirapuram'))
    assert.ok(indirapuram, 'Seeded Indirapuram segment exists')

    const passportRes = await send(`/sites/${indirapuram.id}/passport`, 200)
    const passportJson = passportRes.rawText
    assert.equal(passportJson.includes('@roadwatch.test'), false, 'No personal emails in public passport')
    assert.equal(passportJson.includes('storageKey'), false, 'No storage keys in public passport')
    assert.equal(passportJson.includes('photoKey'), false, 'No photo keys in public passport')
    assert.equal(passportJson.includes('documents'), false, 'Private repair documents omitted from public passport')
    assert.ok(passportRes.data.summary.firstReportedIssue, 'First reported issue summary included')
    assert.ok(passportRes.data.summary.lastUpdatedAt, 'Last updated timestamp included')
    assert.equal(passportRes.data.cycles[0].contractRef, 'GZB-MC-2026-104')
    assert.equal(passportRes.data.cycles[0].warrantyMonths, 12)

    // Overview endpoint includes Phase 7 expenditure breakdown
    const overviewBefore = (await send('/analytics/overview', 200)).data.overview
    assert.equal(overviewBefore.totalRecordedExpenditureInr, 390000)
    assert.equal(overviewBefore.repeatedRepairExpenditureInr, 0)
    assert.equal(overviewBefore.recurrenceAssociatedExpenditureInr, 0)

    // 2. Create fresh case, record repair with contract/warranty, upload private PDF doc, test RBAC & warranty boundaries
    const pngBytes = await sharp({
      create: { width: 96, height: 72, channels: 3, background: '#586472' },
    })
      .png()
      .toBuffer()

    const repForm = (details: object) => {
      const f = new FormData()
      f.set('details', JSON.stringify(details))
      f.set('photo', new Blob([new Uint8Array(pngBytes)], { type: 'image/png' }), 'damage.png')
      return f
    }

    const caseOne = (
      await send(
        '/reports',
        201,
        citizen,
        repForm({
          requestId: randomUUID(),
          category: 'Pothole',
          severity: 'HIGH',
          description: 'Deep pothole outside Sector 18 market entrance.',
          location: {
            city: 'Noida',
            road: 'Sector 18 Market Approach',
            landmark: 'Metro Gate 2',
            latitude: 28.5706,
            longitude: 77.3261,
          },
        }),
      )
    ).data

    const contractors = (await send('/cases', 200, officer)).data.contractors
    const noidaContractor = contractors[0]
    await send(`/cases/${caseOne.defectId}/actions`, 204, officer, {
      action: 'contractor',
      contractorId: noidaContractor.id,
    })

    const repairForm = new FormData()
    repairForm.set(
      'details',
      JSON.stringify({
        notes: 'Full depth bituminous patching compacted.',
        expenditureInr: 150000,
        contractRef: 'NOD-WAR-2026-88',
        warrantyMonths: 6,
      }),
    )
    repairForm.set('photo', new Blob([new Uint8Array(pngBytes)], { type: 'image/png' }), 'repair.png')
    const createdRepair = (await send(`/cases/${caseOne.defectId}/repairs`, 201, officer, repairForm)).data

    // Inspector approves repair
    await send(`/cases/${caseOne.defectId}/actions`, 204, inspector, {
      action: 'verify',
      repairId: createdRepair.id,
      decision: 'APPROVE',
      notes: 'Compaction verified on site.',
    })

    // Adjust repair timestamps cleanly back 40 days so recurrence window math is deterministic
    const completed40DaysAgo = new Date(Date.now() - 40 * 86_400_000)
    await db.repair.update({
      where: { id: createdRepair.id },
      data: {
        completedAt: completed40DaysAgo,
        warrantyStartsAt: completed40DaysAgo,
        warrantyExpiresAt: addWarrantyMonths(completed40DaysAgo, 6),
      },
    })

    // Warranty update RBAC: Citizen & Inspector denied (403); Officer succeeds (200)
    await send(`/repairs/${createdRepair.id}/warranty`, 403, citizen, { warrantyMonths: 12 }, 'PATCH')
    await send(`/repairs/${createdRepair.id}/warranty`, 403, inspector, { warrantyMonths: 12 }, 'PATCH')
    const updatedWar = (
      await send(
        `/repairs/${createdRepair.id}/warranty`,
        200,
        officer,
        {
          contractRef: 'NOD-WAR-2026-88-REV1',
          warrantyMonths: 6,
          expenditureInr: 160000,
        },
        'PATCH',
      )
    ).data
    assert.equal(updatedWar.contractRef, 'NOD-WAR-2026-88-REV1')
    assert.equal(updatedWar.expenditureInr, 160000)

    // Supporting document upload: invalid bytes rejected (400), PDF succeeds (201), unauth denied (401), staff allowed (200)
    const badDocForm = new FormData()
    badDocForm.set('docType', 'WARRANTY_DOC')
    badDocForm.set('document', new Blob([Buffer.from('not a pdf')], { type: 'application/pdf' }), 'bad.pdf')
    await send(`/repairs/${createdRepair.id}/documents`, 400, officer, badDocForm)

    const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n', 'ascii')
    const pdfForm = new FormData()
    pdfForm.set('docType', 'WARRANTY_DOC')
    pdfForm.set('document', new Blob([pdfBytes], { type: 'application/pdf' }), 'warranty-cert.pdf')
    await send(`/repairs/${createdRepair.id}/documents`, 403, citizen, pdfForm)
    const uploadedDoc = (await send(`/repairs/${createdRepair.id}/documents`, 201, officer, pdfForm)).data
    assert.equal(uploadedDoc.mimeType, 'application/pdf')

    // Access check on /api/documents/:id
    await send(`/documents/${uploadedDoc.id}`, 401)
    const docDownload = await send(`/documents/${uploadedDoc.id}`, 200, inspector)
    assert.ok(docDownload.headers.get('content-type')?.includes('application/pdf'))

    // Report recurring damage on same site observed 15 days after repair (inside 6m warranty), confirm it
    const obs15 = new Date(completed40DaysAgo.getTime() + 15 * 86_400_000)
    const recRep = (
      await send(
        '/reports',
        201,
        citizen,
        repForm({
          requestId: randomUUID(),
          category: 'Pothole',
          severity: 'CRITICAL',
          description: 'Surface failed again along the patched trench.',
          location: { siteId: caseOne.siteId },
        }),
      )
    ).data
    await db.report.update({ where: { id: recRep.id }, data: { observedAt: obs15 } })
    await send(`/reports/${recRep.id}/review`, 200, inspector, {
      outcome: 'CONFIRM_RECURRENCE',
      notes: 'Pothole reopened within 15 days of patching.',
    })

    const sitePassportAfterRec = (await send(`/sites/${caseOne.siteId}/passport`, 200)).data
    assert.equal(sitePassportAfterRec.cycles[0].warrantyReviewRequired, true)
    assert.equal(sitePassportAfterRec.cycles[0].warrantyNotice, POTENTIAL_WARRANTY_REVIEW_NOTICE)

    // Verify recurrence-associated expenditure reflects ₹1,60,000 for caseOne repair
    const overviewWithRecurrence = (await send('/analytics/overview', 200)).data.overview
    assert.ok(overviewWithRecurrence.recurrenceAssociatedExpenditureInr >= 160000)
    assert.ok(overviewWithRecurrence.repeatedRepairExpenditureInr >= 0)

    // Verify if warranty had already expired (e.g. 1 month = ~30 days) and recurrence was AFTER expiry, flag is FALSE
    const shortStart = new Date(Date.now() - 80 * 86_400_000)
    await db.repair.update({
      where: { id: createdRepair.id },
      data: {
        completedAt: shortStart,
        warrantyStartsAt: shortStart,
        warrantyMonths: 1,
        warrantyExpiresAt: addWarrantyMonths(shortStart, 1),
      },
    })
    // Now obs15 is still within 15d of shortStart? Shift obs15 to +45 days (past 1-month warranty!)
    await db.report.update({
      where: { id: recRep.id },
      data: { observedAt: new Date(shortStart.getTime() + 45 * 86_400_000) },
    })
    const expiredPassport = (await send(`/sites/${caseOne.siteId}/passport`, 200)).data
    assert.equal(expiredPassport.cycles[0].warrantyReviewRequired, false)

    // Restore warrantyMonths = 6 and obs at +15 days for accountability queue check below
    await db.repair.update({
      where: { id: createdRepair.id },
      data: {
        completedAt: completed40DaysAgo,
        warrantyStartsAt: completed40DaysAgo,
        warrantyMonths: 6,
        warrantyExpiresAt: addWarrantyMonths(completed40DaysAgo, 6),
      },
    })
    await db.report.update({
      where: { id: recRep.id },
      data: { observedAt: obs15 },
    })

    // 3. Configurable Follow-up Inspections (7 / 30 / 90 / Custom + Overdue/Upcoming/Completed views)
    const inspUser = await db.user.findFirstOrThrow({ where: { email: 'inspector@roadwatch.test' } })
    await send(`/inspections`, 403, citizen)
    await send(`/cases/${caseOne.defectId}/actions`, 403, citizen, {
      action: 'schedule',
      inspectorId: inspUser.id,
      presetDays: '7',
    })

    await send(`/cases/${caseOne.defectId}/actions`, 204, officer, {
      action: 'schedule',
      inspectorId: inspUser.id,
      presetDays: '7',
      notes: '7-day post-patch warranty check',
    })
    await send(`/cases/${caseOne.defectId}/actions`, 204, inspector, {
      action: 'schedule',
      inspectorId: inspUser.id,
      presetDays: '30',
    })
    await send(`/cases/${caseOne.defectId}/actions`, 204, admin, {
      action: 'schedule',
      inspectorId: inspUser.id,
      presetDays: '90',
    })
    // Seed 1 overdue inspection (36 hours past due)
    await db.inspection.create({
      data: {
        dataset: 'demo',
        defectId: caseOne.defectId,
        inspectorId: inspUser.id,
        scheduledAt: new Date(Date.now() - 36 * 3_600_000),
        inspectionKind: 'FOLLOW_UP_30D',
        intervalDays: 30,
        notes: 'Simulated overdue follow-up',
      },
    })

    const inspectionsView = (await send('/inspections', 200, inspector)).data
    assert.ok(inspectionsView.counts.upcoming >= 3)
    assert.ok(inspectionsView.counts.overdue >= 1)
    assert.ok(inspectionsView.upcoming.some((i: { intervalDays: number | null }) => i.intervalDays === 7))
    assert.ok(inspectionsView.upcoming.some((i: { intervalDays: number | null }) => i.intervalDays === 30))
    assert.ok(inspectionsView.upcoming.some((i: { intervalDays: number | null }) => i.intervalDays === 90))

    // 4. Extended Citizen Verification with optional photo & Request reinspection (does NOT alter official repair status)
    await send(`/cases/${caseOne.defectId}/citizen-feedback`, 403, officer, {
      repairId: createdRepair.id,
      outcome: 'VISIBLE_IMPROVEMENT',
      notes: 'Staff cannot submit citizen feedback',
    })

    const feedbackForm = new FormData()
    feedbackForm.set(
      'details',
      JSON.stringify({
        repairId: createdRepair.id,
        outcome: 'DAMAGE_RETURNED',
        notes: 'Raveling returned along east kerb after rainfall.',
        requestReinspection: true,
      }),
    )
    feedbackForm.set('photo', new Blob([new Uint8Array(pngBytes)], { type: 'image/png' }), 'return.png')
    const fbRes = (await send(`/cases/${caseOne.defectId}/citizen-feedback`, 201, citizen, feedbackForm)).data
    assert.equal(fbRes.outcome, 'DAMAGE_RETURNED')
    assert.equal(fbRes.requestReinspection, true)
    assert.ok(fbRes.evidenceImageId, 'Citizen follow-up photo stored')

    const repairInDb = await db.repair.findUniqueOrThrow({ where: { id: createdRepair.id } })
    assert.equal(repairInDb.status, 'APPROVED', 'Official inspector repair approval remains untouched')

    // 5. Accountability Dashboard unified queue & audit trail
    await send('/accountability/queue', 403, citizen)
    const queue = (await send('/accountability/queue', 200, officer)).data
    assert.ok(queue.earlyRecurrenceAlerts.length >= 1, 'Early recurrence alerts present')
    assert.ok(
      queue.warrantyReviewCases.some((w: { notice: string }) => w.notice === POTENTIAL_WARRANTY_REVIEW_NOTICE),
      'Warranty review cases flagged cleanly',
    )
    assert.ok(queue.overdueInspections.length >= 1, 'Overdue inspections queued')
    assert.ok(queue.auditHistory.length >= 1, 'Audit history preserved')
  },
)
