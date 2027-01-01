// A throwaway cluster only. No external database or inherited service credentials.
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import pg from 'pg'
import { chromium, expect } from '@playwright/test'
import { existsSync } from 'node:fs'

async function browserTest(port) {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  })
  try {
    const page = await browser.newPage({ baseURL: 'http://127.0.0.1:' + port })
    await page.route('**/*tile.openstreetmap.org/**', (r) => r.abort())
    const errors = []
    page.on('pageerror', () => errors.push('page error'))
    await page.goto('/')
    await expect(page.getByText('Hackathon Demo Data', { exact: true })).toBeVisible()
    const brief = page.getByRole('region', { name: 'Municipal demo' })
    await brief.locator('summary').click()
    for (const width of [1366, 390, 360]) {
      await page.setViewportSize({ width, height: 800 })
      await brief.locator('select').selectOption('2')
      await expect(brief.locator('img')).toHaveCount(3)
      await expect
        .poll(() =>
          brief.locator('img').evaluateAll((images) => images.every((img) => img.naturalWidth > 0)),
        )
        .toBe(true)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    await brief.getByRole('link', { name: /days to next observation/ }).click()
    await expect(page).toHaveURL(/\/roads\//)
    await page.goto('/login')
    await page.locator('select').selectOption('contractor@roadwatch.test')
    await expect(page.locator('input[type=email]')).toHaveValue('contractor@roadwatch.test')
    assert.deepEqual(errors, [])
    console.log('Desktop and mobile demo checks passed')
  } finally {
    await browser.close()
  }
}
import assert from 'node:assert/strict'
import { openDatabase } from '../database.mjs'
import { accounts, passwordKey } from './seed.mjs'
import { configSchema } from '../../apps/api/dist/config.js'

async function availablePort() {
  const sock = createServer().listen(0, '127.0.0.1')
  await once(sock, 'listening')
  const port = sock.address().port
  await new Promise((done) => sock.close(done))
  return port
}
const secret = () => randomBytes(24).toString('hex')
mkdirSync('.local', { recursive: true })
const dir = mkdtempSync('.local/hackathon-')
const cluster = await openDatabase({ DATABASE_PORT: await availablePort() }, dir)
try {
  const conn = new pg.Client({ connectionString: cluster.url })
  await conn.connect()
  await conn.query('CREATE DATABASE roadwatch_hackathon')
  await conn.end()
  const target = new URL(cluster.url)
  target.pathname = '/roadwatch_hackathon'
  const runtime = new URL(target.href)
  runtime.username = 'rw_demo_' + randomBytes(8).toString('hex')
  runtime.password = randomBytes(32).toString('hex')
  const env = {
    NODE_ENV: 'production',
    DATASET: 'demo',
    HACKATHON: 'isolated',
    CHECK_HACKATHON: 'yes',
    PORT: await availablePort(),
    TRUST_PROXY_HOPS: 1,
    STAGING_KEY: secret(),
    JWT_SECRET: secret(),
    DATABASE_URL: runtime.href,
    MIGRATION_DATABASE_URL: target.href,
    PROVISION_RUNTIME_ROLE: 'yes',
    APP_ORIGIN: 'https://example.org',
    ...Object.fromEntries(accounts.map((k) => [passwordKey(k), secret()])),
  }
  const profile = {
    ...env,
    VISION_PORT: 8100,
    API_PORT: env.PORT,
    MEDIA_STORE: 'postgres',
    UPLOAD_DIR: 'unused',
  }
  assert.ok(configSchema.safeParse(profile).success)
  for (const changes of [
    { HACKATHON: undefined },
    { DATASET: 'live' },
    { DATABASE_URL: runtime.href.replace('roadwatch_hackathon', 'roadwatch_live') },
    { DATABASE_URL: target.href },
  ]) {
    assert.ok(!configSchema.safeParse({ ...profile, ...changes }).success)
  }
  for (const mode of ['staging', 'hackathon']) {
    const child = spawn(process.execPath, ['scripts/render.mjs'], {
      env: { ...env, RELEASE_MODE: mode },
      stdio: ['ignore', 'pipe', 'inherit'],
      timeout: 150000,
    })
    let ok = false
    let browserCheck
    const done = once(child, 'exit')
    child.stdout.on('data', (line) => {
      process.stdout.write(line)
      if (line.toString().includes('RoadWatch ready')) {
        ok = true
        if (mode === 'hackathon')
          browserCheck = browserTest(env.PORT)
            .catch((error) => error)
            .finally(() => child.kill())
        else child.kill()
      }
    })
    await done
    if (await browserCheck) throw await browserCheck
    assert.ok(ok, 'Release verification failed')
    delete env.MIGRATION_DATABASE_URL
    delete env.PROVISION_RUNTIME_ROLE
    delete env.STAGING_KEY
    delete env.CHECK_HACKATHON
  }
} finally {
  await cluster.stop()
  rmSync(dir, { recursive: true, force: true })
}
