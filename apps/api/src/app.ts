import express from 'express'
import { installAuth } from './auth.js'
import { installCases } from './cases.js'
import { installAdmin } from './admin.js'
import { installEvidence } from './evidence.js'
import { errors, writeGuard } from './http.js'
import { access, constants } from 'node:fs/promises'
import { dashboardSchema, sitesSchema, healthSchema } from '@roadwatch/contracts'
import type { PrismaClient } from './generated/client.js'
import type { Config } from './config.js'

export function createApp(db: PrismaClient, config: Config) {
  const app = express()
  const dataset = config.DATASET
  const where = dataset === 'live' ? { dataset, origin: 'submitted' as const } : { dataset }
  app.disable('x-powered-by')
  app.use(writeGuard(config), express.json({ limit: '24kb' }))
  const protect = installAuth(app, db, config)
  installCases(app, db, config, protect)
  installEvidence(app, db, config, protect)
  installAdmin(app, db, dataset, protect)
  app.get('/api/health', async (_req, res) => {
    const [database, vision, storage] = await Promise.all([
      db.roadSegment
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
        db.roadSegment.count({ where }),
        db.report.count({ where }),
        db.report.count({ where: { ...where, status: 'PENDING' } }),
        db.repair.count({ where: { ...where, status: 'APPROVED' } }),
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
    const sites = await db.roadSegment.findMany({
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
  app.use(errors)
  return app
}
