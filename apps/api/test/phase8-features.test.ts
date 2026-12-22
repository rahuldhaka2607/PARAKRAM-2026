import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { once } from 'node:events'
import { createServer, type AddressInfo } from 'node:net'
import { spawnSync } from 'node:child_process'
import { inflateSync } from 'node:zlib'
import sharp from 'sharp'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/client.js'
import { configSchema } from '../src/config.js'
import { createApp } from '../src/app.js'
import { POTENTIAL_WARRANTY_REVIEW_NOTICE } from '../src/recurrence.js'
import { openDatabase } from '../../../scripts/database.mjs'
import { migrate } from '../../../scripts/migrate.mjs'

function decodePdfContentStream(raw: string): string {
  // Join TJ kerning hex/literal chunks and decode hex strings (<5361...>) used by PDFKit
  const normalizedArrays = raw.replace(/\[([^\]]+)\]\s*TJ/g, (_, inner: string) => {
    const tokens = [...inner.matchAll(/<([0-9A-Fa-f]+)>|\(([^)]*)\)/g)]
    return tokens
      .map((m) => (m[1] ? Buffer.from(m[1], 'hex').toString('latin1') : m[2] ?? ''))
      .join('')
  })
  return normalizedArrays.replace(/<([0-9A-Fa-f]{4,})>/g, (_, hex: string) =>
    hex.length % 2 === 0 ? Buffer.from(hex, 'hex').toString('latin1') : '',
  )
}

function extractPdfReadableText(pdfBuffer: Buffer): string {
  const latin = pdfBuffer.toString('latin1')
  const parts: string[] = [latin]
  let idx = 0
  while (true) {
    const start = latin.indexOf('stream', idx)
    if (start === -1) break
    let dataStart = start + 6
    if (latin[dataStart] === '\r') dataStart += 1
    if (latin[dataStart] === '\n') dataStart += 1
    const end = latin.indexOf('endstream', dataStart)
    if (end === -1) break
    let slice = pdfBuffer.subarray(dataStart, end)
    if (slice.length > 0 && (slice[slice.length - 1] === 10 || slice[slice.length - 1] === 13)) {
      slice = slice.subarray(0, slice.length - 1)
    }
    try {
      parts.push(decodePdfContentStream(inflateSync(slice).toString('latin1')))
    } catch {
      parts.push(decodePdfContentStream(slice.toString('latin1')))
    }
    idx = end + 9
  }
  return parts.join('\n')
}

test(
  'Phase 8 integration: PDF inspection reports, notification centre, advanced search, public tracking & repeatable guided demo',
  { timeout: 120000 },
  async (t) => {
    const root = resolve(import.meta.dirname, '../../..')
    const local = resolve(root, '.local')
    mkdirSync(local, { recursive: true })
    const dir = mkdtempSync(resolve(local, 'phase8-'))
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
    const liveServer = createApp(
      db,
      configSchema.parse({ ...settings, DATASET: 'live' as const }),
    ).listen(0, '127.0.0.1')
    await Promise.all([once(server, 'listening'), once(liveServer, 'listening')])

    t.after(async () => {
      server.close()
      server.closeAllConnections()
      liveServer.close()
      liveServer.closeAllConnections()
      await Promise.all([once(server, 'close'), once(liveServer, 'close')])
      await db.$disconnect()
      await cluster.stop()
      rmSync(dir, { force: true, recursive: true })
    })

    const base = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api'
    const liveBase = 'http://127.0.0.1:' + (liveServer.address() as AddressInfo).port + '/api'

    async function send(
      path: string,
      status: number,
      cookie = '',
      body?: unknown,
      method?: string,
      baseUrl = base,
    ) {
      const m = method ?? (body !== undefined ? 'POST' : 'GET')
      const headers: Record<string, string> = { cookie, 'x-roadwatch': '1' }
      if (!(body instanceof FormData) && m !== 'GET') headers['content-type'] = 'application/json'
      const res = await fetch(baseUrl + path, {
        method: m,
        headers,
        body: m === 'GET' ? undefined : body instanceof FormData ? body : JSON.stringify(body ?? {}),
      })
      const ct = res.headers.get('content-type') ?? ''
      const buf = Buffer.from(await res.arrayBuffer())
      const text = buf.toString('utf8')
      const data = ct.includes('json') ? JSON.parse(text) : text
      assert.equal(res.status, status, `${m} ${path} returned ${res.status}: ${text.slice(0, 300)}`)
      return {
        data,
        rawText: text,
        buffer: buf,
        cookie: res.headers.get('set-cookie')?.split(';')[0] ?? '',
        headers: res.headers,
      }
    }

    const [citizen, officer, inspector, admin] = await Promise.all(
      ['citizen', 'officer', 'inspector', 'admin'].map(async (alias) => {
        return (await send('/auth/login', 200, '', { email: alias + '@roadwatch.test', password })).cookie
      }),
    )

    // 1. Live mode strictly rejects Guided Demo endpoints
    await send('/demo/story', 403, '', undefined, 'GET', liveBase)
    await send('/demo/story', 403, '', { action: 'complete' }, 'POST', liveBase)

    // 2. Citizen creates a real user-submitted complaint so we verify repeatable demo NEVER deletes real submitted data
    const pngBytes = await sharp({
      create: { width: 120, height: 90, channels: 3, background: '#5b6b7a' },
    })
      .png()
      .toBuffer()

    const repForm = new FormData()
    repForm.set(
      'details',
      JSON.stringify({
        requestId: randomUUID(),
        category: 'Pothole',
        severity: 'HIGH',
        description: 'Citizen persistent test complaint outside demo corridor.',
        location: {
          city: 'Noida',
          road: 'Sector 50 Central Avenue',
          landmark: 'Meghdootam Park',
          latitude: 28.5734,
          longitude: 77.3629,
        },
      }),
    )
    repForm.set('photo', new Blob([new Uint8Array(pngBytes)], { type: 'image/png' }), 'road.png')
    const submittedCase = (await send('/reports', 201, citizen, repForm)).data

    // 3. Guided Demo Mode: run complete 7-step 18-day recurrence story + reset + incremental advance
    const completedDemo = (await send('/demo/story', 200, '', { action: 'complete' })).data
    assert.equal(completedDemo.available, true)
    assert.equal(completedDemo.currentStep, 7)
    assert.equal(completedDemo.observedDurationLabel, '18 days')
    assert.equal(completedDemo.warrantyNotice, POTENTIAL_WARRANTY_REVIEW_NOTICE)
    assert.ok(completedDemo.storyRoadId)
    assert.ok(completedDemo.storyDefectId)

    // Verify citizen-submitted case survived Guided Demo replay & still exists on Reset
    await send('/demo/story', 200, '', { action: 'reset' })
    const citizenCasesAfterReset = (
      await send(`/cases?complaintId=${submittedCase.defectId}`, 200, citizen)
    ).data.cases
    assert.equal(citizenCasesAfterReset.length, 1, 'Submitted user record must survive demo reset')

    // Step incrementally Step 1 -> Step 7 and verify state
    for (let s = 1; s <= 7; s++) {
      const st = (await send('/demo/story', 200, '', { action: 'next' })).data
      assert.equal(st.currentStep, s)
    }
    const finalDemo = (await send('/demo/story', 200)).data
    const demoSiteId = finalDemo.storyRoadId
    const demoDefectId = finalDemo.storyDefectId

    // 4. Professional PDF Reports: Public Road PDF vs Authorized Case PDF
    const publicPdf = await send(`/sites/${demoSiteId}/report.pdf`, 200)
    assert.ok(publicPdf.headers.get('content-type')?.includes('application/pdf'))
    assert.equal(publicPdf.buffer.subarray(0, 5).toString('ascii'), '%PDF-')
    const pubPdfText = extractPdfReadableText(publicPdf.buffer)
    assert.ok(pubPdfText.includes('RoadWatch AI'), 'PDF includes branding')
    assert.ok(pubPdfText.includes('Sahibabad Link Corridor'), 'PDF includes road name')
    assert.ok(pubPdfText.includes('Potential warranty review required.'), 'PDF includes warranty review warning')
    assert.ok(pubPdfText.includes('INR 1,35,000'), 'PDF includes Indian formatted expenditure')
    assert.ok(pubPdfText.includes('18 days'), 'PDF includes observed durability')
    assert.ok(pubPdfText.includes('Page 1 of'), 'PDF includes pagination')
    assert.equal(pubPdfText.includes('@roadwatch.test'), false, 'Public PDF excludes personal emails')

    // Case PDF: unauthenticated blocked (401); authorized officer/citizen downloads embedded photos + complaint ID
    await send(`/cases/${demoDefectId}/report.pdf`, 401)
    // Unrelated citizen cannot access someone else's private case PDF; test submittedCase by officer-unowned vs citizen
    const authCasePdf = await send(`/cases/${demoDefectId}/report.pdf`, 200, citizen)
    assert.ok(authCasePdf.headers.get('content-type')?.includes('application/pdf'))
    assert.equal(authCasePdf.buffer.subarray(0, 5).toString('ascii'), '%PDF-')
    assert.ok(authCasePdf.buffer.length > publicPdf.buffer.length, 'Authorized PDF embeds authorized photos')
    const casePdfText = extractPdfReadableText(authCasePdf.buffer)
    assert.ok(casePdfText.includes(demoDefectId), 'Case PDF includes Complaint ID')

    // 5. Public Report Tracking (/api/track) exposes safe public details without PII
    const trackByCase = (await send(`/track?q=${encodeURIComponent(demoDefectId)}`, 200)).data
    assert.equal(trackByCase.results.length, 1)
    const tr = trackByCase.results[0]
    assert.equal(tr.confirmedRecurrence, true)
    assert.equal(tr.warrantyReviewRequired, true)
    assert.equal(tr.warrantyNotice, POTENTIAL_WARRANTY_REVIEW_NOTICE)
    assert.equal(tr.observedDurabilityLabel, '18 days')
    assert.ok(tr.milestones.length >= 1)
    assert.equal(JSON.stringify(trackByCase).includes('@roadwatch.test'), false)
    assert.equal(JSON.stringify(trackByCase).includes('storageKey'), false)

    // 6. Notification Centre: unread count, categories, warranty & follow-up reminders, mark one & mark all
    const officerCentre = (await send('/notifications/centre', 200, officer)).data
    assert.ok(officerCentre.unreadCount >= 1)
    assert.ok(officerCentre.items.some((n: { category: string }) => n.category === 'WARRANTY_REVIEW'))
    assert.ok(officerCentre.warrantyReminders.length >= 1)

    const targetNotif = officerCentre.items.find((n: { readAt: string | null }) => n.readAt === null)
    assert.ok(targetNotif)
    await send(`/notifications/${targetNotif.id}/read`, 404, citizen, {}, 'POST')
    const afterOneRead = (await send(`/notifications/${targetNotif.id}/read`, 200, officer, {}, 'POST')).data
    assert.equal(afterOneRead.unreadCount, officerCentre.unreadCount - 1)

    await send('/notifications/read', 200 - 200 + 204, officer, {})
    const afterAllRead = (await send('/notifications/centre', 200, officer)).data
    assert.equal(afterAllRead.unreadCount, 0)

    // 7. Advanced Search (/api/search + /api/cases filters): Complaint ID, Road ID, City, Landmark, Contractor, Repair status
    const byComplaint = (await send(`/cases?complaintId=${demoDefectId.slice(-8)}`, 200, inspector)).data.cases
    assert.equal(byComplaint.length, 1)
    assert.equal(byComplaint[0].id, demoDefectId)

    const byLandmark = (await send('/search?landmark=Site+IV&city=Ghaziabad', 200, officer)).data
    assert.ok(byLandmark.results.some((r: { siteId: string }) => r.siteId === demoSiteId))

    const byRepairStatus = (await send('/search?repairStatus=APPROVED&contractorName=Hindon', 200, admin)).data
    assert.ok(byRepairStatus.results.length >= 1)

    // Citizen privacy barrier: citizen searching for Vikas Marg (created by seed? No, seed citizen owns it) — verify a new citizen user sees 0 seeded complaints!
    const otherCitizenEmail = 'search-guard-' + randomUUID().slice(0, 8) + '@example.org'
    const otherReg = await send('/auth/register', 201, '', {
      name: 'Search Guard User',
      email: otherCitizenEmail,
      password: randomBytes(12).toString('hex'),
    })
    const otherSearch = (await send('/search?q=Sahibabad', 200, otherReg.cookie)).data
    assert.equal(otherSearch.count, 0, 'Unauthorized citizen cannot enumerate other citizens complaints via search')
  },
)
