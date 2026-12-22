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

test(
  'dashboard reconciliation, median durability sample size, shared filters and contractor visibility',
  { timeout: 90000 },
  async (t) => {
    const root = resolve(import.meta.dirname, '../../..')
    const local = resolve(root, '.local')
    mkdirSync(local, { recursive: true })
    const dir = mkdtempSync(resolve(local, 'phase4-'))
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

    const citizen = (
      await send('/auth/login', 200, '', { email: 'citizen@roadwatch.test', password })
    ).cookie
    const officer = (
      await send('/auth/login', 200, '', { email: 'officer@roadwatch.test', password })
    ).cookie
    const inspector = (
      await send('/auth/login', 200, '', { email: 'inspector@roadwatch.test', password })
    ).cookie

    // Baseline seeded dataset: 0 confirmed recurrences => median null, sampleSize 0
    const initialDash = (await send('/dashboard', 200)).data
    assert.equal(initialDash.roads, 6)
    assert.equal(initialDash.reports, 6)
    assert.equal(initialDash.totalDefects, 6)
    assert.equal(initialDash.verifiedRepairs, 2)
    assert.equal(initialDash.awaitingVerification, 1)
    assert.equal(initialDash.confirmedRecurrences, 0)
    assert.equal(initialDash.durabilitySampleSize, 0)
    assert.equal(initialDash.medianDurabilityDays, null)
    assert.equal(initialDash.pendingInspections, 1)
    assert.equal(initialDash.contractors, undefined) // public caller must not receive contractor filter list

    // Add a site with no history to verify healthScore is null ("Unavailable")
    const emptySite = await db.roadSegment.create({
      data: {
        id: randomUUID(),
        dataset: 'demo',
        origin: 'submitted',
        city: 'Ghaziabad',
        road: 'Unreported Lane',
        latitude: 28.66,
        longitude: 77.39,
      },
    })
    const sitesPublic = (await send('/sites', 200)).data
    assert.equal(sitesPublic.contractors, undefined)
    const emptyEntry = sitesPublic.sites.find((s: { id: string }) => s.id === emptySite.id)
    assert.equal(emptyEntry.healthScore, null)
    assert.match(emptyEntry.healthLabel, /Unavailable/)

    // Citizen submits a CRITICAL report on a new site, officer updates severity & verifies staff contractor filter
    const created = (
      await send(
        '/reports',
        201,
        citizen,
        makeForm({
          requestId: randomUUID(),
          category: 'Pothole',
          severity: 'CRITICAL',
          description: 'Critical deep cavity outside Sector 15.',
          location: {
            city: 'Noida',
            road: 'Sector 15 Main Road',
            landmark: 'Gate 1',
            latitude: 28.585,
            longitude: 77.311,
          },
        }),
      )
    ).data

    const critFiltered = (await send('/sites?severity=CRITICAL&city=Noida', 200)).data
    assert.equal(critFiltered.sites.length, 1)
    assert.equal(critFiltered.sites[0].id, created.siteId)
    assert.equal(critFiltered.sites[0].severity, 'CRITICAL')

    // Downgrade severity via staff action and verify synchronized update
    await send('/cases/' + created.defectId + '/actions', 204, officer, {
      action: 'severity',
      severity: 'HIGH',
    })
    const afterSeverity = (await send('/sites?severity=HIGH&q=Sector%2015', 200)).data
    assert.equal(afterSeverity.sites.length, 1)
    assert.equal(afterSeverity.sites[0].severity, 'HIGH')

    // Create 2 confirmed recurrence cycles (10 days and 20 days) to reconcile median = 15 days, sampleSize = 2
    const indirapuramId = 'dddee000-0000-4000-a000-000000000303' // seeded Indirapuram Main Road (repaired day 20 ago)
    const repairInd = await db.repair.findFirstOrThrow({
      where: { siteId: indirapuramId, status: 'APPROVED' },
    })
    const defectInd = await db.defect.findFirstOrThrow({ where: { siteId: indirapuramId } })
    const obs10d = new Date(repairInd.completedAt.getTime() + 10 * 86_400_000)
    const rep10d = await db.report.create({
      data: {
        id: randomUUID(),
        dataset: 'demo',
        origin: 'submitted',
        siteId: indirapuramId,
        defectId: defectInd.id,
        observedAt: obs10d,
        description: 'Reopened after 10 days.',
        photoKey: 'synthetic-10d.jpg',
        status: 'PENDING',
        possibleRecurrence: true,
        recurrenceStatus: 'PENDING_REVIEW',
        linkedRepairId: repairInd.id,
      },
    })
    await send('/reports/' + rep10d.id + '/review', 200, inspector, {
      outcome: 'CONFIRM_RECURRENCE',
      notes: 'Confirmed 10-day recurrence.',
    })

    // Second confirmed recurrence of 20 days on Vikas Marg? Let's use Outer Ring Road (i=5, repaired day 27 ago)
    const outerRingId = 'dddee000-0000-4000-a000-000000000305'
    const repairOuter = await db.repair.findFirstOrThrow({
      where: { siteId: outerRingId, status: 'APPROVED' },
    })
    const defectOuter = await db.defect.findFirstOrThrow({ where: { siteId: outerRingId } })
    const obs20d = new Date(repairOuter.completedAt.getTime() + 20 * 86_400_000)
    const rep20d = await db.report.create({
      data: {
        id: randomUUID(),
        dataset: 'demo',
        origin: 'submitted',
        siteId: outerRingId,
        defectId: defectOuter.id,
        observedAt: obs20d,
        description: 'Reopened after 20 days.',
        photoKey: 'synthetic-20d.jpg',
        status: 'PENDING',
        possibleRecurrence: true,
        recurrenceStatus: 'PENDING_REVIEW',
        linkedRepairId: repairOuter.id,
      },
    })
    await send('/reports/' + rep20d.id + '/review', 200, inspector, {
      outcome: 'CONFIRM_RECURRENCE',
      notes: 'Confirmed 20-day recurrence.',
    })

    const dashUpdated = (await send('/dashboard', 200, officer)).data
    assert.equal(dashUpdated.confirmedRecurrences, 2)
    assert.equal(dashUpdated.durabilitySampleSize, 2)
    assert.equal(dashUpdated.medianDurabilityDays, 15)
    assert.ok(Array.isArray(dashUpdated.contractors) && dashUpdated.contractors.length > 0)
    assert.ok(dashUpdated.recurrenceTrends.length >= 1)
    assert.ok(dashUpdated.locationDistribution.length === 3)

    // Staff contractor filter works; citizen/public contractor filter is ignored and empty search returns 0 cleanly
    const targetContractor = dashUpdated.contractors[0]
    const staffContractorSites = (
      await send('/sites?contractorId=' + targetContractor.id, 200, officer)
    ).data
    assert.ok(staffContractorSites.sites.length >= 1)
    assert.ok(
      staffContractorSites.sites.every((s: { contractorIds?: string[] }) =>
        s.contractorIds?.includes(targetContractor.id),
      ),
    )

    const citizenCannotUseContractorFilter = (
      await send('/sites?contractorId=' + targetContractor.id, 200, citizen)
    ).data
    assert.equal(citizenCannotUseContractorFilter.contractors, undefined)
    assert.equal(citizenCannotUseContractorFilter.sites.length, 8) // filter ignored for non-staff

    const emptyDash = (await send('/dashboard?q=NonExistentRoad999', 200)).data
    assert.equal(emptyDash.roads, 0)
    assert.equal(emptyDash.reports, 0)
    assert.equal(emptyDash.durabilitySampleSize, 0)
    assert.equal(emptyDash.medianDurabilityDays, null)
  },
)
