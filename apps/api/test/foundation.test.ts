import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer, type AddressInfo } from 'node:net'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/client.js'
import { createApp } from '../src/app.js'
import { configSchema } from '../src/config.js'
import { openDatabase } from '../../../scripts/database.mjs'
import { migrate } from '../../../scripts/migrate.mjs'

test('configuration rejects invalid or missing values', () => {
  assert.equal(configSchema.safeParse({}).success, false)
  assert.equal(
    configSchema.safeParse({
      DATABASE_URL: 'https://example.org',
      API_PORT: 70000,
      VISION_PORT: 8100,
      UPLOAD_DIR: 'tmp',
    }).success,
    false,
  )
})
test('migrations persist across restarts, separate datasets and return safe API results', async () => {
  const baseDir = resolve(import.meta.dirname, '../../../.local')
  mkdirSync(baseDir, { recursive: true })
  const dir = mkdtempSync(resolve(baseDir, 'test-'))
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const DATABASE_PORT = (socket.address() as AddressInfo).port
  socket.close()
  const env = { DATABASE_PORT }
  let db = await openDatabase(env, dir)
  const connect = () => new PrismaClient({ adapter: new PrismaPg({ connectionString: db.url }) })
  let client = connect()
  try {
    assert.ok((await migrate(db.url)).appliedMigrationNames.length)
    const site = {
      id: randomUUID(),
      dataset: 'demo' as const,
      origin: 'seeded' as const,
      road: '100 Feet Road',
      city: 'Bengaluru',
      latitude: 12.97,
      longitude: 77.64,
    }
    await client.roadSegment.create({ data: site })
    await client.report.create({
      data: {
        siteId: site.id,
        dataset: 'demo',
        origin: 'seeded',
        observedAt: new Date(),
        photoKey: 'private/test.jpg',
        description: 'Test only',
      },
    })
    await assert.rejects(
      client.report.create({
        data: {
          siteId: site.id,
          dataset: 'live',
          origin: 'submitted',
          observedAt: new Date(),
          photoKey: 'bad-link',
          description: 'Must reject',
        },
      }),
    )
    await client.$disconnect()
    await db.stop()
    db = await openDatabase(env, dir)
    assert.deepEqual((await migrate(db.url)).appliedMigrationNames, [])
    client = connect()
    for (const dataset of ['demo', 'live']) {
      const config = configSchema.parse({
        DATASET: dataset,
        JWT_SECRET: randomUUID(),
        DATABASE_URL: db.url,
        API_PORT: 4100,
        VISION_PORT: DATABASE_PORT,
        UPLOAD_DIR: dir,
      })
      const server = createApp(client, config).listen(0, '127.0.0.1')
      await once(server, 'listening')
      const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/'
      try {
        const dashboard = await (await fetch(url + 'dashboard')).json()
        assert.equal(dashboard.dataset, dataset)
        const expected = dataset === 'demo' ? 1 : 0
        assert.equal(dashboard.reports, expected)
        assert.equal(dashboard.pending, expected)
        assert.equal(dashboard.roads, expected)
        assert.equal(dashboard.repairs, 0)
        assert.equal(dashboard.recent.length, expected)
        assert.ok(!JSON.stringify(dashboard).includes('private/test.jpg'))
        const sites = await (await fetch(url + 'sites?dataset=demo')).json()
        assert.equal(sites.sites.length, expected)
        if (expected) assert.equal(sites.sites[0].id, site.id)
        assert.equal((await fetch(url + 'unknown')).status, 404)
      } finally {
        server.close()
      }
    }
  } finally {
    await client.$disconnect()
    await db.stop()
    rmSync(dir, { recursive: true, force: true })
  }
})
