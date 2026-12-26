import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { Express } from 'express'
import sharp from 'sharp'
import { z } from 'zod'
import type {
  DemoStoryState,
  NotificationCategory,
  NotificationCentreData,
  PublicTrackItem,
  PublicTrackResponse,
} from '@roadwatch/contracts'
import type { PrismaClient } from './generated/client.js'
import { notificationCategories } from '@roadwatch/contracts'
import { notificationTarget, visibleCases, type Protect } from './auth.js'
import type { Config } from './config.js'
import { ensure } from './http.js'
import { computeRoadHealthBreakdown, healthWeightsFromConfig } from './health-risk.js'
import {
  inWarrantyWindow,
  addWarrantyMonths,
  analyzeSiteMemory,
  MS_PER_DAY,
  POTENTIAL_WARRANTY_REVIEW_NOTICE,
  thresholdsFromConfig,
} from './recurrence.js'
import { parseSharedFilters } from './analytics.js'

// Fixed UUID namespace exclusively reserved for repeatable Guided Demo workflow (never collides with seeded 100..600 or live random UUIDs)
const DEMO_SITE_ID = 'dddee900-0000-4000-a000-000000000001'
const DEMO_DEFECT_1_ID = 'dddee900-0000-4000-a000-000000000002'
const DEMO_REPORT_1_ID = 'dddee900-0000-4000-a000-000000000003'
const DEMO_REPAIR_ID = 'dddee900-0000-4000-a000-000000000004'
const DEMO_DEFECT_2_ID = 'dddee900-0000-4000-a000-000000000005'
const DEMO_REPORT_2_ID = 'dddee900-0000-4000-a000-000000000006'
const DEMO_STORY_IDS = [
  DEMO_SITE_ID,
  DEMO_DEFECT_1_ID,
  DEMO_REPORT_1_ID,
  DEMO_REPAIR_ID,
  DEMO_DEFECT_2_ID,
  DEMO_REPORT_2_ID,
]

async function demoIllustrationJpeg(afterRepair: boolean): Promise<Buffer> {
  const path = resolve(import.meta.dirname, '../../web/public/lifecycle.webp')
  const sprite = sharp(path)
  const meta = await sprite.metadata()
  const width = meta.width ?? 512
  const size = Math.floor(width / 2)
  return sprite
    .extract({ left: afterRepair ? size : 0, top: 0, width: size, height: size })
    .jpeg({ quality: 85 })
    .toBuffer()
}

export function inferNotificationCategory(
  actionOrMsg: string,
  explicitCategory?: string | null,
): NotificationCategory {
  if (explicitCategory) return explicitCategory as NotificationCategory
  const s = actionOrMsg.toLowerCase()
  if (s.includes('warranty')) return 'WARRANTY_REVIEW'
  if (s.includes('recurrence')) return 'RECURRENCE_ALERT'
  if (s.includes('reinspection') || s.includes('scheduled') || s.includes('follow-up'))
    return 'FOLLOW_UP_REMINDER'
  if (s.includes('inspection') || s.includes('visited')) return 'INSPECTION_RESULT'
  if (s.includes('repair') || s.includes('rework') || s.includes('approved') || s.includes('rejected'))
    return 'REPAIR_COMPLETION'
  if (s.includes('assigned') || s.includes('contractor')) return 'ASSIGNMENT_CHANGE'
  return 'COMPLAINT_UPDATE'
}

export function installPhase8(
  app: Express,
  db: PrismaClient,
  config: Config,
  protect: Protect,
) {
  const dataset = config.DATASET
  const publicWhere = dataset === 'live' ? { dataset, origin: 'submitted' as const } : { dataset }
  const thresholds = thresholdsFromConfig(config)
  const weights = healthWeightsFromConfig(config)

  // Feature 3: Notification Centre (unread count, mark one/all read, categories, follow-up & warranty reminders)
  app.get(
    '/api/notifications/centre',
    protect([], async (req, res, user) => {
      const page = z.coerce.number().int().min(1).max(1000000).default(1).parse(req.query.page)
      const category = z
        .union([notificationCategories, z.literal('ALL'), z.literal('UNREAD')])
        .default('ALL')
        .parse(req.query.filter)
      const limit = 50
      const now = new Date()
      const soonCutoff = new Date(now.getTime() + 7 * MS_PER_DAY)
      const scope = visibleCases(user)
      const isStaff = ['MUNICIPAL_OFFICER', 'INSPECTOR', 'ADMINISTRATOR'].includes(user.role)

      const [rows, unreadCount, pendingInspections] = await Promise.all([
        db.notification.findMany({
          where: {
            dataset,
            userId: user.id,
            ...(category === 'UNREAD' ? { readAt: null } : category === 'ALL' ? {} : { category }),
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * limit,
          take: limit + 1,
          select: {
            id: true,
            message: true,
            category: true,
            actionUrl: true,
            defectId: true,
            readAt: true,
            createdAt: true,
          },
        }),
        db.notification.count({
          where: { dataset, userId: user.id, readAt: null },
        }),
        isStaff
          ? db.inspection.findMany({
              where: {
                dataset,
                inspectedAt: null,
                scheduledAt: { lte: soonCutoff },
                defect: scope,
                ...(user.role === 'INSPECTOR' ? { inspectorId: user.id } : {}),
              },
              orderBy: { scheduledAt: 'asc' },
              take: 15,
              select: {
                id: true,
                defectId: true,
                scheduledAt: true,
                intervalDays: true,
                defect: { select: { siteId: true, site: { select: { road: true, city: true } } } },
              },
            })
          : Promise.resolve([]),
      ])

      const warrantyReminders: NotificationCentreData['warrantyReminders'] = []
      if (isStaff) {
        const segs = await db.roadSegment.findMany({
          where: {
            dataset,
            defects: { some: scope },
            repairs: { some: { warrantyExpiresAt: { not: null } } },
          },
          select: {
            id: true,
            origin: true,
            road: true,
            city: true,
            landmark: true,
            direction: true,
            latitude: true,
            longitude: true,
            defects: {
              where: { dataset, ...scope },
              select: {
                id: true,
                origin: true,
                category: true,
                status: true,
                createdAt: true,
                contractor: true,
              },
            },
            reports: {
              where: { dataset, defect: scope },
              orderBy: { observedAt: 'asc' },
              select: {
                id: true,
                origin: true,
                defectId: true,
                observedAt: true,
                createdAt: true,
                description: true,
                gpsAccuracy: true,
                direction: true,
                status: true,
                possibleRecurrence: true,
                recurrenceStatus: true,
                linkedRepairId: true,
                duplicateOfId: true,
                reviewedAt: true,
                reviewNotes: true,
                images: { select: { id: true } },
                supports: { select: { id: true, notes: true, createdAt: true } },
              },
            },
            repairs: {
              where: { dataset, defect: scope },
              orderBy: { completedAt: 'asc' },
              select: {
                id: true,
                origin: true,
                defectId: true,
                startedAt: true,
                completedAt: true,
                createdAt: true,
                notes: true,
                expenditureInr: true,
                contractRef: true,
                warrantyMonths: true,
                warrantyStartsAt: true,
                warrantyExpiresAt: true,
                status: true,
                contractor: true,
                images: { select: { id: true } },
                verifications: {
                  select: {
                    reviewerId: true,
                    role: true,
                    decision: true,
                    notes: true,
                    createdAt: true,
                  },
                },
              },
            },
          },
        })
        for (const seg of segs) {
          const { defects, reports, repairs, ...site } = seg
          const mem = analyzeSiteMemory({
            site,
            defects,
            reports,
            repairs,
            inspections: [],
            logs: [],
            thresholds,
            authorizedDefectIds: new Set<string>(),
          })
          for (const cyc of mem.cycles) {
            if (cyc.warrantyReviewRequired && cyc.warrantyExpiresAt) {
              const repRow = repairs.find((r) => r.id === cyc.repairId)
              warrantyReminders.push({
                repairId: cyc.repairId,
                defectId: repRow?.defectId ?? null,
                siteId: seg.id,
                road: seg.road,
                city: seg.city,
                contractRef: cyc.contractRef ?? null,
                warrantyExpiresAt: cyc.warrantyExpiresAt,
                notice: cyc.warrantyNotice ?? POTENTIAL_WARRANTY_REVIEW_NOTICE,
              })
            }
          }
        }
      }

      const payload: NotificationCentreData = {
        unreadCount,
        hasMore: rows.length > limit,
        items: rows.slice(0, limit).map((r) => ({
          id: r.id,
          message: r.message,
          category: inferNotificationCategory(r.message, r.category),
          actionUrl: notificationTarget(
            user.role,
            r.actionUrl ??
              (r.category === 'WARRANTY_REVIEW' || r.category === 'RECURRENCE_ALERT'
                ? '/accountability'
                : r.category === 'FOLLOW_UP_REMINDER' || r.category === 'INSPECTION_RESULT'
                  ? '/inspections'
                  : r.defectId
                    ? '/my-reports'
                    : null),
          ),
          defectId: r.defectId,
          readAt: r.readAt?.toISOString() ?? null,
          createdAt: r.createdAt.toISOString(),
        })),
        followUpReminders: pendingInspections.map((ins) => {
          const overdue = ins.scheduledAt.getTime() < now.getTime()
          return {
            inspectionId: ins.id,
            defectId: ins.defectId,
            siteId: ins.defect.siteId,
            road: ins.defect.site.road,
            city: ins.defect.site.city,
            scheduledAt: ins.scheduledAt.toISOString(),
            overdue,
            intervalDays: ins.intervalDays,
            label: overdue
              ? `Overdue follow-up inspection on ${ins.defect.site.road}`
              : `${ins.intervalDays ? `${ins.intervalDays}-day ` : ''}Follow-up inspection due soon on ${ins.defect.site.road}`,
          }
        }),
        warrantyReminders,
      }
      res.json(payload)
    }),
  )

  app.post(
    '/api/notifications/:id/read',
    protect([], async (req, res, user) => {
      const id = z.uuid().parse(req.params.id)
      const result = await db.notification.updateMany({
        where: { id, dataset, userId: user.id, readAt: null },
        data: { readAt: new Date() },
      })
      if (result.count === 0) {
        const exists = await db.notification.findFirst({
          where: { id, dataset, userId: user.id },
          select: { id: true },
        })
        ensure(exists, 404, 'Notification not found.')
      }
      const unreadCount = await db.notification.count({
        where: { dataset, userId: user.id, readAt: null },
      })
      res.json({ unreadCount })
    }),
  )

  // Feature 5: Public Report Tracking interface (strictly authorized public info only, zero PII or private photos)
  app.get('/api/track', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : ''
    const q = rawQ.slice(0, 120)
    const cleanToken = q.replace(/^(rw-case-|rw-road-|rw-|rpt-)/i, '').toLowerCase()
    const isUuid = z.uuid().safeParse(q).success

    // PostgreSQL UUID fields need a text cast for the printed suffix codes.
    const code = /^[a-f0-9-]{4,36}$/i.test(cleanToken)
    const ids = !isUuid && code ? await db.$queryRaw<{id: string}[]>`
      SELECT d.id FROM "Defect" d
      WHERE d.dataset::text = ${dataset} AND (
        strpos(d.id::text, ${cleanToken}) > 0 OR strpos(d."siteId"::text, ${cleanToken}) > 0 OR
        EXISTS (SELECT 1 FROM "Report" r WHERE r."defectId" = d.id AND strpos(r.id::text, ${cleanToken}) > 0)
      )
    ` : []
    const contains = { contains: q, mode: 'insensitive' as const }
    const sliced = await db.defect.findMany({
      where: {
        ...publicWhere,
        OR: !q
          ? undefined
          : isUuid
            ? [{ id: q }, { siteId: q }, { reports: { some: { id: q } } }]
            : [
                { id: { in: ids.map((row) => row.id) } },
                { site: { road: contains } },
                { site: { city: contains } },
                { site: { landmark: contains } },
                { category: contains },
              ],
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
      take: q ? 12 : 6,
      select: {
        id: true,
        category: true,
        severity: true,
        status: true,
        origin: true,
        createdAt: true,
        updatedAt: true,
        contractor: { select: { name: true } },
        reports: {
          orderBy: { observedAt: 'asc' },
          select: { id: true, observedAt: true, status: true, recurrenceStatus: true },
        },
        repairs: {
          orderBy: { completedAt: 'desc' },
          select: { id: true, completedAt: true, status: true, expenditureInr: true },
        },
        site: {
          select: {
            id: true,
            road: true,
            city: true,
            landmark: true,
            direction: true,
            latitude: true,
            longitude: true,
            origin: true,
          },
        },
      },
    })

    const siteIds = [...new Set(sliced.map((d) => d.site.id))]
    const siteMemoryMap = new Map<
      string,
      {
        cycles: ReturnType<typeof analyzeSiteMemory>['cycles']
        health: ReturnType<typeof computeRoadHealthBreakdown>
        timeline: ReturnType<typeof analyzeSiteMemory>['timeline']
      }
    >()

    if (siteIds.length > 0) {
      const segs = await db.roadSegment.findMany({
        where: { id: { in: siteIds }, ...publicWhere },
        select: {
          id: true,
          origin: true,
          road: true,
          city: true,
          landmark: true,
          direction: true,
          latitude: true,
          longitude: true,
          defects: {
            where: publicWhere,
            select: {
              id: true,
              origin: true,
              category: true,
              severity: true,
              status: true,
              createdAt: true,
              contractor: true,
              inspections: {
                select: {
                  id: true,
                  defectId: true,
                  scheduledAt: true,
                  inspectedAt: true,
                  intervalDays: true,
                  inspectionKind: true,
                  findings: true,
                },
              },
              logs: {
                select: {
                  id: true,
                  defectId: true,
                  action: true,
                  targetId: true,
                  details: true,
                  createdAt: true,
                  actor: { select: { role: true } },
                },
              },
            },
          },
          reports: {
            where: publicWhere,
            orderBy: { observedAt: 'asc' },
            select: {
              id: true,
              origin: true,
              defectId: true,
              observedAt: true,
              createdAt: true,
              description: true,
              gpsAccuracy: true,
              direction: true,
              status: true,
              possibleRecurrence: true,
              recurrenceStatus: true,
              linkedRepairId: true,
              duplicateOfId: true,
              reviewedAt: true,
              reviewNotes: true,
              images: { select: { id: true } },
              supports: { select: { id: true, notes: true, createdAt: true } },
            },
          },
          repairs: {
            where: publicWhere,
            orderBy: { completedAt: 'asc' },
            select: {
              id: true,
              origin: true,
              defectId: true,
              startedAt: true,
              completedAt: true,
              createdAt: true,
              notes: true,
              expenditureInr: true,
              contractRef: true,
              warrantyMonths: true,
              warrantyStartsAt: true,
              warrantyExpiresAt: true,
              status: true,
              contractor: true,
              images: { select: { id: true } },
              verifications: {
                select: { reviewerId: true, role: true, decision: true, notes: true, createdAt: true },
              },
            },
          },
        },
      })

      const nowRef = new Date()
      for (const seg of segs) {
        const { defects, reports, repairs, ...site } = seg
        const inspections = defects.flatMap((d) => d.inspections)
        const logs = defects.flatMap((d) =>
          d.logs.map((l) => ({
            id: l.id,
            defectId: l.defectId,
            action: l.action,
            targetId: l.targetId,
            details: l.details,
            createdAt: l.createdAt,
            actorRole: l.actor.role,
          })),
        )
        const mem = analyzeSiteMemory({
          site,
          defects,
          reports,
          repairs,
          inspections,
          logs,
          thresholds,
          authorizedDefectIds: new Set<string>(),
        })
        const earlyConf = mem.cycles.filter(
          (c) => c.recurrenceCount === 1 && c.elapsedDays !== null && c.elapsedDays <= thresholds.veryEarlyDays,
        ).length
        const pendRec = reports.filter(
          (r) => r.recurrenceStatus === 'PENDING_REVIEW' && r.status !== 'DUPLICATE' && r.status !== 'REJECTED',
        ).length
        const health = computeRoadHealthBreakdown({
          now: nowRef,
          weights,
          defects,
          reports,
          repairs,
          inspections,
          confirmedRecurrences: mem.summary.confirmedRecurringCount,
          pendingRecurrences: pendRec,
          earlyConfirmedRecurrences: earlyConf,
        })
        siteMemoryMap.set(seg.id, { cycles: mem.cycles, health, timeline: mem.timeline })
      }
    }

    const results: PublicTrackItem[] = sliced.map((d) => {
      const mem = siteMemoryMap.get(d.site.id)
      const repairIds = new Set(d.repairs.map((r) => r.id))
      const reportIds = new Set(d.reports.map((r) => r.id))
      const defectCycles = (mem?.cycles ?? []).filter(
        (c) =>
          repairIds.has(c.repairId) || (c.confirmedReportId && reportIds.has(c.confirmedReportId)),
      )
      const warrantyRequired = defectCycles.some((c) => c.warrantyReviewRequired)
      const firstCycWithObs = defectCycles.find((c) => c.recurrenceCount === 1 && c.durationLabel)
      const durLabel = firstCycWithObs
        ? firstCycWithObs.durationLabel
        : defectCycles.some(
              (c) => c.status === 'UNDER_OBSERVATION' || c.status === 'PENDING_OBSERVATION',
            )
          ? 'Under observation'
          : null

      const defectMilestones = (mem?.timeline ?? [])
        .filter((ev) => ev.defectId === d.id)
        .slice(0, 8)
        .map((ev) => ({
          time: ev.time,
          title: ev.title,
          status: ev.status,
        }))

      return {
        complaintId: d.id,
        trackingCode: `RW-CASE-${d.id.slice(-8).toUpperCase()}`,
        roadCode: `RW-${d.site.id.slice(-8).toUpperCase()}`,
        siteId: d.site.id,
        road: d.site.road,
        city: d.site.city,
        landmark: d.site.landmark,
        direction: d.site.direction,
        latitude: d.site.latitude,
        longitude: d.site.longitude,
        category: d.category,
        severity: d.severity,
        status: d.status,
        origin: d.origin,
        reportedAt: (d.reports[0]?.observedAt ?? d.createdAt).toISOString(),
        updatedAt: d.updatedAt.toISOString(),
        contractorName: d.contractor?.name ?? null,
        approvedRepairs: d.repairs.filter((r) => r.status === 'APPROVED').length,
        latestRepairAt: d.repairs[0]?.completedAt.toISOString() ?? null,
        latestRepairStatus: d.repairs[0]?.status ?? null,
        recordedExpenditureInr: d.repairs.reduce((sum, r) => sum + (r.expenditureInr ?? 0), 0),
        confirmedRecurrence: Boolean(firstCycWithObs),
        pendingRecurrence: d.reports.some(
          (r) =>
            r.recurrenceStatus === 'PENDING_REVIEW' &&
            r.status !== 'DUPLICATE' &&
            r.status !== 'REJECTED',
        ),
        observedDurabilityLabel: durLabel,
        warrantyReviewRequired: warrantyRequired,
        warrantyNotice: warrantyRequired ? POTENTIAL_WARRANTY_REVIEW_NOTICE : null,
        healthScore: mem?.health.score ?? null,
        healthLabel: mem?.health.label ?? 'Unavailable (Insufficient data)',
        milestones: defectMilestones,
        passportPath: `/roads/${d.site.id}`,
        publicPdfPath: `/api/sites/${d.site.id}/report.pdf`,
      }
    })

    const payload: PublicTrackResponse = {
      query: q,
      dataset,
      results,
    }
    res.json(payload)
  })

  // Feature 4: Authorized Advanced Search endpoint (strictly scoped via visibleCases(user))
  app.get(
    '/api/search',
    protect([], async (req, res, user) => {
      const filters = parseSharedFilters(req.query)
      const scope = visibleCases(user)
      const defects = await db.defect.findMany({
        where: { dataset, ...scope },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          category: true,
          severity: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          site: {
            select: {
              id: true,
              road: true,
              city: true,
              landmark: true,
            },
          },
          contractor: { select: { id: true, name: true } },
          reports: { select: { id: true, description: true } },
          repairs: { select: { id: true, status: true, contractRef: true } },
        },
      })

      const matched = defects.filter((d) => {
        if (filters.complaintId) {
          const tok = filters.complaintId.replace(/^rw-case-/i, '').toLowerCase()
          const matchedId = [d.id, ...d.reports.map((r) => r.id)].some((rid) => {
            const low = rid.toLowerCase()
            return low === tok || low.endsWith(tok) || (tok.length >= 6 && low.startsWith(tok))
          })
          if (!matchedId) return false
        }
        if (filters.roadId) {
          const tok = filters.roadId.replace(/^rw-(road-)?/i, '').toLowerCase()
          const low = d.site.id.toLowerCase()
          if (!(low === tok || low.endsWith(tok) || (tok.length >= 6 && low.startsWith(tok)))) {
            return false
          }
        }
        if (filters.city && !d.site.city.toLowerCase().includes(filters.city.toLowerCase())) {
          return false
        }
        if (filters.landmark && !(d.site.landmark ?? '').toLowerCase().includes(filters.landmark.toLowerCase())) {
          return false
        }
        if (filters.contractorName) {
          const cName = (d.contractor?.name ?? '').toLowerCase()
          if (!cName.includes(filters.contractorName.toLowerCase())) return false
        }
        if (filters.status) {
          if (filters.status === 'ACTIVE' && d.status === 'REPAIRED') return false
          if (filters.status !== 'ACTIVE' && d.status !== filters.status) return false
        }
        if (filters.repairStatus) {
          if (!d.repairs.some((r) => r.status === filters.repairStatus)) return false
        }
        if (filters.category && d.category !== filters.category) return false
        if (filters.severity && d.severity !== filters.severity) return false
        if (filters.q) {
          const qL = filters.q.toLowerCase()
          const hay = [
            d.id,
            `rw-case-${d.id.slice(-8)}`,
            d.site.id,
            `rw-${d.site.id.slice(-8)}`,
            d.site.road,
            d.site.city,
            d.site.landmark ?? '',
            d.contractor?.name ?? '',
            d.status,
            ...d.reports.map((r) => r.id + ' ' + r.description),
            ...d.repairs.map((r) => (r.contractRef ?? '') + ' ' + r.status),
          ]
            .join(' ')
            .toLowerCase()
          if (!hay.includes(qL)) return false
        }
        return true
      })

      res.json({
        count: matched.length,
        results: matched.slice(0, 40).map((d) => ({
          id: d.id,
          trackingCode: `RW-CASE-${d.id.slice(-8).toUpperCase()}`,
          roadCode: `RW-${d.site.id.slice(-8).toUpperCase()}`,
          siteId: d.site.id,
          road: d.site.road,
          city: d.site.city,
          landmark: d.site.landmark,
          category: d.category,
          severity: d.severity,
          status: d.status,
          contractorName: d.contractor?.name ?? null,
          latestRepairStatus: d.repairs[0]?.status ?? null,
          updatedAt: d.updatedAt.toISOString(),
        })),
      })
    }),
  )

  // Feature 6: Development-Only Guided 18-Day Recurrence Demonstration Workflow
  async function loadDemoStoryState(): Promise<DemoStoryState> {
    const demoAvailable = dataset === 'demo' && config.NODE_ENV !== 'production'
    if (!demoAvailable) {
      return {
        available: false,
        dataset,
        storyRoadId: null,
        storyDefectId: null,
        currentStep: 0,
        completedSteps: [],
        summary: 'Demonstration workflow is disabled outside development demo mode.',
        steps: [],
        warrantyNotice: null,
        observedDurationLabel: null,
        links: {
          passport: null,
          track: null,
          accountability: '/accountability',
          notifications: '/notifications',
          pdfPublic: null,
        },
      }
    }

    const [site, def1, rep1, repair, def2, rep2, syncLog] = await Promise.all([
      db.roadSegment.findFirst({ where: { id: DEMO_SITE_ID, dataset } }),
      db.defect.findFirst({
        where: { id: DEMO_DEFECT_1_ID, dataset },
        include: {
          logs: { where: { action: 'ASSIGN_CONTRACTOR' }, orderBy: { createdAt: 'asc' }, take: 1 },
        },
      }),
      db.report.findFirst({ where: { id: DEMO_REPORT_1_ID, dataset } }),
      db.repair.findFirst({
        where: { id: DEMO_REPAIR_ID, dataset },
        include: { verifications: { where: { role: 'INSPECTOR', decision: 'APPROVE' }, take: 1 } },
      }),
      db.defect.findFirst({ where: { id: DEMO_DEFECT_2_ID, dataset } }),
      db.report.findFirst({ where: { id: DEMO_REPORT_2_ID, dataset } }),
      db.activityLog.findFirst({
        where: { dataset, defectId: DEMO_DEFECT_2_ID, action: 'DEMO_STORY_SYNC' },
      }),
    ])

    const stepDone = [
      Boolean(site && def1 && rep1),
      Boolean(def1?.contractorId),
      Boolean(repair),
      Boolean(repair?.status === 'APPROVED'),
      Boolean(def2 && rep2),
      Boolean(rep2?.recurrenceStatus === 'CONFIRMED'),
      Boolean(rep2?.recurrenceStatus === 'CONFIRMED' && syncLog),
    ]

    const completedSteps = stepDone.flatMap((ok, i) => (ok ? [i + 1] : []))
    const currentStep = completedSteps.length

    const steps = [
      {
        step: 1,
        title: 'Citizen reports damage',
        description: 'Citizen files initial pothole complaint on Sahibabad Link Corridor.',
        done: stepDone[0],
        timestamp: rep1?.observedAt.toISOString() ?? null,
      },
      {
        step: 2,
        title: 'Officer assigns contractor',
        description: 'Municipal officer assigns Hindon Paving (Demo) for carriageway restoration.',
        done: stepDone[1],
        timestamp: stepDone[1] ? (def1?.logs[0]?.createdAt.toISOString() ?? null) : null,
      },
      {
        step: 3,
        title: 'Repair is submitted',
        description:
          'Resurfacing evidence (INR 1,35,000, Contract GZB-DEMO-18D-2026, 12m warranty) is uploaded.',
        done: stepDone[2],
        timestamp: repair?.completedAt.toISOString() ?? null,
      },
      {
        step: 4,
        title: 'Inspector verifies completion',
        description: 'Authorized inspector approves completion and closes Defect #1 cleanly.',
        done: stepDone[3],
        timestamp: repair?.verifications[0]?.createdAt.toISOString() ?? null,
      },
      {
        step: 5,
        title: 'Damage observed again after 18 days',
        description:
          'A citizen reports recurring pothole failure 18 days post-repair -> enters Very Early queue.',
        done: stepDone[4],
        timestamp: rep2?.observedAt.toISOString() ?? null,
      },
      {
        step: 6,
        title: 'Inspector confirms recurrence',
        description: 'Inspector verifies 18-day recurrence inside the 12-month warranty period.',
        done: stepDone[5],
        timestamp: rep2?.reviewedAt?.toISOString() ?? null,
      },
      {
        step: 7,
        title: 'Accountability dashboard & passport updated',
        description:
          'Road Passport QR, Notifications, Tracking, PDF Report & Warranty Review queue updated.',
        done: stepDone[6],
        timestamp: rep2?.reviewedAt?.toISOString() ?? null,
      },
    ]

    const warrantyTriggered = Boolean(
      repair?.warrantyExpiresAt &&
        rep2?.recurrenceStatus === 'CONFIRMED' &&
        inWarrantyWindow(repair, rep2.observedAt),
    )

    return {
      available: true,
      dataset: 'demo',
      storyRoadId: site ? site.id : null,
      storyDefectId: def2 ? def2.id : def1 ? def1.id : null,
      currentStep,
      completedSteps,
      summary:
        currentStep === 0
          ? 'Ready to launch the repeatable 7-step 18-day recurrence story using isolated fictional records.'
          : currentStep < 7
            ? `Completed ${currentStep} of 7 demonstration steps.`
            : 'Complete 18-day recurrence & warranty review story active. Replay or reset safely at any time.',
      steps,
      warrantyNotice: warrantyTriggered ? POTENTIAL_WARRANTY_REVIEW_NOTICE : null,
      observedDurationLabel: stepDone[4] ? '18 days' : null,
      links: {
        passport: site ? `/roads/${site.id}` : null,
        track: def1 ? `/track?q=${encodeURIComponent(def1.id)}` : null,
        accountability: '/accountability',
        notifications: '/notifications',
        pdfPublic: site ? `/api/sites/${site.id}/report.pdf` : null,
      },
    }
  }

  async function resetDemoStoryRecords() {
    await db.$transaction(async (tx) => {
      // Strictly delete ONLY our fixed 900-prefix seeded story rows; real submitted records are NEVER touched.
      await tx.notification.deleteMany({
        where: { dataset: 'demo', defectId: { in: [DEMO_DEFECT_1_ID, DEMO_DEFECT_2_ID] } },
      })
      await tx.activityLog.deleteMany({
        where: { dataset: 'demo', defectId: { in: [DEMO_DEFECT_1_ID, DEMO_DEFECT_2_ID] } },
      })
      await tx.verification.deleteMany({
        where: { dataset: 'demo', repairId: DEMO_REPAIR_ID },
      })
      await tx.repairDocument.deleteMany({
        where: { dataset: 'demo', repairId: DEMO_REPAIR_ID },
      })
      await tx.image.deleteMany({
        where: {
          dataset: 'demo',
          OR: [
            { reportId: { in: [DEMO_REPORT_1_ID, DEMO_REPORT_2_ID] } },
            { repairId: DEMO_REPAIR_ID },
          ],
        },
      })
      await tx.reportSupport.deleteMany({
        where: { dataset: 'demo', reportId: { in: [DEMO_REPORT_1_ID, DEMO_REPORT_2_ID] } },
      })
      await tx.report.deleteMany({
        where: { dataset: 'demo', id: { in: [DEMO_REPORT_1_ID, DEMO_REPORT_2_ID] } },
      })
      await tx.inspection.deleteMany({
        where: { dataset: 'demo', defectId: { in: [DEMO_DEFECT_1_ID, DEMO_DEFECT_2_ID] } },
      })
      await tx.repair.deleteMany({
        where: { dataset: 'demo', id: DEMO_REPAIR_ID },
      })
      await tx.defect.deleteMany({
        where: { dataset: 'demo', id: { in: [DEMO_DEFECT_1_ID, DEMO_DEFECT_2_ID] } },
      })
      await tx.roadSegment.deleteMany({
        where: { dataset: 'demo', id: DEMO_SITE_ID },
      })
    })
  }

  async function applyDemoStepUpTo(targetStep: number) {
    const [citizen, officer, inspector, contractor] = await Promise.all([
      db.user.findFirst({ where: { dataset: 'demo', role: 'CITIZEN', active: true }, orderBy: { createdAt: 'asc' } }),
      db.user.findFirst({ where: { dataset: 'demo', role: 'MUNICIPAL_OFFICER', active: true }, orderBy: { createdAt: 'asc' } }),
      db.user.findFirst({ where: { dataset: 'demo', role: 'INSPECTOR', active: true }, orderBy: { createdAt: 'asc' } }),
      db.contractor.findFirst({ where: { dataset: 'demo', active: true }, orderBy: { createdAt: 'asc' } }),
    ])
    ensure(citizen && officer && inspector && contractor, 409, 'Seeded demo accounts are required to run demonstration mode.')

    const nowMs = Date.now()
    const tReport1 = new Date(nowMs - 25 * MS_PER_DAY)
    const tRepairDone = new Date(nowMs - 20 * MS_PER_DAY)
    const tApprove = new Date(nowMs - 19 * MS_PER_DAY)
    const tRecObserved = new Date(tRepairDone.getTime() + 18 * MS_PER_DAY) // Exact 18-day interval
    const tRecConfirmed = new Date(tRecObserved.getTime() + 4 * 3_600_000)

    const dirDemo = join(config.UPLOAD_DIR, 'demo')
    await mkdir(dirDemo, { recursive: true, mode: 0o700 })
    const beforeBytes = await demoIllustrationJpeg(false)
    const afterBytes = await demoIllustrationJpeg(true)

    const imgKey1 = `dddee900-0000-4000-a000-000000000101.jpg`
    const imgKeyRepair = `dddee900-0000-4000-a000-000000000102.jpg`
    const imgKeyRec = `dddee900-0000-4000-a000-000000000103.jpg`
    await Promise.all([
      writeFile(join(dirDemo, imgKey1), beforeBytes, { mode: 0o600 }),
      writeFile(join(dirDemo, imgKeyRepair), afterBytes, { mode: 0o600 }),
      writeFile(join(dirDemo, imgKeyRec), beforeBytes, { mode: 0o600 }),
    ])

    await db.$transaction(async (tx) => {
      if (targetStep >= 1 && !(await tx.roadSegment.findUnique({ where: { id: DEMO_SITE_ID } }))) {
        await tx.roadSegment.create({
          data: {
            id: DEMO_SITE_ID,
            dataset: 'demo',
            origin: 'seeded',
            city: 'Ghaziabad',
            road: 'Sahibabad Link Corridor (Guided Demo)',
            landmark: 'Site IV Flyover Approach',
            direction: 'Eastbound lane',
            latitude: 28.6712,
            longitude: 77.3584,
            createdAt: tReport1,
          },
        })
        await tx.defect.create({
          data: {
            id: DEMO_DEFECT_1_ID,
            dataset: 'demo',
            origin: 'seeded',
            siteId: DEMO_SITE_ID,
            category: 'Pothole',
            severity: 'HIGH',
            status: 'OPEN',
            officerId: officer.id,
            createdAt: tReport1,
          },
        })
        await tx.report.create({
          data: {
            id: DEMO_REPORT_1_ID,
            dataset: 'demo',
            origin: 'seeded',
            siteId: DEMO_SITE_ID,
            defectId: DEMO_DEFECT_1_ID,
            reporterId: citizen.id,
            observedAt: tReport1,
            createdAt: tReport1,
            description: 'Demonstrated carriageway pothole along Sahibabad Link Corridor.',
            severity: 'HIGH',
            status: 'CONFIRMED',
            photoKey: imgKey1,
          },
        })
        await tx.image.create({
          data: {
            id: 'dddee900-0000-4000-a000-000000000201',
            dataset: 'demo',
            reportId: DEMO_REPORT_1_ID,
            uploaderId: citizen.id,
            storageKey: imgKey1,
            mimeType: 'image/jpeg',
            byteSize: beforeBytes.length,
            width: 512,
            height: 512,
            usable: true,
            qualityStatus: 'GOOD',
            analysisStatus: 'COMPLETED',
            detectorLoaded: false,
            detectionStatus: 'UNAVAILABLE',
            createdAt: tReport1,
          },
        })
        await tx.activityLog.create({
          data: {
            dataset: 'demo',
            actorId: citizen.id,
            defectId: DEMO_DEFECT_1_ID,
            action: 'REPORT',
            details: 'Demo Step 1: Citizen reported pothole on Sahibabad Link Corridor.',
            createdAt: tReport1,
          },
        })
        await tx.notification.create({
          data: {
            dataset: 'demo',
            userId: officer.id,
            defectId: DEMO_DEFECT_1_ID,
            category: 'COMPLAINT_UPDATE',
            actionUrl: '/my-reports',
            message: 'Demo Story: New complaint reported on Sahibabad Link Corridor.',
            createdAt: tReport1,
          },
        })
      }

      if (targetStep >= 2) {
        const d1 = await tx.defect.findUniqueOrThrow({ where: { id: DEMO_DEFECT_1_ID } })
        if (!d1.contractorId) {
          await tx.defect.update({
            where: { id: DEMO_DEFECT_1_ID },
            data: { contractorId: contractor.id, status: 'ASSIGNED' },
          })
          await tx.activityLog.create({
            data: {
              dataset: 'demo',
              actorId: officer.id,
              defectId: DEMO_DEFECT_1_ID,
              action: 'ASSIGN_CONTRACTOR',
              details: contractor.name,
              createdAt: new Date(tReport1.getTime() + 86_400_000),
            },
          })
          await tx.notification.create({
            data: {
              dataset: 'demo',
              userId: citizen.id,
              defectId: DEMO_DEFECT_1_ID,
              category: 'ASSIGNMENT_CHANGE',
              actionUrl: '/my-reports',
              message: `Demo Story: ${contractor.name} assigned to Sahibabad Link Corridor.`,
            },
          })
        }
      }

      if (targetStep >= 3 && !(await tx.repair.findUnique({ where: { id: DEMO_REPAIR_ID } }))) {
        const warrantyExp = addWarrantyMonths(tRepairDone, 12)
        await tx.repair.create({
          data: {
            id: DEMO_REPAIR_ID,
            dataset: 'demo',
            origin: 'seeded',
            siteId: DEMO_SITE_ID,
            defectId: DEMO_DEFECT_1_ID,
            officerId: officer.id,
            contractorId: contractor.id,
            completedAt: tRepairDone,
            createdAt: tRepairDone,
            notes: 'Demo Step 3: Full depth bituminous resurfacing & edge compaction.',
            expenditureInr: 135000,
            contractRef: 'GZB-DEMO-18D-2026',
            warrantyMonths: 12,
            warrantyStartsAt: tRepairDone,
            warrantyExpiresAt: warrantyExp,
            status: 'SUBMITTED',
            photoKey: imgKeyRepair,
          },
        })
        await tx.image.create({
          data: {
            id: 'dddee900-0000-4000-a000-000000000202',
            dataset: 'demo',
            repairId: DEMO_REPAIR_ID,
            uploaderId: officer.id,
            storageKey: imgKeyRepair,
            mimeType: 'image/jpeg',
            byteSize: afterBytes.length,
            width: 512,
            height: 512,
            usable: true,
            qualityStatus: 'GOOD',
            analysisStatus: 'COMPLETED',
            detectorLoaded: false,
            detectionStatus: 'UNAVAILABLE',
            createdAt: tRepairDone,
          },
        })
        await tx.defect.update({
          where: { id: DEMO_DEFECT_1_ID },
          data: { status: 'AWAITING_REVIEW' },
        })
        await tx.notification.create({
          data: {
            dataset: 'demo',
            userId: inspector.id,
            defectId: DEMO_DEFECT_1_ID,
            category: 'REPAIR_COMPLETION',
            actionUrl: '/repair-verification',
            message: 'Demo Story: Repair completion evidence awaiting inspection on Sahibabad Link Corridor.',
          },
        })
      }

      if (targetStep >= 4) {
        const rep = await tx.repair.findUniqueOrThrow({ where: { id: DEMO_REPAIR_ID } })
        if (rep.status !== 'APPROVED') {
          await tx.repair.update({
            where: { id: DEMO_REPAIR_ID },
            data: { status: 'APPROVED' },
          })
          await tx.defect.update({
            where: { id: DEMO_DEFECT_1_ID },
            data: { status: 'REPAIRED' },
          })
          await tx.verification.upsert({
            where: { repairId_reviewerId: { repairId: DEMO_REPAIR_ID, reviewerId: inspector.id } },
            create: {
              dataset: 'demo',
              repairId: DEMO_REPAIR_ID,
              reviewerId: inspector.id,
              role: 'INSPECTOR',
              decision: 'APPROVE',
              notes: 'Demo Step 4: Inspector verified resurfacing compaction.',
              createdAt: tApprove,
            },
            update: { decision: 'APPROVE' },
          })
          await tx.notification.create({
            data: {
              dataset: 'demo',
              userId: citizen.id,
              defectId: DEMO_DEFECT_1_ID,
              category: 'INSPECTION_RESULT',
              actionUrl: '/repair-verification',
              message: 'Demo Story: Inspector approved repair on Sahibabad Link Corridor.',
            },
          })
        }
      }

      if (targetStep >= 5 && !(await tx.defect.findUnique({ where: { id: DEMO_DEFECT_2_ID } }))) {
        await tx.defect.create({
          data: {
            id: DEMO_DEFECT_2_ID,
            dataset: 'demo',
            origin: 'seeded',
            siteId: DEMO_SITE_ID,
            category: 'Pothole',
            severity: 'CRITICAL',
            status: 'OPEN',
            officerId: officer.id,
            createdAt: tRecObserved,
          },
        })
        await tx.report.create({
          data: {
            id: DEMO_REPORT_2_ID,
            dataset: 'demo',
            origin: 'seeded',
            siteId: DEMO_SITE_ID,
            defectId: DEMO_DEFECT_2_ID,
            reporterId: citizen.id,
            observedAt: tRecObserved,
            createdAt: tRecObserved,
            description: 'Demo Step 5: Asphalt patch reopened 18 days after completed resurfacing.',
            severity: 'CRITICAL',
            status: 'PENDING',
            possibleRecurrence: true,
            recurrenceStatus: 'PENDING_REVIEW',
            linkedRepairId: DEMO_REPAIR_ID,
            photoKey: imgKeyRec,
          },
        })
        await tx.image.create({
          data: {
            id: 'dddee900-0000-4000-a000-000000000203',
            dataset: 'demo',
            reportId: DEMO_REPORT_2_ID,
            uploaderId: citizen.id,
            storageKey: imgKeyRec,
            mimeType: 'image/jpeg',
            byteSize: beforeBytes.length,
            width: 512,
            height: 512,
            usable: true,
            qualityStatus: 'GOOD',
            analysisStatus: 'COMPLETED',
            detectorLoaded: false,
            detectionStatus: 'UNAVAILABLE',
            createdAt: tRecObserved,
          },
        })
        await tx.notification.create({
          data: {
            dataset: 'demo',
            userId: inspector.id,
            defectId: DEMO_DEFECT_2_ID,
            category: 'RECURRENCE_ALERT',
            actionUrl: '/accountability',
            message: 'Demo Story: Possible Very Early Recurrence reported 18 days after repair on Sahibabad Link Corridor.',
          },
        })
      }

      if (targetStep >= 6) {
        const rep2 = await tx.report.findUniqueOrThrow({ where: { id: DEMO_REPORT_2_ID } })
        if (rep2.recurrenceStatus !== 'CONFIRMED') {
          await tx.report.update({
            where: { id: DEMO_REPORT_2_ID },
            data: {
              status: 'CONFIRMED',
              recurrenceStatus: 'CONFIRMED',
              possibleRecurrence: true,
              linkedRepairId: DEMO_REPAIR_ID,
              reviewedById: inspector.id,
              reviewedAt: tRecConfirmed,
              reviewNotes: 'Demo Step 6: Confirmed recurring failure 18 days after repair within 12-month warranty.',
            },
          })
          await tx.activityLog.create({
            data: {
              dataset: 'demo',
              actorId: inspector.id,
              defectId: DEMO_DEFECT_2_ID,
              action: 'CONFIRM_RECURRENCE',
              targetId: DEMO_REPORT_2_ID,
              details: '18 days after repair (Cycle #1 · Contract GZB-DEMO-18D-2026)',
              createdAt: tRecConfirmed,
            },
          })
          for (const uid of [officer.id, inspector.id]) {
            await tx.notification.create({
              data: {
                dataset: 'demo',
                userId: uid,
                defectId: DEMO_DEFECT_2_ID,
                category: 'WARRANTY_REVIEW',
                actionUrl: '/accountability',
                message: 'Potential warranty review required on Sahibabad Link Corridor (Contract GZB-DEMO-18D-2026).',
              },
            })
          }
        }
      }

      if (targetStep >= 7) {
        const existingSync = await tx.activityLog.findFirst({
          where: { dataset: 'demo', defectId: DEMO_DEFECT_2_ID, action: 'DEMO_STORY_SYNC' },
        })
        if (!existingSync) {
          await tx.activityLog.create({
            data: {
              dataset: 'demo',
              actorId: officer.id,
              defectId: DEMO_DEFECT_2_ID,
              action: 'DEMO_STORY_SYNC',
              details: 'Accountability queue, Road Passport QR, PDF report & Notification Centre refreshed.',
              createdAt: new Date(tRecConfirmed.getTime() + 60_000),
            },
          })
        }
      }
    })
  }

  app.get('/api/demo/story', async (_req, res) => {
    ensure(
      dataset === 'demo' && config.NODE_ENV !== 'production',
      403,
      'Demonstration workflow is only enabled in development demo mode.',
    )
    res.json(await loadDemoStoryState())
  })

  app.post('/api/demo/story', async (req, res) => {
    ensure(
      dataset === 'demo' && config.NODE_ENV !== 'production',
      403,
      'Demonstration workflow is only enabled in development demo mode.',
    )
    const { action } = z
      .strictObject({
        action: z.enum(['reset', 'next', 'complete']),
      })
      .parse(req.body ?? {})

    if (action === 'reset') {
      await resetDemoStoryRecords()
    } else if (action === 'next') {
      const current = await loadDemoStoryState()
      const nextStep = Math.min(7, current.currentStep + 1)
      await applyDemoStepUpTo(nextStep)
    } else {
      await resetDemoStoryRecords()
      await applyDemoStepUpTo(7)
    }

    res.json(await loadDemoStoryState())
  })

  void DEMO_STORY_IDS
  void randomUUID
}
