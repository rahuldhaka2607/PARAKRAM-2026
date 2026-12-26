import { inWarrantyWindow, MS_PER_DAY } from '../src/recurrence.js'
import { dateBounds } from '../src/analytics.js'
import { findPotentialReuse } from '../src/vision.js'
import { computeRoadHealthBreakdown } from '../src/health-risk.js'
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
import { openDatabase } from '../../../scripts/database.mjs'
import { migrate } from '../../../scripts/migrate.mjs'

test('Phase 11.2 isolated demonstration and regression checks', { timeout: 90000 }, async (t) => {
  const root = resolve(import.meta.dirname, '../../..')
  const local = resolve(root, '.local')
  mkdirSync(local, { recursive: true })
  const dir = mkdtempSync(resolve(local, 'phase11-probe-'))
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
    const data = res.headers.get('content-type')?.includes('json') ? await res.json() : null
    assert.equal(res.status, status, `${path} returned ${res.status}: ${data?.error || ''}`)
    return { data, cookie: res.headers.get('set-cookie')?.split(';')[0] ?? '' }
  }

  const bytes = await sharp({
    create: { width: 32, height: 32, channels: 3, background: '#999999' },
  })
    .png()
    .toBuffer()
  const makeForm = (details: object) => {
    const f = new FormData()
    f.set('details', JSON.stringify(details))
    f.set('photo', new Blob([bytes], { type: 'image/png' }), 'road.png')
    return f
  }

  const supporter = (
    await send('/auth/login', 200, '', { email: 'citizen@roadwatch.test', password })
  ).cookie
  const officer = (
    await send('/auth/login', 200, '', { email: 'officer@roadwatch.test', password })
  ).cookie
  const inspector = (
    await send('/auth/login', 200, '', { email: 'inspector@roadwatch.test', password })
  ).cookie

  const get = async (path: string, cookie = '') => (await send(path, 200, cookie)).data
  const citizen = (
    await send('/auth/register', 201, '', {
      name: 'Test Resident',
      email: 'resident@example.org',
      password,
    })
  ).cookie
  const contractorId = (await db.contractor.findFirstOrThrow()).id
  const inspectorUser = await db.user.findFirstOrThrow({ where: { role: 'INSPECTOR' } })
  const inspectorId = inspectorUser.id
  const submit = async (location: object) =>
    (
      await send(
        '/reports',
        201,
        citizen,
        makeForm({
          requestId: randomUUID(),
          category: 'Pothole',
          description: 'PrivateMarker original description',
          location,
        }),
      )
    ).data
  const original = await submit({
    city: 'Ghaziabad',
    road: 'Demonstration Road',
    landmark: 'Test crossing',
    latitude: 28.65,
    longitude: 77.34,
  })
  const { siteId } = original
  const passport = () => get('/sites/' + siteId + '/passport')
  const action = '/cases/' + original.defectId + '/actions'
  const nearby = await get('/sites/nearby?lat=28.65005&lon=77.34005')
  assert.equal(nearby.hasSimilarDamage, true)
  assert.doesNotMatch(JSON.stringify(nearby), /PrivateMarker/)
  await send('/reports/' + original.id + '/support', 409, citizen, {})
  const support = (await send('/reports/' + original.id + '/support', 201, supporter, {})).data
  assert.equal(support.defectId, original.defectId)
  await send(action, 204, officer, { action: 'contractor', contractorId })
  const repair = (
    await send(
      '/cases/' + original.defectId + '/repairs',
      201,
      officer,
      makeForm({ notes: 'PrivateMarker repair', warrantyMonths: 1, expenditureInr: 1200 }),
    )
  ).data
  await send(action, 204, inspector, {
    action: 'verify',
    repairId: repair.id,
    decision: 'APPROVE',
    notes: 'PrivateMarker approval',
  })

  // Synthetic dates in a disposable demo database span the January/February boundary.
  const completion = new Date('2026-01-20T06:00:00Z')
  const observation = new Date(+completion + 18 * MS_PER_DAY)
  await db.report.update({
    where: { id: original.id },
    data: { observedAt: new Date(+completion - MS_PER_DAY) },
  })
  await db.repair.update({ where: { id: repair.id }, data: { completedAt: completion } })
  const startsAt = new Date(+observation + MS_PER_DAY)
  await send(
    '/repairs/' + repair.id + '/warranty',
    200,
    officer,
    { warrantyMonths: 1, warrantyStartsAt: startsAt.toISOString() },
    'PATCH',
  )
  const first = await submit({ siteId })
  assert.equal(first.possibleRecurrence, true)
  await db.report.update({ where: { id: first.id }, data: { observedAt: observation } })
  const a = '/cases/' + first.defectId + '/actions'
  await send(a, 204, officer, { action: 'schedule', inspectorId, presetDays: '7' })
  await send(a, 204, officer, { action: 'contractor', contractorId })
  const pending = await passport()
  assert.equal(pending.cycles[0].status, 'PENDING_OBSERVATION')
  assert.equal(pending.summary.pendingRecurrenceCount, 1)
  assert.equal(pending.recurrenceAlerts[0].warrantyReviewRequired, false)
  assert.equal((await get('/sites?siteId=' + siteId)).sites[0].pendingRecurrences, 1)
  await send('/reports/' + first.id + '/review', 200, inspector, {
    outcome: 'CONFIRM_RECURRENCE',
    notes: 'PrivateMarker review',
  })
  const inspection = await db.inspection.findFirstOrThrow({ where: { defectId: first.defectId } })
  await send(a, 204, inspector, {
    action: 'inspect',
    inspectionId: inspection.id,
    findings: 'PrivateMarker findings',
  })
  const confirmed = await passport()
  assert.equal(confirmed.cycles[0].durationLabel, '18 days')
  assert.equal(confirmed.cycles[0].warrantyReviewRequired, false)
  assert.equal(confirmed.summary.confirmedRecurringCount, 1)
  assert.equal(confirmed.summary.pendingRecurrenceCount, 0)
  assert.ok(confirmed.summary.healthBreakdown.score !== null)
  assert.ok(confirmed.summary.inspectionRisk.score > 0)
  assert.equal((await get('/dashboard?siteId=' + siteId)).medianDurabilityDays, 18)
  assert.match(
    JSON.stringify(await get('/sites/' + siteId + '/history', inspector)),
    /PrivateMarker review/,
  )
  for (const path of [
    '/sites/' + siteId + '/passport',
    '/sites/' + siteId + '/history',
    '/dashboard',
    '/sites',
    '/track?q=' + first.defectId,
    '/analytics/overview',
  ]) {
    assert.doesNotMatch(JSON.stringify(await get(path)), /PrivateMarker/)
  }
  await send('/search?q=PrivateMarker', 401)
  const csv = await fetch(base + '/analytics/export.csv')
  assert.equal(csv.status, 200)
  assert.doesNotMatch(await csv.text(), /PrivateMarker/)
  const pdf = Buffer.from(
    await fetch(base + '/sites/' + siteId + '/report.pdf').then((r) => r.arrayBuffer()),
  )
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  const parsed = spawnSync('pdftotext', ['-layout', '-', '-'], { input: pdf })
  if (!parsed.error) {
    assert.equal(parsed.status, 0)
    const pages = parsed.stdout
      .toString()
      .split('\f')
      .filter((p) => p.trim())
    assert.ok(pages.length > 0)
    pages.forEach((page, i) => {
      assert.doesNotMatch(page, /PrivateMarker/)
      assert.ok(page.includes('Page ' + (i + 1) + ' of ' + pages.length))
      assert.ok(page.trim().length > 120)
    })
    assert.match(parsed.stdout.toString(), /18 days/)
  }
  const feb = () => get('/analytics/overview?siteId=' + siteId + '&from=2026-02-01&to=2026-02-28')
  const jan = await get('/analytics/overview?siteId=' + siteId + '&from=2026-01-01&to=2026-01-31')
  assert.equal(jan.overview.observedRecurrenceRatePct, 100)
  const dashboard = await get('/dashboard?siteId=' + siteId + '&from=2026-01-01&to=2026-01-31')
  assert.equal(dashboard.recurrenceTrends.length, 1)
  assert.equal(dashboard.recurrenceTrends[0].confirmedRecurrences, 0)
  assert.equal((await feb()).overview.observedRecurrenceRatePct, null)
  const tracked = (await get('/track?q=' + first.defectId)).results[0]
  assert.equal(tracked.recordedExpenditureInr, 0)
  assert.equal(tracked.latestRepairStatus, null)
  const second = await submit({ siteId })
  await send('/reports/' + second.id + '/review', 200, inspector, {
    outcome: 'MARK_DUPLICATE',
    notes: 'Duplicate test',
    duplicateOfId: first.id,
  })
  const duplicate = '/cases/' + second.defectId
  await send(duplicate + '/actions', 409, officer, { action: 'contractor', contractorId })
  await send(duplicate + '/repairs', 409, officer, makeForm({ notes: 'Duplicate repair test' }))
  assert.equal((await get('/cases?siteId=' + siteId + '&status=ACTIVE', officer)).cases.length, 1)
  assert.equal(await db.report.count({ where: { defectId: second.defectId } }), 1)
  await db.repair.create({
    data: {
      dataset: 'demo',
      siteId,
      origin: 'submitted',
      completedAt: new Date(+observation + MS_PER_DAY),
      notes: 'Next repair',
      status: 'APPROVED',
      contractorId,
      defectId: first.defectId,
      officerId: (await db.user.findFirstOrThrow({ where: { role: 'MUNICIPAL_OFFICER' } })).id,
    },
  })
  const february = await feb()
  assert.equal(february.overview.eligibleCycles, 1)
  assert.equal(february.overview.observedRecurrenceRatePct, 0)
  assert.equal(february.monthlyTrends[0].confirmedRecurrences, 1)
  await send(action, 204, officer, { action: 'schedule', inspectorId, presetDays: '7' })
  assert.equal((await get('/sites?inspection=PENDING&siteId=' + siteId)).sites.length, 1)
  await db.inspection.create({
    data: {
      dataset: 'demo',
      defectId: first.defectId,
      inspectorId,
      scheduledAt: new Date(Date.now() - 3600000),
    },
  })
  assert.doesNotMatch(
    JSON.stringify(await get('/analytics/overview')),
    new RegExp(inspectorUser.name),
  )
  const target = await db.user.findFirstOrThrow({ where: { email: 'resident@example.org' } })
  const centre = await get('/notifications/centre', citizen)
  assert.ok(centre.items.every((n) => !['/accountability', '/inspections'].includes(n.actionUrl)))
  await db.notification.createMany({
    data: Array.from({ length: 51 }, () => ({
      dataset: 'demo',
      userId: target.id,
      message: 'Synthetic update',
    })),
  })
  const page1 = await get('/notifications/centre?filter=UNREAD', citizen)
  const page2 = await get('/notifications/centre?filter=UNREAD&page=2', citizen)
  assert.equal(page1.hasMore, true)
  assert.equal(new Set([...page1.items, ...page2.items].map((n) => n.id)).size, page1.unreadCount)
  await db.defect.createMany({
    data: Array.from({ length: 81 }, () => ({
      dataset: 'demo',
      origin: 'submitted',
      siteId,
      category: 'Pothole',
    })),
  })
  for (const id of [first.defectId, first.id, tracked.trackingCode]) {
    assert.equal((await get('/track?q=' + id)).results[0].complaintId, first.defectId)
  }
  const img = await db.image.findFirstOrThrow({ where: { reportId: first.id } })
  await db.image.createMany({
    data: Array.from({ length: 401 }, () => ({
      dataset: 'demo',
      uploaderId: target.id,
      reportId: first.id,
      storageKey: randomUUID(),
      mimeType: 'image/jpeg',
      byteSize: 10,
      originalSha256: randomBytes(32).toString('hex'),
    })),
  })
  assert.ok(
    (
      await findPotentialReuse(db, 'demo', {
        originalSha256: img.originalSha256,
        sha256: img.sha256,
        dhash: null,
      })
    ).matchedImageId,
  )
  const story = (await send('/demo/story', 200, '', { action: 'complete' })).data
  const times = story.steps.map((s) => s.timestamp)
  assert.deepEqual(times, [...times].sort())
  assert.equal(story.observedDurationLabel, '18 days')
})

test('Warranty boundaries, reversed IST ranges and unavailable health factors', () => {
  const now = new Date()
  const term = {
    completedAt: new Date(+now - 10),
    warrantyStartsAt: now,
    warrantyExpiresAt: new Date(+now + 1),
  }
  assert.deepEqual(
    [-1, 0, 1, 2].map((offset) => inWarrantyWindow(term, new Date(+now + offset))),
    [false, true, true, false],
  )
  assert.deepEqual(
    dateBounds({ from: '2026-12-02', to: '2026-12-01' }),
    dateBounds({ from: '2026-12-01', to: '2026-12-02' }),
  )
  const result = computeRoadHealthBreakdown({
    now,
    weights: { severity: 0, delay: 0, density: 0, recurrence: 0, inspection: 100 },
    defects: [{ id: 'a', severity: 'LOW', status: 'ASSIGNED', createdAt: now }],
    reports: [
      { id: 'r', defectId: 'a', status: 'CONFIRMED', observedAt: now, recurrenceStatus: 'NONE' },
    ],
    repairs: [],
    inspections: [],
    confirmedRecurrences: 0,
    pendingRecurrences: 0,
  })
  assert.equal(result.score, null)
  assert.equal(result.coverageStatus, 'INSUFFICIENT')
})
