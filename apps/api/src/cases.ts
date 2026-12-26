import type { Express, Request } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import {
  decisionSchema,
  reportReviewSchema,
  reportSchema,
  severities,
  supportReportSchema,
  type NearbyCandidate,
  type PriorityInfo,
  type RecurrenceAlertItem,
  type User,
} from '@roadwatch/contracts'
import type { PrismaClient, Prisma, Role } from './generated/client.js'
import type { Config } from './config.js'
import { visibleCases, type Protect } from './auth.js'
import { Problem, ensure } from './http.js'
import { imageSelect, receive, serializeImageSummary, storePhoto } from './evidence.js'
import { dateBounds, parseSharedFilters } from './analytics.js'
import {
  computeInspectionRisk,
  computeRoadHealthBreakdown,
  healthWeightsFromConfig,
} from './health-risk.js'
import {
  inWarrantyWindow,
  addWarrantyMonths,
  analyzeSiteMemory,
  classifyPriorityBand,
  comparePriority,
  computeInterval,
  findApplicableRepair,
  haversineMetres,
  MS_PER_DAY,
  sortApprovedRepairs,
  thresholdsFromConfig,
} from './recurrence.js'

const staff = { id: true, name: true }
const siteSelect = {
  id: true,
  city: true,
  road: true,
  landmark: true,
  direction: true,
  latitude: true,
  longitude: true,
  origin: true,
}
const images = { select: imageSelect }
const note = z.string().trim().min(3).max(1000)
const nearbyQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  accuracy: z.coerce.number().min(0).max(5000).optional(),
  category: z.string().trim().max(80).optional(),
  direction: z.string().trim().max(80).optional(),
  road: z.string().trim().max(100).optional(),
  siteId: z.uuid().optional(),
})
const commands = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('officer'), officerId: z.uuid() }),
  z.strictObject({ action: z.literal('contractor'), contractorId: z.uuid() }),
  z.strictObject({ action: z.literal('severity'), severity: severities }),
  z.strictObject({ action: z.literal('review'), notes: note }),
  z.strictObject({
    action: z.literal('start_repair'),
    notes: z.string().trim().max(1000).optional(),
  }),
  z.strictObject({
    action: z.literal('schedule'),
    inspectorId: z.uuid(),
    scheduledAt: z.iso.datetime().optional(),
    presetDays: z.enum(['7', '30', '90', 'CUSTOM']).optional(),
    inspectionKind: z.string().trim().max(32).optional(),
    notes: z.string().trim().max(500).optional(),
  }),
  z.strictObject({ action: z.literal('inspect'), inspectionId: z.uuid(), findings: note }),
  z.strictObject({ action: z.literal('verify'), repairId: z.uuid(), ...decisionSchema.shape }),
])
const permissions: Record<z.infer<typeof commands>['action'], Role[]> = {
  officer: ['ADMINISTRATOR'],
  contractor: ['MUNICIPAL_OFFICER'],
  severity: ['MUNICIPAL_OFFICER', 'INSPECTOR'],
  review: ['MUNICIPAL_OFFICER'],
  start_repair: ['MUNICIPAL_OFFICER'],
  schedule: ['MUNICIPAL_OFFICER', 'INSPECTOR', 'ADMINISTRATOR'],
  inspect: ['INSPECTOR'],
  verify: ['INSPECTOR', 'CITIZEN'],
}

function normalizedText(value?: string | null) {
  return (value ?? '').trim().toLowerCase()
}

export function installCases(app: Express, db: PrismaClient, config: Config, protect: Protect) {
  const dataset = config.DATASET
  const publicWhere = dataset === 'live' ? { dataset, origin: 'submitted' as const } : { dataset }
  const thresholds = thresholdsFromConfig(config)
  const optionalUser = async (req: Request): Promise<User | null> => {
    const reader = app.locals.readOptionalUser as ((r: Request) => Promise<User | null>) | undefined
    return reader ? reader(req) : null
  }

  // Keep related reads on the transaction's single PostgreSQL connection sequential.
  async function caseDetails(tx: Prisma.TransactionClient, id: string, officerId?: string) {
    const item = await tx.defect.findFirstOrThrow({
      where: { id, dataset, officerId },
      include: { site: { select: { road: true } } },
    })
    const reports = await tx.report.findMany({
      where: { defectId: id, dataset },
      select: { reporterId: true, status: true },
    })
    ensure(
      !reports.length || reports.some((r) => r.status === 'CONFIRMED' || r.status === 'PENDING'),
      409,
      'This case has no actionable reports.',
    )
    return { ...item, owners: reports.map((r) => r.reporterId) }
  }

  async function log(
    tx: Prisma.TransactionClient,
    actorId: string,
    defectId: string,
    action: string,
    message: string,
    recipients: (string | null | undefined)[],
    details?: string,
    targetId?: string,
  ) {
    await tx.activityLog.create({
      data: { actorId, defectId, action, dataset, details, targetId },
    })
    const category =
      action === 'ASSIGN_OFFICER' || action === 'ASSIGN_CONTRACTOR'
        ? 'ASSIGNMENT_CHANGE'
        : action === 'CLAIM' || action === 'REPAIR_STARTED' || action.startsWith('INSPECTOR_') || action.startsWith('CITIZEN_')
          ? 'REPAIR_COMPLETION'
          : action === 'SCHEDULE'
            ? 'FOLLOW_UP_REMINDER'
            : action === 'INSPECT'
              ? 'INSPECTION_RESULT'
              : action === 'POSSIBLE_RECURRENCE' || action === 'CONFIRM_RECURRENCE'
                ? 'RECURRENCE_ALERT'
                : 'COMPLAINT_UPDATE'
    const actionUrl =
      category === 'RECURRENCE_ALERT'
        ? '/accountability'
        : category === 'FOLLOW_UP_REMINDER' || category === 'INSPECTION_RESULT'
          ? '/inspections'
          : action === 'CLAIM'
            ? '/repair-verification'
            : '/my-reports'
    for (const userId of new Set(recipients))
      if (userId)
        await tx.notification.create({
          data: { userId, dataset, defectId, category, actionUrl, message },
        })
  }

  app.get('/api/sites/nearby', async (req, res) => {
    const q = nearbyQuerySchema.parse(req.query)
    const user = await optionalUser(req)
    const baseRadiusMetres = config.NEARBY_RADIUS_M
    const accuracyBoost = q.accuracy != null ? Math.min(Math.max(q.accuracy, 0), 35) : 0
    const effectiveRadiusMetres = Math.min(baseRadiusMetres + accuracyBoost, 60)

    const latSpan = (effectiveRadiusMetres + 30) / 111_320
    const cosLat = Math.max(0.2, Math.cos((q.lat * Math.PI) / 180))
    const lonSpan = latSpan / cosLat

    const segments = await db.roadSegment.findMany({
      where: {
        ...publicWhere,
        OR: [
          {
            latitude: { gte: q.lat - latSpan, lte: q.lat + latSpan },
            longitude: { gte: q.lon - lonSpan, lte: q.lon + lonSpan },
          },
          ...(q.siteId ? [{ id: q.siteId }] : []),
        ],
      },
      select: {
        ...siteSelect,
        defects: {
          where: { status: { not: 'REPAIRED' } },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            category: true,
            severity: true,
            status: true,
            reports: {
              where: { status: { in: ['PENDING', 'CONFIRMED'] } },
              orderBy: { observedAt: 'asc' },
              take: 1,
              select: {
                id: true,
                reporterId: true,
                observedAt: true,
                direction: true,
                supports: { select: { userId: true } },
              },
            },
          },
        },
        repairs: {
          where: { status: 'APPROVED' },
          orderBy: { completedAt: 'desc' },
          take: 1,
          select: {
            id: true,
            completedAt: true,
            contractor: { select: { name: true } },
          },
        },
      },
    })

    const now = new Date()
    const inputDir = normalizedText(q.direction)
    const inputRoad = normalizedText(q.road)
    const inputCat = normalizedText(q.category)

    const candidates: NearbyCandidate[] = []
    for (const seg of segments) {
      const distanceMetres = haversineMetres(q.lat, q.lon, seg.latitude, seg.longitude)
      if (distanceMetres > effectiveRadiusMetres && seg.id !== q.siteId) continue

      const segDir = normalizedText(seg.direction)
      const directionConflict = Boolean(inputDir && segDir && inputDir !== segDir)
      const reasons: string[] = [`${Math.round(distanceMetres)} m away`]
      if (q.accuracy != null) reasons.push(`GPS ±${Math.round(q.accuracy)} m`)
      if (inputRoad && normalizedText(seg.road) === inputRoad) reasons.push('Same road name')
      if (inputDir && segDir && inputDir === segDir) reasons.push(`Same direction (${seg.direction})`)
      if (directionConflict) reasons.push(`Different direction (${seg.direction})`)

      let score = Math.max(0, 100 - distanceMetres * 2)
      if (seg.id === q.siteId) score += 30
      if (inputRoad && normalizedText(seg.road) === inputRoad) score += 20
      if (directionConflict) score -= 45

      const unresolvedDefects = seg.defects
        .filter((d) => d.reports.length > 0)
        .map((d) => {
          const rep = d.reports[0]
          if (inputCat && normalizedText(d.category) === inputCat) {
            score += 25
            reasons.push(`Matching category: ${d.category}`)
          }
          return {
            defectId: d.id,
            category: d.category,
            severity: d.severity,
            status: d.status,
            reportId: rep.id,
            description: d.category,
            observedAt: rep.observedAt.toISOString(),
            supportCount: rep.supports.length,
            alreadySupported: user
              ? rep.reporterId === user.id || rep.supports.some((s) => s.userId === user.id)
              : false,
            direction: rep.direction ?? seg.direction ?? null,
          }
        })

      if (unresolvedDefects.length) reasons.push('Unresolved complaint active')

      let recentApprovedRepair: NearbyCandidate['recentApprovedRepair'] = null
      if (seg.repairs[0]) {
        const rep = seg.repairs[0]
        const interval = computeInterval(rep.completedAt, now)
        const band = interval ? classifyPriorityBand(interval.elapsedDays, thresholds) : null
        score += 15
        reasons.push('Previous approved repair on record')
        recentApprovedRepair = {
          repairId: rep.id,
          completedAt: rep.completedAt.toISOString(),
          contractorName: rep.contractor?.name ?? null,
          elapsedLabel: interval?.label ?? 'Recently repaired',
          priorityLabel: band?.label ?? 'Recent repair',
        }
      }

      const { defects: _, repairs: __, ...site } = seg
      candidates.push({
        site,
        distanceMetres: Math.round(distanceMetres),
        similarityScore: Math.round(score),
        matchReasons: [...new Set(reasons)],
        directionConflict,
        unresolvedDefects,
        recentApprovedRepair,
      })
    }

    candidates.sort((a, b) => b.similarityScore - a.similarityScore || a.distanceMetres - b.distanceMetres)
    const hasSimilarDamage = candidates.some(
      (c) => !c.directionConflict && (c.unresolvedDefects.length > 0 || c.recentApprovedRepair !== null),
    )

    res.json({
      baseRadiusMetres,
      effectiveRadiusMetres,
      hasSimilarDamage,
      candidates,
    })
  })

  async function buildPublicSiteHistoryPayload(id: string, user: User | null) {
    const record = await db.roadSegment.findFirstOrThrow({
      where: { id, ...publicWhere },
      select: {
        ...siteSelect,
        defects: {
          where: publicWhere,
          orderBy: { createdAt: 'asc' },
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
            reporterId: true,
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
            images,
            supports: {
              orderBy: { createdAt: 'asc' },
              select: { id: true, userId: true, notes: true, createdAt: true },
            },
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
            images,
            verifications: {
              select: {
                reviewerId: true,
                role: true,
                decision: true,
                citizenOutcome: true,
                requestedReinspection: true,
                notes: true,
                createdAt: true,
              },
            },
          },
        },
      },
    })

    let authorizedDefectIds = new Set<string>()
    if (user) {
      const visible = await db.defect.findMany({
        where: { siteId: id, dataset, ...visibleCases(user) },
        select: { id: true },
      })
      authorizedDefectIds = new Set(visible.map((d) => d.id))
    }

    const { defects, reports, repairs, ...road } = record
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

    const memory = analyzeSiteMemory({
      site: road,
      defects,
      reports,
      repairs,
      inspections,
      logs,
      thresholds,
      authorizedDefectIds,
    })

    const events = [
      ...reports.map((r) => ({
        origin: r.origin,
        time: r.observedAt,
        title:
          r.status === 'REJECTED'
            ? 'Report rejected'
            : r.status === 'DUPLICATE'
              ? 'Duplicate report linked'
              : 'Road damage reported',
      })),
      ...repairs.map((r) => ({
        origin: r.origin,
        time: r.completedAt,
        title:
          r.status === 'APPROVED'
            ? 'Repair completed · Approved'
            : r.status === 'REJECTED'
              ? 'Repair submitted · Rejected'
              : 'Repair submitted for review',
      })),
    ].sort((a, b) => b.time.getTime() - a.time.getTime())

    const nowRef = new Date()
    const approvedInHistory = repairs.filter((r) => r.status === 'APPROVED')
    const earlyConfirmedInHistory = memory.cycles.filter(
      (c) =>
        c.recurrenceCount === 1 &&
        c.elapsedDays !== null &&
        c.elapsedDays <= thresholds.veryEarlyDays,
    ).length
    const pendingRecurrencesInHistory = reports.filter(
      (r) =>
        r.recurrenceStatus === 'PENDING_REVIEW' &&
        r.status !== 'DUPLICATE' &&
        r.status !== 'REJECTED',
    ).length
    const overdueInspectionsInHistory = inspections.filter(
      (ins) => ins.inspectedAt === null && ins.scheduledAt.getTime() < nowRef.getTime(),
    ).length
    const activeDefectsInHistory = defects.filter((d) => {
      const linked = reports.filter((r) => r.defectId === d.id)
      const isUnique =
        !linked.length || linked.some((r) => r.status === 'PENDING' || r.status === 'CONFIRMED')
      return isUnique && d.status !== 'REPAIRED'
    })

    const healthBreakdown = computeRoadHealthBreakdown({
      now: nowRef,
      weights: healthWeightsFromConfig(config),
      defects,
      reports,
      repairs,
      inspections,
      confirmedRecurrences: memory.summary.confirmedRecurringCount,
      pendingRecurrences: pendingRecurrencesInHistory,
      earlyConfirmedRecurrences: earlyConfirmedInHistory,
    })

    const inspectionRisk = computeInspectionRisk({
      now: nowRef,
      openDefects: activeDefectsInHistory,
      reports: reports.map((r) => ({
        id: r.id,
        defectId: r.defectId,
        status: r.status,
        observedAt: r.observedAt,
        reporterId: r.reporterId,
        supporterIds: r.supports.map((s) => s.userId),
      })),
      approvedRepairs: approvedInHistory,
      overdueInspections: overdueInspectionsInHistory,
      confirmedRecurrences: memory.summary.confirmedRecurringCount,
      pendingRecurrences: pendingRecurrencesInHistory,
      pendingIntervalDays:
        memory.summary.priority && memory.summary.priority.band !== 'BASELINE'
          ? memory.summary.priority.elapsedDays
          : null,
    })

    // Public road views share status and dates. Private narrative belongs to
    // a specific case and is only visible to its authorized staff.
    const staffCanRead = (defectId?: string | null) =>
      Boolean(user && user.role !== 'CITIZEN' && defectId && authorizedDefectIds.has(defectId))
    const repairCases = new Map(repairs.map((r) => [r.id, r.defectId]))
    const issue = memory.summary.firstReportedIssue
    return {
      site: road,
      events,
      summary: {
        ...memory.summary,
        firstReportedIssue: issue && { ...issue, summary: issue.category },
        inspections: memory.summary.inspections.map((i) => ({
          ...i,
          findings: staffCanRead(i.defectId) ? i.findings : null,
        })),
        healthBreakdown,
        inspectionRisk,
      },
      cycles: memory.cycles.map((c) => ({
        ...c,
        notes: staffCanRead(repairCases.get(c.repairId)) ? c.notes : '',
      })),
      recurrenceAlerts: memory.recurrenceAlerts.map((a) => ({
        ...a,
        reviewNotes: staffCanRead(a.defectId) ? a.reviewNotes : null,
      })),
      timeline: memory.timeline.map((e, index) => ({
        ...e,
        id: [e.kind, e.time, index].join('-'),
        details: staffCanRead(e.defectId) ? e.details : null,
      })),
    }
  }

  app.get('/api/sites/:id/history', async (req, res) => {
    const id = z.uuid().parse(req.params.id)
    const user = await optionalUser(req)
    res.json(await buildPublicSiteHistoryPayload(id, user))
  })

  app.get('/api/sites/:id/passport', async (req, res) => {
    const id = z.uuid().parse(req.params.id)
    const user = await optionalUser(req)
    res.json(await buildPublicSiteHistoryPayload(id, user))
  })

  app.get(
    '/api/cases',
    protect([], async (req, res, user) => {
      const admin = user.role === 'ADMINISTRATOR',
        officer = user.role === 'MUNICIPAL_OFFICER'
      const scope = visibleCases(user)
      const filters = parseSharedFilters(req.query)
      const { fromDate, toDate } = dateBounds(filters)
      const isStaff = admin || officer || user.role === 'INSPECTOR'
      const [cases, contractors, inspectors, officers] = await Promise.all([
        db.defect.findMany({
          where: {
            dataset,
            ...scope,
            ...(isStaff || filters.status
              ? {
                  AND: [
                    {
                      OR: [
                        { reports: { none: {} } },
                        { reports: { some: { status: { in: ['PENDING', 'CONFIRMED'] } } } },
                      ],
                    },
                  ],
                }
              : {}),
            ...(filters.siteId ? { siteId: filters.siteId } : {}),
            ...(filters.category ? { category: filters.category } : {}),
            ...(filters.severity ? { severity: filters.severity } : {}),
            ...(filters.status
              ? filters.status === 'ACTIVE'
                ? { status: { not: 'REPAIRED' } }
                : { status: filters.status }
              : {}),
            ...(isStaff && filters.contractorId ? { contractorId: filters.contractorId } : {}),
            ...(filters.city
              ? { site: { city: { equals: filters.city, mode: 'insensitive' } } }
              : {}),
            ...(fromDate || toDate
              ? {
                  reports: {
                    some: {
                      observedAt: {
                        ...(fromDate ? { gte: fromDate } : {}),
                        ...(toDate ? { lte: toDate } : {}),
                      },
                    },
                  },
                }
              : {}),
          },
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            createdAt: true,
            origin: true,
            category: true,
            severity: true,
            status: true,
            site: { select: siteSelect },
            officer: { select: staff },
            contractor: true,
            reports: {
              orderBy: { observedAt: 'asc' },
              select: {
                id: true,
                description: true,
                observedAt: true,
                status: true,
                origin: true,
                severity: true,
                gpsAccuracy: true,
                direction: true,
                possibleRecurrence: true,
                recurrenceStatus: true,
                linkedRepairId: true,
                duplicateOfId: true,
                reviewedAt: true,
                reviewNotes: true,
                _count: { select: { supports: true } },
                images,
              },
            },
            inspections: {
              orderBy: { scheduledAt: 'desc' },
              select: {
                id: true,
                inspector: { select: staff },
                scheduledAt: true,
                inspectedAt: true,
                intervalDays: true,
                inspectionKind: true,
                notes: true,
                findings: true,
              },
            },
            repairs: {
              orderBy: { completedAt: 'desc' },
              select: {
                id: true,
                origin: true,
                status: true,
                startedAt: true,
                completedAt: true,
                notes: true,
                expenditureInr: true,
                contractRef: true,
                warrantyMonths: true,
                warrantyStartsAt: true,
                warrantyExpiresAt: true,
                contractor: true,
                images,
                documents: {
                  orderBy: { createdAt: 'desc' },
                  select: {
                    id: true,
                    docType: true,
                    fileName: true,
                    mimeType: true,
                    byteSize: true,
                    createdAt: true,
                  },
                },
                verifications: {
                  select: {
                    reviewerId: true,
                    decision: true,
                    citizenOutcome: true,
                    requestedReinspection: true,
                    evidenceImageId: true,
                    notes: true,
                    role: true,
                    createdAt: true,
                  },
                },
              },
            },
          },
        }),
        admin || officer
          ? db.contractor.findMany({
              where: { dataset, ...(!admin && { active: true }) },
              orderBy: { name: 'asc' },
            })
          : [],
        isStaff
          ? db.user.findMany({ where: { dataset, active: true, role: 'INSPECTOR' }, select: staff })
          : [],
        admin
          ? db.user.findMany({
              where: { dataset, active: true, role: 'MUNICIPAL_OFFICER' },
              select: staff,
            })
          : [],
      ])

      const siteIds = [...new Set(cases.map((c) => c.site.id))]
      const prioritiesByDefect = new Map<string, PriorityInfo>()
      const alertsByDefect = new Map<string, RecurrenceAlertItem[]>()
      const warrantyByRepairId = new Map<string, { warrantyReviewRequired: boolean; warrantyNotice: string | null }>()
      const reportsBySite = new Map<
        string,
        { id: string; description: string; observedAt: string; status: string }[]
      >()

      if (siteIds.length) {
        const siteRecords = await db.roadSegment.findMany({
          where: { id: { in: siteIds }, dataset },
          select: {
            ...siteSelect,
            defects: {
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
                images,
                supports: { select: { id: true, notes: true, createdAt: true } },
              },
            },
            repairs: {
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
                images,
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
        const authorizedDefectIds = new Set(cases.map((c) => c.id))
        for (const s of siteRecords) {
          reportsBySite.set(
            s.id,
            s.reports
              .filter((r) => r.status === 'PENDING' || r.status === 'CONFIRMED')
              .map((r) => ({
                id: r.id,
                description: r.description,
                observedAt: r.observedAt.toISOString(),
                status: r.status,
              })),
          )
          const { defects: sd, reports: sr, repairs: srep, ...site } = s
          const mem = analyzeSiteMemory({
            site,
            defects: sd,
            reports: sr,
            repairs: srep,
            inspections: [],
            logs: [],
            thresholds,
            authorizedDefectIds,
          })
          for (const [k, v] of mem.casePriorities) prioritiesByDefect.set(k, v)
          for (const [k, v] of mem.caseAlerts) alertsByDefect.set(k, v)
          for (const cyc of mem.cycles) {
            warrantyByRepairId.set(cyc.repairId, {
              warrantyReviewRequired: Boolean(cyc.warrantyReviewRequired),
              warrantyNotice: cyc.warrantyNotice ?? null,
            })
          }
        }
      }

      let enriched = cases.map((c) => ({
        ...c,
        priority: prioritiesByDefect.get(c.id) ?? null,
        recurrenceAlerts: (alertsByDefect.get(c.id) ?? []).map((alert) =>
          isStaff ? alert : { ...alert, reviewNotes: null },
        ),
        inspections: c.inspections.map((i) =>
          isStaff
            ? i
            : {
                ...i,
                findings: null,
                notes: null,
                inspector: { id: '', name: 'Assigned inspector' },
              },
        ),
        ...(user.role === 'INSPECTOR' ? { siteReports: reportsBySite.get(c.site.id) ?? [] } : {}),
        reports: c.reports.map(({ _count, ...r }) => ({
          ...r,
          reviewNotes: isStaff ? r.reviewNotes : null,
          images: r.images.map(serializeImageSummary),
          supportCount: _count.supports,
        })),
        repairs: c.repairs.map((rep) => ({
          ...rep,
          verifications: rep.verifications.map((v, index) =>
            isStaff || v.reviewerId === user.id
              ? v
              : { ...v, reviewerId: 'review-' + index, notes: '', evidenceImageId: null },
          ),
          images: rep.images.map(serializeImageSummary),
          warrantyReviewRequired: warrantyByRepairId.get(rep.id)?.warrantyReviewRequired ?? false,
          warrantyNotice: warrantyByRepairId.get(rep.id)?.warrantyNotice ?? null,
        })),
      }))

      if (filters.complaintId) {
        const tok = filters.complaintId.replace(/^rw-case-/i, '').toLowerCase()
        enriched = enriched.filter((c) =>
          [c.id, ...c.reports.map((r) => r.id)].some((rid) => {
            const low = rid.toLowerCase()
            return low === tok || low.endsWith(tok) || (tok.length >= 6 && low.startsWith(tok))
          }),
        )
      }

      if (filters.roadId) {
        const tok = filters.roadId.replace(/^rw-(road-)?/i, '').toLowerCase()
        enriched = enriched.filter((c) => {
          const low = c.site.id.toLowerCase()
          return low === tok || low.endsWith(tok) || (tok.length >= 6 && low.startsWith(tok))
        })
      }

      if (filters.landmark) {
        const lm = filters.landmark.toLowerCase()
        enriched = enriched.filter((c) => (c.site.landmark ?? '').toLowerCase().includes(lm))
      }

      if (filters.contractorName) {
        const cn = filters.contractorName.toLowerCase()
        enriched = enriched.filter((c) =>
          [c.contractor?.name ?? '', ...c.repairs.map((r) => r.contractor?.name ?? '')]
            .join(' ')
            .toLowerCase()
            .includes(cn),
        )
      }

      if (filters.repairStatus) {
        enriched = enriched.filter((c) => c.repairs.some((r) => r.status === filters.repairStatus))
      }

      if (filters.q) {
        const qLower = filters.q.toLowerCase()
        const stripped = qLower.replace(/^(rw-case-|rw-road-|rw-)/i, '')
        enriched = enriched.filter((c) =>
          [
            c.id,
            `rw-case-${c.id.slice(-8)}`,
            c.site.id,
            `rw-${c.site.id.slice(-8)}`,
            c.site.road,
            c.site.city,
            c.site.landmark ?? '',
            c.site.direction ?? '',
            c.category,
            c.status,
            c.contractor?.name ?? '',
            ...c.reports.map((r) => r.id + ' ' + r.description),
            ...c.repairs.map((r) => (r.contractRef ?? '') + ' ' + r.status),
          ]
            .join(' ')
            .toLowerCase()
            .includes(qLower) || (stripped.length >= 4 && (c.id.toLowerCase().includes(stripped) || c.site.id.toLowerCase().includes(stripped))),
        )
      }

      if (filters.recurrence && filters.recurrence !== 'ALL') {
        const rf = filters.recurrence
        enriched = enriched.filter((c) => {
          const hasPossible = c.recurrenceAlerts.some((a) => a.status === 'PENDING_REVIEW')
          const hasConfirmed = c.recurrenceAlerts.some((a) => a.status === 'CONFIRMED')
          if (rf === 'POSSIBLE') return hasPossible
          if (rf === 'CONFIRMED') return hasConfirmed
          if (rf === 'ANY') return hasPossible || hasConfirmed
          if (rf === 'NO_RECURRENCE') return !hasPossible && !hasConfirmed
          return (
            c.priority?.band === rf ||
            c.recurrenceAlerts.some((a) => a.priorityBand === rf)
          )
        })
      }

      if (user.role === 'INSPECTOR') {
        enriched.sort((a, b) => comparePriority(a.priority, b.priority))
      }

      res.json({ cases: enriched, contractors, officers, inspectors })
    }),
  )

  app.post(
    '/api/reports',
    protect(['CITIZEN'], async (req, res, user) => {
      const { bytes, details } = await receive(req, res)
      const {
        requestId,
        location,
        description,
        category,
        severity,
        gpsAccuracy,
        submissionMode,
        targetDefectId,
        predictedCategory,
        manualCategoryOverride,
      } = reportSchema.parse(details)
      const where = { requestId, reporterId: user.id, dataset }
      const select = { id: true, defectId: true, siteId: true, possibleRecurrence: true }
      const prior = await db.report.findFirst({ where, select })
      if (prior) {
        res.json(prior)
        return
      }
      const receipt = await storePhoto(bytes, config, db, user.id, (photo) =>
        db.$transaction(
          async (tx) => {
            const origin = 'submitted' as const
            const now = new Date()
            let segment
            let defect

            if (submissionMode === 'additional' && targetDefectId) {
              const existingDefect = await tx.defect.findFirstOrThrow({
                where: { id: targetDefectId, dataset },
                include: { site: true },
              })
              ensure(
                existingDefect.status !== 'REPAIRED',
                409,
                'This complaint has already been repaired. Submit a new report if damage returned.',
              )
              segment = existingDefect.site
              defect = existingDefect
            } else {
              segment =
                'siteId' in location
                  ? await tx.roadSegment.findFirstOrThrow({ where: { dataset, id: location.siteId } })
                  : await tx.roadSegment.create({
                      data: {
                        city: location.city,
                        road: location.road,
                        landmark: location.landmark || null,
                        direction: location.direction || null,
                        latitude: location.latitude,
                        longitude: location.longitude,
                        origin,
                        dataset,
                      },
                    })
              const officer =
                (await tx.user.findFirst({
                  where: { role: 'MUNICIPAL_OFFICER', dataset, active: true, city: segment.city },
                  orderBy: { id: 'asc' },
                })) ??
                (await tx.user.findFirst({
                  where: { role: 'MUNICIPAL_OFFICER', dataset, active: true },
                  orderBy: { id: 'asc' },
                }))
              defect = await tx.defect.create({
                data: {
                  siteId: segment.id,
                  category,
                  severity: severity ?? 'MEDIUM',
                  dataset,
                  origin,
                  officerId: officer?.id,
                },
              })
            }

            const priorApprovedRepairs = sortApprovedRepairs(
              await tx.repair.findMany({
                where: { siteId: segment.id, dataset, status: 'APPROVED' },
                select: { id: true, completedAt: true, createdAt: true },
              }),
            )
            const applicable = findApplicableRepair(priorApprovedRepairs, now)
            const isAdditionalOnExisting = submissionMode === 'additional' && Boolean(targetDefectId)
            const possibleRecurrence = Boolean(applicable && !isAdditionalOnExisting)

            const finalPredictedCategory = predictedCategory ?? photo.predictedCategory ?? null
            const report = await tx.report.create({
              data: {
                ...where,
                siteId: segment.id,
                defectId: defect.id,
                description,
                severity: severity ?? null,
                gpsAccuracy: gpsAccuracy ?? null,
                direction: ('direction' in location ? location.direction : undefined) || segment.direction || null,
                origin,
                observedAt: now,
                photoKey: photo.storageKey,
                predictedCategory: finalPredictedCategory,
                manualCategoryOverride: Boolean(
                  manualCategoryOverride ??
                    (finalPredictedCategory ? finalPredictedCategory !== category : false),
                ),
                possibleRecurrence,
                recurrenceStatus: possibleRecurrence ? 'PENDING_REVIEW' : 'NONE',
                linkedRepairId: possibleRecurrence ? applicable!.repair.id : null,
              },
              select,
            })

            await tx.image.create({ data: { ...photo, reportId: report.id } })

            if (isAdditionalOnExisting) {
              await tx.defect.update({ where: { id: defect.id }, data: { updatedAt: now } })
              await log(
                tx,
                user.id,
                defect.id,
                'ADD_EVIDENCE',
                'Additional evidence added on ' + segment.road,
                [user.id, defect.officerId],
                description,
                report.id,
              )
            } else {
              await log(tx, user.id, defect.id, 'REPORT', 'New complaint on ' + segment.road, [
                user.id,
                defect.officerId,
              ])
            }

            if (possibleRecurrence && applicable) {
              const interval = computeInterval(applicable.repair.completedAt, now)
              const band = interval ? classifyPriorityBand(interval.elapsedDays, thresholds) : null
              const inspectors = await tx.user.findMany({
                where: { dataset, role: 'INSPECTOR', active: true },
                select: { id: true },
              })
              await log(
                tx,
                user.id,
                defect.id,
                'POSSIBLE_RECURRENCE',
                `Possible ${band?.label.toLowerCase() ?? 'recurrence'} reported on ${segment.road} (${interval?.label ?? 'after repair'})`,
                inspectors.map((i) => i.id),
                undefined,
                report.id,
              )
            }

            return report
          },
          { isolationLevel: 'Serializable' },
        ),
      ).catch(async (err) => {
        if (err.code === 'P2002') {
          const existing = await db.report.findFirst({ where, select })
          if (existing) return existing
        }
        throw err
      })
      res.status(201).json(receipt)
    }),
  )

  app.post(
    '/api/reports/:id/support',
    protect(['CITIZEN'], async (req, res, user) => {
      const reportId = z.uuid().parse(req.params.id)
      const { notes } = supportReportSchema.parse(req.body ?? {})
      const support = await db.$transaction(
        async (tx) => {
          const target = await tx.report.findFirstOrThrow({
            where: { id: reportId, dataset },
            include: {
              site: { select: { road: true } },
              defect: { select: { id: true, officerId: true, status: true } },
            },
          })
          ensure(target.reporterId !== user.id, 409, 'You already reported this damage. Add evidence instead.')
          ensure(
            target.status === 'PENDING' || target.status === 'CONFIRMED',
            409,
            'Only active complaints can be supported.',
          )
          const existing = await tx.reportSupport.findUnique({
            where: { reportId_userId: { reportId, userId: user.id } },
          })
          if (existing) {
            throw new Problem(409, 'You have already supported this report.')
          }
          const created = await tx.reportSupport.create({
            data: {
              id: randomUUID(),
              dataset,
              reportId,
              userId: user.id,
              notes: notes || null,
            },
          })
          if (target.defect) {
            await log(
              tx,
              user.id,
              target.defect.id,
              'SUPPORT_REPORT',
              'Citizen supported complaint on ' + target.site.road,
              [target.defect.officerId],
              notes || undefined,
              reportId,
            )
          }
          const supportCount = await tx.reportSupport.count({ where: { reportId, dataset } })
          return {
            id: created.id,
            reportId,
            defectId: target.defectId,
            siteId: target.siteId,
            supportCount,
          }
        },
        { isolationLevel: 'Serializable' },
      )
      res.status(201).json(support)
    }),
  )

  app.post(
    '/api/reports/:id/review',
    protect(['INSPECTOR'], async (req, res, user) => {
      const reportId = z.uuid().parse(req.params.id)
      const { outcome, notes, duplicateOfId } = reportReviewSchema.parse(req.body)
      const result = await db.$transaction(
        async (tx) => {
          const target = await tx.report.findFirstOrThrow({
            where: { id: reportId, dataset },
            include: { site: { select: { road: true } } },
          })
          ensure(target.reviewedAt === null, 409, 'This observation has already been reviewed.')

          const now = new Date()
          let nextStatus = target.status
          let nextRecurrence = target.recurrenceStatus
          let nextPossible = target.possibleRecurrence
          let nextLinkedRepairId = target.linkedRepairId
          let nextDuplicateOfId: string | null = null
          let logAction = 'INSPECTOR_REVIEW'
          let logMessage = 'Observation reviewed on ' + target.site.road
          let warrantyTriggeredContract: string | null = null
          let warrantyTriggered = false

          if (outcome === 'CONFIRM_RECURRENCE') {
            const approvedRepairs = sortApprovedRepairs(
              await tx.repair.findMany({
                where: { siteId: target.siteId, dataset, status: 'APPROVED' },
                select: {
                  id: true,
                  completedAt: true,
                  createdAt: true,
                  warrantyStartsAt: true,
                  warrantyExpiresAt: true,
                  contractRef: true,
                },
              }),
            )
            const applicable = findApplicableRepair(approvedRepairs, target.observedAt)
            ensure(
              applicable,
              409,
              'No prior approved repair exists before this observation date.',
            )
            const interval = computeInterval(applicable.repair.completedAt, target.observedAt)
            nextStatus = 'CONFIRMED'
            nextRecurrence = 'CONFIRMED'
            nextPossible = true
            nextLinkedRepairId = applicable.repair.id
            logAction = 'CONFIRM_RECURRENCE'
            logMessage = `Recurring damage confirmed on ${target.site.road} (${interval?.label ?? 'after repair'}, Cycle #${applicable.cycleNumber})`
            if (
              inWarrantyWindow(applicable.repair, target.observedAt)
            ) {
              warrantyTriggered = true
              warrantyTriggeredContract = applicable.repair.contractRef ?? null
            }
          } else if (outcome === 'CONFIRM_DAMAGE') {
            nextStatus = 'CONFIRMED'
            nextRecurrence = 'NONE'
            nextPossible = false
            nextLinkedRepairId = null
            logAction = 'CONFIRM_DAMAGE'
            logMessage = 'Damage observation confirmed on ' + target.site.road
          } else if (outcome === 'MARK_DUPLICATE') {
            ensure(duplicateOfId && duplicateOfId !== reportId, 400, 'Choose another report as original.')
            const original = await tx.report.findFirst({
              where: { id: duplicateOfId, dataset, siteId: target.siteId },
              select: { id: true, status: true },
            })
            ensure(
              original && original.status !== 'DUPLICATE' && original.status !== 'REJECTED',
              409,
              'Choose an active original report on this road segment.',
            )
            nextStatus = 'DUPLICATE'
            nextRecurrence = 'NONE'
            nextPossible = false
            nextLinkedRepairId = null
            nextDuplicateOfId = original.id
            logAction = 'MARK_DUPLICATE'
            logMessage = 'Duplicate observation linked on ' + target.site.road
          } else if (outcome === 'MARK_UNRELATED') {
            nextStatus = 'CONFIRMED'
            nextRecurrence = 'UNRELATED'
            nextPossible = false
            nextLinkedRepairId = null
            logAction = 'MARK_UNRELATED'
            logMessage = 'Observation classified as unrelated defect on ' + target.site.road
          } else {
            nextStatus = 'REJECTED'
            nextRecurrence = 'REJECTED'
            nextPossible = false
            nextLinkedRepairId = null
            logAction = 'REJECT_REPORT'
            logMessage = 'Observation rejected on ' + target.site.road
          }

          const claim = await tx.report.updateMany({
            where: { id: reportId, dataset, reviewedAt: null },
            data: {
              status: nextStatus,
              recurrenceStatus: nextRecurrence,
              possibleRecurrence: nextPossible,
              linkedRepairId: nextLinkedRepairId,
              duplicateOfId: nextDuplicateOfId,
              reviewedById: user.id,
              reviewedAt: now,
              reviewNotes: notes,
            },
          })
          ensure(claim.count === 1, 409, 'This observation has already been reviewed.')

          const defect = target.defectId
            ? await tx.defect.findFirst({
                where: { id: target.defectId, dataset },
                select: { id: true, officerId: true },
              })
            : null
          if (defect) {
            await log(
              tx,
              user.id,
              defect.id,
              logAction,
              logMessage,
              [target.reporterId, defect.officerId],
              notes,
              reportId,
            )
            if (warrantyTriggered) {
              for (const uid of [...new Set([defect.officerId, user.id].filter((x): x is string => Boolean(x)))]) {
                await tx.notification.create({
                  data: {
                    dataset,
                    userId: uid,
                    defectId: defect.id,
                    category: 'WARRANTY_REVIEW',
                    actionUrl: '/accountability',
                    message: `Potential warranty review required on ${target.site.road}${warrantyTriggeredContract ? ` (Contract ${warrantyTriggeredContract})` : ''}`,
                  },
                })
              }
            }
          }

          return {
            id: reportId,
            status: nextStatus,
            recurrenceStatus: nextRecurrence,
            linkedRepairId: nextLinkedRepairId,
            duplicateOfId: nextDuplicateOfId,
            reviewedAt: now.toISOString(),
          }
        },
        { isolationLevel: 'Serializable' },
      )
      res.json(result)
    }),
  )

  app.post(
    '/api/cases/:id/repairs',
    protect(['MUNICIPAL_OFFICER'], async (req, res, user) => {
      const id = z.uuid().parse(req.params.id)
      const { bytes, details } = await receive(req, res)
      const { notes, expenditureInr, contractRef, warrantyMonths } = z
        .strictObject({
          notes: note,
          expenditureInr: z.coerce.number().int().min(0).max(100000000).nullable().optional(),
          contractRef: z.string().trim().max(120).nullable().optional(),
          warrantyMonths: z.coerce.number().int().min(0).max(120).nullable().optional(),
        })
        .parse(details)
      const repair = await storePhoto(bytes, config, db, user.id, (photo) =>
        db.$transaction(
          async (tx) => {
            const item = await caseDetails(tx, id, user.id)
            const contractor =
              item.contractorId &&
              (await tx.contractor.findFirst({
                where: { id: item.contractorId, dataset, active: true },
                select: { id: true },
              }))
            ensure(
              contractor && ['ASSIGNED', 'IN_PROGRESS', 'REWORK'].includes(item.status),
              409,
              'Assign an active contractor before submitting evidence.',
            )
            const lastRepair = await tx.repair.findFirst({
              where: { defectId: id, dataset },
              orderBy: { createdAt: 'desc' },
              select: { createdAt: true },
            })
            const startedLog = await tx.activityLog.findFirst({
              where: {
                defectId: id,
                dataset,
                action: 'REPAIR_STARTED',
                ...(lastRepair ? { createdAt: { gt: lastRepair.createdAt } } : {}),
              },
              orderBy: { createdAt: 'asc' },
              select: { createdAt: true },
            })
            const completedAt = new Date()
            const hasWarranty = warrantyMonths != null && warrantyMonths > 0
            const row = await tx.repair.create({
              data: {
                siteId: item.siteId,
                dataset,
                origin: 'submitted',
                defectId: id,
                officerId: user.id,
                contractorId: contractor.id,
                notes,
                expenditureInr: expenditureInr ?? null,
                contractRef: contractRef || null,
                warrantyMonths: warrantyMonths ?? null,
                warrantyStartsAt: hasWarranty ? completedAt : null,
                warrantyExpiresAt: hasWarranty ? addWarrantyMonths(completedAt, warrantyMonths!) : null,
                startedAt: startedLog?.createdAt ?? null,
                completedAt,
                photoKey: photo.storageKey,
              },
              select: { id: true },
            })
            await tx.image.create({ data: { ...photo, repairId: row.id } })
            await tx.defect.update({ where: { id }, data: { status: 'AWAITING_REVIEW' } })
            await log(
              tx,
              user.id,
              id,
              'CLAIM',
              'Repair awaiting review on ' + item.site.road,
              item.owners,
            )
            return row
          },
          { isolationLevel: 'Serializable' },
        ),
      )
      res.status(201).json(repair)
    }),
  )

  app.post(
    '/api/cases/:id/actions',
    protect([], async (req, res, user) => {
      const id = z.uuid().parse(req.params.id)
      const input = commands.parse(req.body)
      ensure(
        permissions[input.action].includes(user.role),
        403,
        'Your role cannot perform this action.',
      )
      await db.$transaction(
        async (tx) => {
          const item = await caseDetails(tx, id)
          if (user.role === 'MUNICIPAL_OFFICER')
            ensure(
              item.officerId === user.id,
              403,
              'This complaint is assigned to another officer.',
            )
          const { owners } = item
          const road = item.site.road
          switch (input.action) {
            case 'officer': {
              const { officerId } = input
              await tx.user.findFirstOrThrow({
                where: { id: officerId, dataset, active: true, role: 'MUNICIPAL_OFFICER' },
              })
              await tx.defect.update({ where: { id }, data: { officerId } })
              await log(tx, user.id, id, 'ASSIGN_OFFICER', 'Complaint assigned on ' + road, [
                officerId,
              ])
              break
            }
            case 'severity': {
              await tx.defect.update({ where: { id }, data: { severity: input.severity } })
              await log(
                tx,
                user.id,
                id,
                'UPDATE_SEVERITY',
                'Damage severity updated on ' + road,
                owners,
                input.severity,
              )
              break
            }
            case 'review': {
              await log(
                tx,
                user.id,
                id,
                'OFFICER_REVIEW',
                'Officer reviewed complaint on ' + road,
                owners,
                input.notes,
              )
              break
            }
            case 'contractor': {
              ensure(
                !['REPAIRED', 'AWAITING_REVIEW'].includes(item.status),
                409,
                'This complaint is already submitted or completed.',
              )
              const { contractorId } = input
              const firm = await tx.contractor.findFirstOrThrow({
                where: { id: contractorId, dataset, active: true },
              })
              await tx.defect.update({ where: { id }, data: { contractorId, status: 'ASSIGNED' } })
              await tx.report.updateMany({
                where: {
                  dataset,
                  defectId: id,
                  status: 'PENDING',
                  recurrenceStatus: { not: 'PENDING_REVIEW' },
                },
                data: { status: 'CONFIRMED' },
              })
              await log(
                tx,
                user.id,
                id,
                'ASSIGN_CONTRACTOR',
                'Contractor assigned on ' + road,
                owners,
                firm.name,
              )
              break
            }
            case 'start_repair': {
              ensure(
                item.contractorId && ['ASSIGNED', 'REWORK'].includes(item.status),
                409,
                'Assign a contractor before marking repair work started.',
              )
              await tx.defect.update({ where: { id }, data: { status: 'IN_PROGRESS' } })
              await log(
                tx,
                user.id,
                id,
                'REPAIR_STARTED',
                'Repair work started on ' + road,
                owners,
                input.notes || undefined,
              )
              break
            }
            case 'schedule': {
              const { inspectorId, presetDays, notes: scheduleNotes } = input
              const nowMs = Date.now()
              let scheduledAt: Date
              let intervalDays: number | null = null
              let inspectionKind = input.inspectionKind || 'CUSTOM'
              if (presetDays && presetDays !== 'CUSTOM') {
                intervalDays = Number(presetDays)
                scheduledAt = new Date(nowMs + intervalDays * MS_PER_DAY)
                inspectionKind = `FOLLOW_UP_${intervalDays}D`
              } else {
                ensure(Boolean(input.scheduledAt), 400, 'Select an inspection time or follow-up interval.')
                scheduledAt = new Date(input.scheduledAt!)
                ensure(scheduledAt.getTime() > nowMs, 400, 'Choose a future inspection time.')
              }
              await tx.user.findFirstOrThrow({
                where: { id: inspectorId, dataset, role: 'INSPECTOR', active: true },
              })
              await tx.inspection.create({
                data: {
                  defectId: id,
                  dataset,
                  scheduledAt,
                  inspectorId,
                  intervalDays,
                  inspectionKind,
                  notes: scheduleNotes || null,
                },
              })
              await log(
                tx,
                user.id,
                id,
                'SCHEDULE',
                `${intervalDays ? `${intervalDays}-day follow-up inspection` : 'Inspection'} scheduled on ${road}`,
                [inspectorId, ...owners],
              )
              break
            }
            case 'inspect': {
              await tx.inspection.update({
                where: {
                  id: input.inspectionId,
                  dataset,
                  defectId: id,
                  inspectorId: user.id,
                  inspectedAt: null,
                },
                data: { findings: input.findings, inspectedAt: new Date() },
              })
              await log(tx, user.id, id, 'INSPECT', 'Inspection recorded on ' + road, [
                item.officerId,
                ...owners,
              ])
              break
            }
            case 'verify': {
              const { repairId, decision, notes } = input
              const claim = await tx.repair.findFirstOrThrow({
                where: { id: repairId, dataset, defectId: id },
              })
              if (user.role === 'INSPECTOR') {
                ensure(
                  item.status === 'AWAITING_REVIEW' && claim.status === 'SUBMITTED',
                  409,
                  'This claim is no longer pending.',
                )
                ensure(claim.officerId !== user.id, 403, 'You cannot approve your own evidence.')
                await tx.repair.update({
                  where: { id: repairId, status: 'SUBMITTED' },
                  data: { status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED' },
                })
                await tx.defect.update({
                  where: { id },
                  data: { status: decision === 'APPROVE' ? 'REPAIRED' : 'REWORK' },
                })
              } else {
                ensure(
                  owners.includes(user.id),
                  403,
                  'Only the reporting citizen can give feedback.',
                )
                ensure(claim.status === 'APPROVED', 409, 'Wait for inspector approval first.')
              }
              await tx.verification.create({
                data: { repairId, dataset, reviewerId: user.id, role: user.role, decision, notes },
              })
              await log(
                tx,
                user.id,
                id,
                user.role + '_' + decision,
                (user.role === 'INSPECTOR' ? 'Inspector decision' : 'Citizen feedback') +
                  ' recorded on ' +
                  road,
                [item.officerId, ...owners],
              )
            }
          }
        },
        { isolationLevel: 'Serializable' },
      )
      res.status(204).end()
    }),
  )
}
