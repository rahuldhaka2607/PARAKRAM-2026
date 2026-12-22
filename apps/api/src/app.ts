import express from 'express'
import { access, constants } from 'node:fs/promises'
import { dashboardSchema, sitesSchema, healthSchema } from '@roadwatch/contracts'
import type { PrismaClient } from './generated/client.js'
import type { Config } from './config.js'

export function createApp(db: PrismaClient, config: Config) {
  const app = express()
  const dataset = config.DATASET
  const where = dataset === 'live' ? { dataset, origin: 'submitted' as const } : { dataset }
  app.disable('x-powered-by')
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.get('/api/health', async (_req, res) => {
    const [database, vision, storage] = await Promise.all([
      db.site
        .count({ where })
        .then(() => true)
        .catch(() => false),
      fetch(`http://127.0.0.1:${config.VISION_PORT}/health`, { signal: AbortSignal.timeout(1500) })
        .then(async (r) => r.ok && (await r.json()).ready === true)
        .catch(() => false),
      access(config.UPLOAD_DIR, constants.W_OK)
        .then(() => true)
        .catch(() => false),
    ])
    res
      .status(database && storage ? 200 : 503)
      .json(healthSchema.parse({ database, vision, storage, dataset }))
  })
  app.get('/api/dashboard', async (_req, res) => {
    const [roads, reports, pending, repairs, recent] = await db.$transaction(
      [
        db.site.count({ where }),
        db.report.count({ where }),
        db.report.count({ where: { ...where, status: 'PENDING' } }),
        db.repair.count({ where }),
        db.report.findMany({
          where,
          orderBy: { observedAt: 'desc' },
          take: 5,
          select: {
            id: true,
            origin: true,
            observedAt: true,
            status: true,
            site: { select: { road: true, city: true } },
          },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    )
    res.json(
      dashboardSchema.parse({
        dataset,
        roads,
        reports,
        pending,
        repairs,
        recent: recent.map((row) => ({ ...row, observedAt: row.observedAt.toISOString() })),
      }),
    )
  })
  app.get('/api/sites', async (_req, res) => {
    const sites = await db.site.findMany({
      where,
      orderBy: { road: 'asc' },
      select: {
        id: true,
        origin: true,
        road: true,
        city: true,
        landmark: true,
        latitude: true,
        longitude: true,
      },
    })
    res.json(sitesSchema.parse({ dataset, sites }))
  })
  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint unavailable' })
  })
  const errorHandler: express.ErrorRequestHandler = (_err, _req, res, _next) => {
    res.status(503).json({ error: 'Road records are temporarily unavailable.' })
  }
  app.use(errorHandler)
  return app
}
