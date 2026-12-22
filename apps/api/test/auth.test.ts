import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { once } from 'node:events'
import { createServer, type AddressInfo } from 'node:net'
import { spawnSync } from 'node:child_process'
import sharp from 'sharp'
import bcrypt from 'bcrypt'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/client.js'
import { configSchema } from '../src/config.js'
import { createApp } from '../src/app.js'
import { openDatabase } from '../../../scripts/database.mjs'
import { migrate } from '../../../scripts/migrate.mjs'

test('production needs an HTTPS origin and a signing key, and rejects demo mode', () => {
  const base = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://localhost/roadwatch',
    UPLOAD_DIR: 'images',
    VISION_PORT: 8100,
    API_PORT: 4100,
    JWT_SECRET: randomUUID(),
    APP_ORIGIN: 'https://city.example',
  }
  assert.ok(configSchema.safeParse(base).success)
  for (const change of [
    { DATASET: 'demo' },
    { JWT_SECRET: '' },
    { APP_ORIGIN: '' },
    { APP_ORIGIN: 'http://city.example' },
  ]) {
    assert.ok(!configSchema.safeParse({ ...base, ...change }).success)
  }
})

test(
  'accounts, isolation, uploads, officer assignments, inspection, decisions and logout',
  { timeout: 90000 },
  async (t) => {
    const root = resolve(import.meta.dirname, '../../..')
    const local = resolve(root, '.local')
    mkdirSync(local, { recursive: true })
    const dir = mkdtempSync(resolve(local, 'account-'))
    const socket = createServer().listen(0, '127.0.0.1')
    await once(socket, 'listening')
    const DATABASE_PORT = (socket.address() as AddressInfo).port
    socket.close()
    let cluster = await openDatabase({ DATABASE_PORT }, dir)
    const client = () =>
      new PrismaClient({ adapter: new PrismaPg({ connectionString: cluster.url }) })
    let db = client()
    const secret = randomBytes(48).toString('hex')
    const password = randomBytes(20).toString('hex')
    const settings = {
      DATASET: 'demo',
      NODE_ENV: 'development',
      DATABASE_URL: cluster.url,
      UPLOAD_DIR: dir,
      API_PORT: 4100,
      VISION_PORT: 8100,
      JWT_SECRET: secret,
    }
    function launch(production = false) {
      const config = configSchema.parse(
        production
          ? {
              ...settings,
              DATASET: 'live',
              NODE_ENV: 'production',
              APP_ORIGIN: 'https://roadwatch.example',
            }
          : settings,
      )
      return createApp(db, config).listen(0, '127.0.0.1')
    }
    await migrate(cluster.url)
    let server = launch()
    await once(server, 'listening')
    async function stop() {
      server.close()
      await once(server, 'close')
      await db.$disconnect()
      await cluster.stop()
    }
    t.after(async () => {
      await stop()
      rmSync(dir, { force: true, recursive: true })
    })
    async function send(
      path: string,
      status: number,
      cookie = '',
      body?: unknown,
      method = body ? 'POST' : 'GET',
      origin?: string,
    ) {
      const headers: Record<string, string> = { cookie, 'x-roadwatch': '1' }
      if (origin) headers.origin = origin
      if (!(body instanceof FormData)) headers['content-type'] = 'application/json'
      const response = await fetch(
        'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api' + path,
        { method, headers, body: body instanceof FormData ? body : JSON.stringify(body) },
      )
      const content = response.headers.get('content-type')?.includes('json')
        ? await response.json()
        : null
      assert.equal(
        response.status,
        status,
        path + ' returned ' + response.status + ' ' + (content?.error || ''),
      )
      assert.ok(!JSON.stringify(content).includes('passwordHash'))
      return { data: content, cookie: response.headers.get('set-cookie') || '', response }
    }
    function seed(mode: string) {
      return spawnSync(process.execPath, ['--import', 'tsx', 'apps/api/src/seed.ts'], {
        cwd: root,
        env: { ...process.env, ...settings, NODE_ENV: mode, DEMO_PASSWORD: password },
      }).status
    }
    assert.equal(seed('production'), 1)
    assert.equal(await db.user.count(), 0)
    assert.equal(seed('development'), 0)
    assert.equal(seed('development'), 0)
    assert.equal(await db.user.count(), 4)
    assert.equal(await db.defect.count(), 6)
    assert.deepEqual(
      new Set((await db.roadSegment.findMany()).map((r) => r.city)),
      new Set(['Ghaziabad', 'Noida', 'Delhi']),
    )
    const credentials = { email: 'New.Citizen@example.org', password }
    const registration = { ...credentials, name: 'Asha Singh' }
    await send('/auth/register', 400, '', { ...registration, role: 'ADMINISTRATOR' })
    await send('/auth/register', 400, '', { ...registration, password: 'short' })
    await send('/auth/register', 400, '', { ...registration, email: 'demo@roadwatch.test' })
    await send('/auth/register', 403, '', registration, 'POST', 'https://wrong.example')
    const registered = await send('/auth/register', 201, '', registration)
    assert.equal(registered.data.user.role, 'CITIZEN')
    assert.match(registered.cookie, /HttpOnly/)
    assert.match(registered.cookie, /SameSite=Lax/)
    assert.match(registered.cookie, /Max-Age=604800/)
    assert.equal(registered.data.user.email, credentials.email.toLowerCase())
    const owner = registered.cookie.split(';')[0]
    const userId = registered.data.user.id
    const user = await db.user.findUniqueOrThrow({ where: { id: userId } })
    assert.ok(await bcrypt.compare(password, user.passwordHash))
    await send('/auth/register', 409, '', {
      ...registration,
      email: credentials.email.toLowerCase(),
    })
    await send('/auth/login', 401, '', { ...credentials, password: randomUUID() })
    await send('/auth/me', 401)
    await send('/auth/me', 401, owner + 'invalid')
    await send(
      '/auth/profile',
      400,
      owner,
      { name: 'Ritu', city: 'Delhi', role: 'INSPECTOR' },
      'PATCH',
    )
    await send('/auth/profile', 200, owner, { name: 'Asha Sharma', city: 'Delhi' }, 'PATCH')
    await stop()
    cluster = await openDatabase({ DATABASE_PORT }, dir)
    db = client()
    server = launch()
    await once(server, 'listening')
    assert.equal((await send('/auth/me', 200, owner)).data.user.name, 'Asha Sharma')
    await send('/admin/users', 401)
    await send('/admin/users', 403, owner)
    await send('/admin/analytics', 403, owner)
    await send('/cases', 401)
    const login = async (alias: string) =>
      (
        await send('/auth/login', 200, '', { email: alias + '@roadwatch.test', password })
      ).cookie.split(';')[0]
    const citizen = await login('citizen'),
      admin = await login('admin'),
      officer = await login('officer'),
      inspector = await login('inspector')
    const accounts = (await send('/admin/users', 200, admin)).data
    assert.equal(accounts.length, 5)
    await send('/admin/analytics', 200, admin)
    await send('/admin/users', 403, inspector)
    await send('/reports', 403, officer, {})
    await send('/admin/contractors', 403, officer, {})
    const contractor = (
      await send('/admin/contractors', 201, admin, { name: 'NCR Test Works', city: 'Delhi' })
    ).data
    const bytes = await sharp({
      create: { width: 40, height: 40, channels: 3, background: '#dedede' },
    })
      .png()
      .toBuffer()
    function form(details: object, valid = true) {
      const f = new FormData()
      f.set('details', JSON.stringify(details))
      f.set('photo', new Blob([valid ? bytes : 'not a photo'], { type: 'image/png' }), 'road.png')
      return f
    }
    const payload = {
      requestId: randomUUID(),
      category: 'Pothole',
      description: 'Broken surface near the metro gate.',
      location: {
        road: 'Test Road',
        city: 'Delhi',
        landmark: 'Test Gate',
        latitude: 28.6,
        longitude: 77.2,
      },
    }
    await send('/reports', 400, owner, form(payload, false))
    const receipt = (await send('/reports', 201, owner, form(payload))).data
    const id = receipt.defectId
    assert.equal((await send('/reports', 200, owner, form(payload))).data.id, receipt.id)
    const work = (await send('/cases', 200, owner)).data
    assert.equal(work.cases.length, 1)
    assert.equal((await send('/cases', 200, citizen)).data.cases.length, 6)
    const image = '/images/' + work.cases[0].reports[0].images[0].id
    await send(image, 401)
    await send(image, 404, citizen)
    await send(image, 404, inspector)
    const photo = await send(image, 200, owner)
    assert.equal(photo.response.headers.get('content-type'), 'image/jpeg')
    await photo.response.arrayBuffer()
    const action = '/cases/' + id + '/actions'
    const assign = { action: 'contractor', contractorId: contractor.id }
    await send(action, 403, owner, assign)
    await send(action, 403, inspector, assign)
    const another = await send('/auth/register', 201, '', {
      ...registration,
      email: 'other@example.org',
    })
    const anotherId = another.data.user.id
    await send('/admin/users/' + anotherId, 200, admin, { role: 'MUNICIPAL_OFFICER' }, 'PATCH')
    await send('/auth/me', 401, another.cookie.split(';')[0])
    const otherOfficer = (
      await send('/auth/login', 200, '', { email: 'other@example.org', password })
    ).cookie.split(';')[0]
    await send(action, 403, otherOfficer, assign)
    await send(image, 404, otherOfficer)
    await send(action, 204, admin, { action: 'officer', officerId: anotherId })
    await send(action, 403, officer, assign)
    await send(image, 200, otherOfficer)
    await send(action, 204, admin, {
      action: 'officer',
      officerId: accounts.find((u: { email: string }) => u.email === 'officer@roadwatch.test').id,
    })
    await send(action, 204, officer, assign)
    const inspectorId = accounts.find((u: { role: string }) => u.role === 'INSPECTOR').id
    await send(action, 204, officer, {
      action: 'schedule',
      inspectorId,
      scheduledAt: new Date(Date.now() + 86400000).toISOString(),
    })
    await send(image, 200, inspector)
    const inspection = await db.inspection.findFirstOrThrow({ where: { defectId: id } })
    await send(action, 204, inspector, {
      action: 'inspect',
      inspectionId: inspection.id,
      findings: 'Visited the site and confirmed the pothole.',
    })
    const repairPath = '/cases/' + id + '/repairs'
    const claim = (await send(repairPath, 201, officer, form({ notes: 'Replaced patch' }))).data
    const decision = {
      action: 'verify',
      decision: 'APPROVE',
      repairId: claim.id,
      notes: 'Level finish confirmed',
    }
    await send(action, 403, officer, decision)
    await send(action, 409, owner, decision)
    await send(action, 204, inspector, {
      ...decision,
      decision: 'REJECT',
      notes: 'Repair the remaining edge.',
    })
    decision.repairId = (
      await send(repairPath, 201, officer, form({ notes: 'Edge fixed' }))
    ).data.id
    await send(action, 204, inspector, decision)
    await send(action, 409, inspector, decision)
    await send(action, 403, citizen, decision)
    await send(action, 204, owner, decision)
    assert.equal((await send('/sites/' + receipt.siteId + '/history', 200)).data.events.length, 3)
    assert.ok((await send('/notifications', 200, owner)).data.length)
    await send('/notifications/read', 204, owner, {})
    const logout = await send('/auth/logout', 204, owner, {})
    assert.match(logout.cookie, /Expires=Thu, 01 Jan 1970/)
    await send('/auth/me', 401, owner)
    const again = (await send('/auth/login', 200, '', credentials)).cookie.split(';')[0]
    await send('/admin/users/' + userId, 200, admin, { active: false }, 'PATCH')
    await send('/auth/me', 401, again)
    await send('/auth/login', 401, '', credentials)
    server.close()
    await once(server, 'close')
    server = launch(true)
    await once(server, 'listening')
    await send('/auth/me', 401, citizen)
    assert.equal(
      spawnSync(process.execPath, ['--import', 'tsx', 'apps/api/src/seed.ts', '--create-admin'], {
        cwd: root,
        env: {
          ...process.env,
          ...settings,
          DATASET: 'live',
          ADMIN_EMAIL: 'local-admin@example.org',
          ADMIN_PASSWORD: password,
        },
      }).status,
      0,
    )
    const localAdmin = await send('/auth/login', 200, '', {
      email: 'local-admin@example.org',
      password,
    })
    assert.equal(localAdmin.data.user.role, 'ADMINISTRATOR')
    await send('/auth/login', 401, '', { email: 'admin@roadwatch.test', password })
    const live = await send('/auth/register', 201, '', {
      ...registration,
      email: 'live@example.org',
    })
    assert.match(live.cookie, /__Host-roadwatch=.*Secure/)
    await send(image, 404, live.cookie.split(';')[0])
    assert.equal((await send('/dashboard', 200)).data.reports, 0)
  },
)
