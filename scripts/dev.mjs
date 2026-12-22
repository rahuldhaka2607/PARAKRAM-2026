import { config } from 'dotenv'
import { existsSync, mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { spawn, execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { openDatabase } from './database.mjs'
import { migrate } from './migrate.mjs'
import { python } from './venv.mjs'

const browserTest = process.argv.includes('--e2e')
if (!browserTest) config({ quiet: true })
process.umask(0o077)
const env = process.env
if (env.NODE_ENV === 'production')
  throw new Error(
    'This is a development command. Demo and development credentials are disabled in production.',
  )
env.NODE_ENV = 'development'
const demo = process.argv.includes('--demo')
const seedOnly = process.argv.includes('--seed')
const createAdmin = process.argv.includes('--create-admin')
if (demo) env.DATASET = 'demo'
env.DATASET ||= 'live'
if (seedOnly && env.DATASET !== 'demo')
  throw new Error('Set DATASET=demo to seed the demonstration dataset.')
if ((seedOnly || demo) && createAdmin) throw new Error('Admin bootstrap requires the live dataset.')
mkdirSync('.local', { recursive: true, mode: 0o700 })
// Browser tests must never touch an existing database, local key or upload.
const stateDir = browserTest ? mkdtempSync(resolve('.local', 'e2e-')) : resolve('.local')
if (browserTest) {
  delete env.DATABASE_URL
  delete env.APP_ORIGIN
  delete env.JWT_SECRET
  env.UPLOAD_DIR = resolve(stateDir, 'uploads')
}
delete env.POSTGRES_PASSWORD
function secret(file, bytes) {
  const path = resolve(stateDir, file)
  if (!existsSync(path))
    writeFileSync(path, randomBytes(bytes).toString('base64url'), { flag: 'wx', mode: 0o600 })
  return readFileSync(path, 'utf8').trim()
}
const jwt = env.JWT_SECRET || secret('jwt-secret', 48)
if (jwt.trim().length < 32) throw new Error('JWT_SECRET must be at least 32 characters.')
const devCredentials = {
  ADMIN_EMAIL: env.ADMIN_EMAIL,
  ADMIN_PASSWORD: env.ADMIN_PASSWORD,
  DEMO_PASSWORD: env.DEMO_PASSWORD,
}
for (const name of ['JWT_SECRET', 'ADMIN_PASSWORD', 'ADMIN_EMAIL', 'DEMO_PASSWORD'])
  delete env[name]
const ports = { WEB_PORT: 3000, API_PORT: 4100, VISION_PORT: 8100, DATABASE_PORT: 55432 }
for (const [key, fallback] of Object.entries(ports)) {
  env[key] ||= String(fallback)
  const port = Number(env[key])
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid ' + key)
}
if (new Set(Object.keys(ports).map((k) => Number(env[k]))).size !== 4)
  throw new Error('Use distinct ports for each service.')
if (!['live', 'demo'].includes(env.DATASET ?? 'live'))
  throw new Error('DATASET must be live or demo.')
if (
  env.DATABASE_URL &&
  (!URL.canParse(env.DATABASE_URL) ||
    !['postgres:', 'postgresql:'].includes(new URL(env.DATABASE_URL).protocol))
)
  throw new Error('Invalid DATABASE_URL. Use a PostgreSQL URL.')
if (!existsSync(python)) throw new Error('Run npm run setup before starting the services.')
env.UPLOAD_DIR = resolve(env.UPLOAD_DIR || '.local/uploads')
mkdirSync(env.UPLOAD_DIR, { recursive: true })
execFileSync(process.execPath, ['scripts/generate.mjs'], { stdio: 'inherit' })
execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'packages/contracts'], {
  stdio: 'inherit',
})
const children = []
let closing = false
let database
async function stop(code = 0) {
  if (closing) return
  closing = true
  for (const child of children) child.kill('SIGTERM')
  await database?.stop()
  if (browserTest) rmSync(stateDir, { recursive: true, force: true })
  process.exitCode = code
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => void stop())
function launch(name, cmd, args, options = {}) {
  const child = spawn(cmd, args, { stdio: 'inherit', ...options })
  children.push(child)
  child.on('exit', () => {
    if (!closing && name === 'Vision') {
      console.warn('Vision offline. The rest of RoadWatch will keep running.')
      return
    }
    if (!closing) {
      console.error(name + ' stopped unexpectedly.')
      void stop(1)
    }
  })
}
// Never advertise the web URL while the API is still starting.
async function waitForApi() {
  const deadline = Date.now() + 20000
  while (!closing && Date.now() < deadline) {
    try {
      const response = await fetch('http://127.0.0.1:' + env.API_PORT + '/api/health', {
        signal: AbortSignal.timeout(3500),
      })
      if (response.ok && (await response.json()).database) return
    } catch {
      // The API process may still be loading the Prisma client.
    }
    await delay(250)
  }
  throw new Error('API did not become ready.')
}
try {
  database = await openDatabase(env, stateDir)
  delete env.DATABASE_URL
  const result = await migrate(database.url)
  console.log('PostgreSQL ready. Migrations applied:', result.appliedMigrationNames.length)
  if (demo || seedOnly || createAdmin) {
    if (!createAdmin && !devCredentials.DEMO_PASSWORD) {
      devCredentials.DEMO_PASSWORD = secret('demo-password', 18)
      console.log('Local demo password is stored in .local/demo-password')
    }
    execFileSync(
      process.execPath,
      ['--import', 'tsx', 'apps/api/src/seed.ts', ...(createAdmin ? ['--create-admin'] : [])],
      { stdio: 'inherit', env: { ...env, ...devCredentials, DATABASE_URL: database.url } },
    )
  }
  if (seedOnly || createAdmin) {
    await stop()
  } else {
    launch(
      'Vision',
      python,
      ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', env.VISION_PORT],
      { cwd: 'services/vision' },
    )
    launch(
      'API',
      process.execPath,
      [...(browserTest ? [] : ['--watch']), '--import', 'tsx', 'apps/api/src/index.ts'],
      {
        env: { ...env, DATABASE_URL: database.url, JWT_SECRET: jwt },
      },
    )
    await waitForApi()
    launch(
      'Web',
      process.execPath,
      [
        resolve('node_modules/vite/bin/vite.js'),
        '--port',
        env.WEB_PORT,
        '--host',
        browserTest ? '127.0.0.1' : '0.0.0.0',
        '--strictPort',
      ],
      { cwd: 'apps/web' },
    )
  }
} catch {
  console.error(
    'Startup failed. Check service ports, database permissions, storage and migrations.',
  )
  await stop(1)
}
