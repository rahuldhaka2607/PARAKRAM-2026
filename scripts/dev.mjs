import { config } from 'dotenv'
import { existsSync, mkdirSync } from 'node:fs'
import { spawn, execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { openDatabase } from './database.mjs'
import { migrate } from './migrate.mjs'
import { python } from './venv.mjs'

config({ quiet: true })
process.umask(0o077)
const env = process.env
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
  database = await openDatabase(env)
  const result = await migrate(database.url)
  console.log('PostgreSQL ready. Migrations applied:', result.appliedMigrationNames.length)
  launch(
    'Vision',
    python,
    ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', env.VISION_PORT],
    { cwd: 'services/vision' },
  )
  launch('API', process.execPath, ['--watch', '--import', 'tsx', 'apps/api/src/index.ts'], {
    env: { ...env, DATABASE_URL: database.url },
  })
  await waitForApi()
  launch(
    'Web',
    process.execPath,
    [
      resolve('node_modules/vite/bin/vite.js'),
      '--port',
      env.WEB_PORT,
      '--host',
      '0.0.0.0',
      '--strictPort',
    ],
    { cwd: 'apps/web' },
  )
} catch {
  console.error(
    'Startup failed. Check service ports, database permissions, storage and migrations.',
  )
  await stop(1)
}
