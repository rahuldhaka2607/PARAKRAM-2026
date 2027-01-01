import express, { type Request } from 'express'
import { installHackathon } from './hackathon.js'
import { installAuth } from './auth.js'
import { installCases } from './cases.js'
import { installAdmin } from './admin.js'
import { installEvidence } from './evidence.js'
import { installAccountability } from './accountability.js'
import { installPdfReports } from './pdf-report.js'
import { installPhase8 } from './phase8.js'
import { callVisionHealth } from './vision.js'
import { errors, writeGuard, ensure } from './http.js'
import { mediaReady } from './media.js'
import {
  analyticsOverviewSchema,
  dashboardSchema,
  sitesSchema,
  healthSchema,
  type User,
} from '@roadwatch/contracts'
import type { PrismaClient } from './generated/client.js'
import type { Config } from './config.js'
import { buildDashboardPayload, buildSitesPayload, parseSharedFilters } from './analytics.js'
import { buildAnalyticsCsv, buildAnalyticsOverviewPayload } from './analytics-advanced.js'

export function createApp(db: PrismaClient, config: Config) {
  const app = express()
  const dataset = config.DATASET
  const where = dataset === 'live' ? { dataset, origin: 'submitted' as const } : { dataset }
  app.disable('x-powered-by')
  if (config.TRUST_PROXY_HOPS) app.set('trust proxy', config.TRUST_PROXY_HOPS)
  app.use(writeGuard(config), express.json({ limit: '24kb' }))
  const protect = installAuth(app, db, config)
  if (config.HACKATHON) installHackathon(app, db)
  installCases(app, db, config, protect)
  installEvidence(app, db, config, protect)
  installAccountability(app, db, config, protect)
  installPdfReports(app, db, config, protect)
  installPhase8(app, db, config, protect)
  installAdmin(app, db, config, protect)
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
      mediaReady(db, config),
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
  app.get('/api/analytics/overview', async (req, res) => {
    const filters = parseSharedFilters(req.query)
    const staff = await isStaffUser(req)
    const payload = await buildAnalyticsOverviewPayload(db, config, filters, staff)
    res.json(analyticsOverviewSchema.parse(payload))
  })
  app.get('/api/analytics/export.csv', async (req, res) => {
    const filters = parseSharedFilters(req.query)
    const staff = await isStaffUser(req)
    const rawScope = typeof req.query.scope === 'string' ? req.query.scope : 'roads'
    const scope = (['roads', 'risk', 'expenditure', 'contractors'] as const).includes(
      rawScope as 'roads' | 'risk' | 'expenditure' | 'contractors',
    )
      ? (rawScope as 'roads' | 'risk' | 'expenditure' | 'contractors')
      : 'roads'
    ensure(scope !== 'contractors' || staff, 403, 'Staff access required for contractor exports.')
    const payload = await buildAnalyticsOverviewPayload(db, config, filters, staff)
    const csv = buildAnalyticsCsv(payload, scope, Boolean(config.HACKATHON))
    res
      .type('text/csv; charset=utf-8')
      .setHeader('Content-Disposition', `attachment; filename="roadwatch-${scope}.csv"`)
      .send(csv)
  })
  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint unavailable' })
  })
  app.use(errors)
  return app
}
