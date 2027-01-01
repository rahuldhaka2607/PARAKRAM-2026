// One origin on Render's assigned port. The existing loopback entry point
// remains available for the private, reverse-proxy deployment.
import express from 'express'
import { access, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { timingSafeEqual } from 'node:crypto'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../apps/api/dist/generated/client.js'
import { createApp } from '../apps/api/dist/app.js'
import { configSchema } from '../apps/api/dist/config.js'
import { mediaReady } from '../apps/api/dist/media.js'
import { migrate } from './migrate.mjs'
import { provisionRuntime } from './provision-runtime.mjs'

function databaseUrl(value) {
  const url = new URL(value)
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw Error()
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    url.searchParams.set('sslmode', 'verify-full')
  }
  return url.href
}

async function start() {
  const env = process.env
  const staging = env.RELEASE_MODE === 'staging'
  const demo = env.HACKATHON === 'isolated'
  if (!staging && env.RELEASE_MODE !== (demo ? 'hackathon' : 'public')) throw Error()
  if (demo && (env.VERIFY_DEPLOYMENT || (!staging && env.MIGRATION_DATABASE_URL))) throw Error()
  if (staging && (!env.STAGING_KEY || env.STAGING_KEY.length < 32)) throw Error()
  if (env.NODE_ENV !== 'production' || env.DATASET !== (demo ? 'demo' : 'live')) throw Error()
  const config = configSchema.parse({
    ...env,
    DATABASE_URL: databaseUrl(env.DATABASE_URL),
    APP_ORIGIN: env.APP_ORIGIN || env.RENDER_EXTERNAL_URL,
    API_PORT: env.PORT,
    VISION_PORT: env.VISION_PORT || 8100,
    MEDIA_STORE: 'postgres',
    UPLOAD_DIR: 'unused',
  })
  const dist = resolve(import.meta.dirname, '../apps/web/dist')
  await access(resolve(dist, 'index.html'))
  if (env.MIGRATION_DATABASE_URL) {
    const target = databaseUrl(env.MIGRATION_DATABASE_URL)
    if (env.PROVISION_RUNTIME_ROLE === 'yes' && !staging) throw Error()
    const owner = new URL(target)
    const runtime = new URL(config.DATABASE_URL)
    if (owner.host !== runtime.host || owner.pathname !== runtime.pathname) throw Error()
    const result = await migrate(target)
    console.log('Migrations applied', result.appliedMigrationNames.length)
    if (env.PROVISION_RUNTIME_ROLE === 'yes') {
      await provisionRuntime(target, config.DATABASE_URL)
    }
  }
  const db = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: config.DATABASE_URL,
      max: 4,
      connectionTimeoutMillis: 15000,
    }),
  })
  if (!(await mediaReady(db, config))) throw Error()

  const app = express()
  app.disable('x-powered-by')
  const demoHtml = demo
    ? (await readFile(resolve(dist, 'index.html'), 'utf8')).replace(
        '<head>',
        '<head><meta name="roadwatch-mode" content="hackathon">',
      )
    : null
  if (demo) {
    const { seedHackathon } = await import('./hackathon/seed.mjs')
    await seedHackathon(db, env)
  }
  app.set('trust proxy', config.TRUST_PROXY_HOPS)
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'geolocation=(self), camera=(self), microphone=()',
      'Strict-Transport-Security': 'max-age=31536000',
    })
    if (demo) res.set('X-Robots-Tag', 'noindex')
    if (!staging) return next()
    res.set({ 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' })
    if (req.method === 'GET' && req.path === '/api/health') return next()
    const expected = Buffer.from(
      'Basic ' + Buffer.from('review:' + env.STAGING_KEY).toString('base64'),
    )
    const provided = Buffer.from(req.get('Authorization') || '')
    if (expected.length === provided.length && timingSafeEqual(expected, provided)) return next()
    res.set('WWW-Authenticate', 'Basic realm="RoadWatch staging"').sendStatus(401)
  })

  if (demoHtml) {
    const { artwork } = await import('./hackathon/seed.mjs')
    const images = await artwork()
    images.forEach((buffer, i) =>
      app.get('/illustrations/' + i + '.jpg', (_req, res) => {
        res.type('jpeg').send(buffer)
      }),
    )
    app.get('/index.html', (_req, res) => res.set('Cache-Control', 'no-store').send(demoHtml))
  }
  const api = createApp(db, config)
  app.use((req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return api(req, res, next)
    next()
  })
  app.use(express.static(dist, { index: false, redirect: false, cacheControl: !staging }))
  app.get('/{*path}', (req, res) => {
    if (!req.accepts('html') || req.path.startsWith('/assets/')) return res.sendStatus(404)
    if (demoHtml) return res.set('Cache-Control', 'no-store').send(demoHtml)
    res.set('Cache-Control', 'no-store').sendFile(resolve(dist, 'index.html'))
  })

  if (demo && (env.CHECK_HACKATHON === 'yes' || !staging)) {
    const { verifyHackathon } = await import('./hackathon/verify.mjs')
    await verifyHackathon(app, config, env, staging)
  }
  if (env.VERIFY_DEPLOYMENT) {
    if (staging !== (env.VERIFY_DEPLOYMENT !== 'public')) throw Error()
    const { verifyDeploy } = await import('./verify-deploy.mjs')
    await verifyDeploy(app, db, config, env.VERIFY_DEPLOYMENT, staging ? env.STAGING_KEY : null)
  }

  const server = app.listen(config.API_PORT, '0.0.0.0', () => console.log('RoadWatch ready'))
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(() => void db.$disconnect()))
  }
}

start().catch(() => {
  // Database/validation exceptions can include connection strings.
  console.error(
    'RoadWatch startup failed. Check release mode, origin, secret bindings, migrations and media privileges.',
  )
  process.exit(1)
})
