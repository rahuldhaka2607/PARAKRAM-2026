import express, { type Request } from 'express'
import { installAuth } from './auth.js'
import { installCases } from './cases.js'
import { installAdmin } from './admin.js'
import { installEvidence } from './evidence.js'
import { callVisionHealth } from './vision.js'
import { errors, writeGuard } from './http.js'
import { access, constants } from 'node:fs/promises'
import { dashboardSchema, sitesSchema, healthSchema, type User } from '@roadwatch/contracts'
import type { PrismaClient } from './generated/client.js'
import type { Config } from './config.js'
import { buildDashboardPayload, buildSitesPayload, parseSharedFilters } from './analytics.js'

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
  const isStaffUser = async (req: Request) => {
    const reader = app.locals.readOptionalUser as ((r: Request) => Promise<User | null>) | undefined
    const user = reader ? await reader(req) : null
    return Boolean(user && ['MUNICIPAL_OFFICER', 'INSPECTOR', 'ADMINISTRATOR'].includes(user.role))
  }
  app.get('/api/health', async (_req, res) => {
    const [database, visionDetails, storage] = await Promise.all([
      db.roadSegment
        .count({ where })
        .then(() => true)
        .catch(() => false),
      callVisionHealth(config),
      access(config.UPLOAD_DIR, constants.W_OK)
        .then(() => true)
        .catch(() => false),
    ])
    res
      .status(database && storage ? 200 : 503)
      .json(
        healthSchema.parse({
          database,
          vision: visionDetails.ready,
          storage,
          dataset,
          visionDetails,
        }),
      )
  })
  app.get('/api/dashboard', async (req, res) => {
    const filters = parseSharedFilters(req.query)
    const staff = await isStaffUser(req)
    const payload = await buildDashboardPayload(db, config, filters, staff)
    res.json(dashboardSchema.parse(payload))
  })
  app.get('/api/sites', async (req, res) => {
    const filters = parseSharedFilters(req.query)
    const staff = await isStaffUser(req)
    const payload = await buildSitesPayload(db, config, filters, staff)
    res.json(sitesSchema.parse(payload))
  })
  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint unavailable' })
  })
  app.use(errors)
  return app
}
