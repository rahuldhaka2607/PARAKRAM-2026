// Local acceptance test. Never read a provider URL or touch a real dataset.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { request } from 'node:http'
import { createServer as httpsServer } from 'node:https'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { randomBytes, randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'
import sharp from 'sharp'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../apps/api/dist/generated/client.js'
import { openDatabase } from './database.mjs'

const host = '127.0.0.1'
async function port() {
  const server = createServer().listen(0, host)
  await once(server, 'listening')
  const value = server.address().port
  await new Promise((done) => server.close(done))
  return value
}

test(
  'hosted production entry point with disposable PostgreSQL and TLS',
  { timeout: 120000 },
  async (t) => {
    mkdirSync('.local', { recursive: true })
    const dir = mkdtempSync(resolve('.local', 'hosted-'))
    const cluster = await openDatabase({ DATABASE_PORT: await port() }, dir)
    const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: cluster.url }) })
    let child, browser, edge
    async function stop() {
      if (child && child.exitCode === null && !child.signalCode) {
        const exited = once(child, 'exit')
        child.kill()
        await exited
      }
    }
    t.after(async () => {
      await browser?.close()
      edge?.closeAllConnections()
      edge?.close()
      await stop()
      await db.$disconnect()
      await cluster.stop()
      rmSync(dir, { recursive: true, force: true })
    })
    const apiPort = await port()
    const key = resolve(dir, 'key.pem')
    const cert = resolve(dir, 'cert.pem')
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=localhost',
        '-keyout',
        key,
        '-out',
        cert,
      ],
      { stdio: 'ignore' },
    )
    edge = httpsServer({ key: readFileSync(key), cert: readFileSync(cert) }, (req, res) => {
      const call = request(
        {
          host,
          port: apiPort,
          path: req.url,
          method: req.method,
          headers: {
            ...req.headers,
            'x-forwarded-for': host,
            'x-forwarded-proto': 'https',
          },
        },
        (reply) => {
          res.writeHead(reply.statusCode, reply.headers)
          reply.pipe(res)
        },
      )
      call.on('error', () => res.writeHead(502).end())
      req.pipe(call)
    }).listen(0, host)
    await once(edge, 'listening')
    const origin = 'https://' + host + ':' + edge.address().port
    const secret = () => randomBytes(32).toString('hex')
    const runtime = new URL(cluster.url)
    runtime.username = 'rw_stage_' + randomBytes(8).toString('hex')
    runtime.password = secret()
    const env = {
      NODE_ENV: 'production',
      DATASET: 'live',
      PORT: apiPort,
      VISION_PORT: await port(),
      RENDER_EXTERNAL_URL: origin,
      TRUST_PROXY_HOPS: 1,
      STAGING_KEY: secret(),
      JWT_SECRET: secret(),
      DATABASE_URL: runtime.href,
      PROVISION_RUNTIME_ROLE: 'yes',
      MIGRATION_DATABASE_URL: cluster.url,
    }
    async function launch(mode) {
      child = spawn(process.execPath, ['scripts/render.mjs'], {
        env: { ...env, RELEASE_MODE: mode },
        stdio: ['ignore', 'pipe', 'inherit'],
      })
      for await (const bytes of child.stdout) {
        if (bytes.toString().includes('RoadWatch ready')) return
      }
      throw Error('Hosted server did not start')
    }
    await launch('staging')
    browser = await chromium.launch({
      executablePath:
        process.env.CHROMIUM_PATH ||
        (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
    })
    const context = () =>
      browser.newContext({
        baseURL: origin,
        ignoreHTTPSErrors: true,
        viewport: { width: 390, height: 844 },
        geolocation: { latitude: 28.6328, longitude: 77.2197 },
        permissions: ['geolocation'],
      })
    const citizen = await context()
    const http = citizen.request
    assert.equal((await http.get('/')).status(), 401)
    assert.equal((await http.get('/api/dashboard')).status(), 401)
    const health = await (await http.get('/api/health')).json()
    assert.deepEqual(
      [health.dataset, health.database, health.storage, health.vision],
      ['live', true, true, false],
    )
    const headers = {
      authorization: 'Basic ' + Buffer.from('review:' + env.STAGING_KEY).toString('base64'),
    }
    assert.equal((await http.get('/dashboard', { headers })).status(), 200)
    await stop()
    delete env.PROVISION_RUNTIME_ROLE
    delete env.MIGRATION_DATABASE_URL
    await launch('public')
    assert.equal((await http.get('/api/demo/story')).status(), 403)
    assert.equal((await http.get('/api/unknown')).status(), 404)
    assert.equal(
      (
        await http.post('/api/auth/register', {
          headers: { origin: 'https://foreign.example' },
          data: {},
        })
      ).status(),
      403,
    )
    async function post(client, path, data, status = 201, multipart = false) {
      const response = await client.post('/api' + path, {
        headers: { origin, 'x-roadwatch': '1' },
        ...(multipart ? { multipart: data } : { data }),
      })
      assert.equal(response.status(), status, path + ' returned ' + response.status())
      return status === 204 ? null : response.json()
    }
    async function account(ctx, name, role) {
      const data = { email: name + '@example.org', password: secret() }
      const { user } = await post(ctx.request, '/auth/register', { ...data, name: 'Test ' + name })
      await post(ctx.request, '/auth/logout', {}, 204)
      if (role) await db.user.update({ where: { id: user.id }, data: { role } })
      await post(ctx.request, '/auth/login', data, 200)
    }
    const officer = await context(),
      inspector = await context()
    await account(citizen, 'resident')
    await account(officer, 'officer', 'MUNICIPAL_OFFICER')
    await account(inspector, 'inspector', 'INSPECTOR')
    const cookie = (await citizen.cookies()).find((c) => c.name === '__Host-roadwatch')
    assert.ok(cookie?.secure && cookie.httpOnly && cookie.sameSite === 'Lax')
    const page = await citizen.newPage()
    await page.route('**/*tile.openstreetmap.org/**', (r) => r.abort())
    await page.goto('/report-damage')
    await page.getByRole('button', { name: 'Use current location' }).click()
    await expect(page.getByLabel('Latitude', { exact: true })).toHaveValue('28.632800')
    const photo = {
      name: 'test.png',
      mimeType: 'image/png',
      buffer: await sharp({
        create: { width: 80, height: 80, channels: 3, background: '#999999' },
      })
        .png()
        .toBuffer(),
    }
    const upload = (client, path, details) =>
      post(client, path, { photo, details: JSON.stringify(details) }, 201, true)
    const submit = (location) =>
      upload(http, '/reports', {
        category: 'Pothole',
        description: 'Synthetic staging road damage',
        location,
        requestId: randomUUID(),
      })
    const firm = await db.contractor.create({
      data: { name: 'Synthetic Roads', city: 'Delhi', dataset: 'live' },
    })
    const report = await submit({
      road: 'Synthetic Road',
      landmark: 'Test crossing',
      city: 'Delhi',
      latitude: 28.6328,
      longitude: 77.2197,
    })
    const action = '/cases/' + report.defectId + '/actions'
    await post(officer.request, action, { action: 'contractor', contractorId: firm.id }, 204)
    const repair = await upload(officer.request, '/cases/' + report.defectId + '/repairs', {
      notes: 'Synthetic repair photo.',
    })
    const document = {
      name: 'test.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n'),
    }
    const doc = await post(
      officer.request,
      '/repairs/' + repair.id + '/documents',
      { docType: 'WARRANTY_DOC', document },
      201,
      true,
    )
    await post(
      inspector.request,
      action,
      {
        action: 'verify',
        repairId: repair.id,
        decision: 'APPROVE',
        notes: 'Synthetic inspection passed.',
      },
      204,
    )
    const second = await submit({ siteId: report.siteId })
    assert.equal(second.possibleRecurrence, true)
    await post(
      inspector.request,
      '/reports/' + second.id + '/review',
      { outcome: 'CONFIRM_RECURRENCE', notes: 'Synthetic recurrence confirmed.' },
      200,
    )
    const img = await db.image.findFirstOrThrow({ where: { reportId: report.id } })
    const photoPath = '/api/images/' + img.id
    const image = await (await http.get(photoPath)).body()
    assert.equal((await sharp(image).metadata()).format, 'jpeg')
    await stop()
    await launch('public')
    assert.ok((await (await http.get(photoPath)).body()).equals(image))
    const docPath = '/api/documents/' + doc.id
    assert.ok((await (await inspector.request.get(docPath)).body()).equals(document.buffer))
    const guest = (await context()).request
    for (const path of [photoPath, docPath]) assert.equal((await guest.get(path)).status(), 401)
    const site = '/api/sites/' + report.siteId
    const history = await (await guest.get(site + '/passport')).json()
    assert.equal(history.summary.confirmedRecurringCount, 1)
    assert.equal(
      (await (await guest.get('/api/analytics/overview')).json()).overview
        .observedRecurrenceRatePct,
      100,
    )
    for (const [client, path] of [
      [guest, site + '/report.pdf'],
      [officer.request, '/api/cases/' + report.defectId + '/report.pdf'],
    ]) {
      const pdf = await client.get(path)
      assert.equal((await pdf.body()).subarray(0, 5).toString(), '%PDF-')
    }
    for (const path of ['/dashboard', '/live-map', '/roads/' + report.siteId]) {
      await page.goto(path)
      await expect(
        page
          .getByText(/Synthetic Road/)
          .filter({ visible: true })
          .first(),
      ).toBeVisible()
      if (path === '/live-map') await expect(page.getByText('Map tiles unavailable')).toBeVisible()
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
  },
)
