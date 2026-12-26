import {
  roleNames,
  sharedFilterSchema,
  type PriorityInfo,
  type Role,
  type Severity,
  type SharedFilters,
  type WorkStatus,
} from '@roadwatch/contracts'
import type { Config } from './config.js'
import type { PrismaClient } from './generated/client.js'
import { analyzeSiteMemory, comparePriority, thresholdsFromConfig } from './recurrence.js'
import {
  computeInspectionRisk,
  computeRoadHealthBreakdown,
  healthWeightsFromConfig,
} from './health-risk.js'

const images = { select: { id: true } }

const severityWeight: Record<Severity, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
}

const istMonthDay = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Kolkata',
})

const istMonthLabel = new Intl.DateTimeFormat('en-IN', {
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
})

export function parseSharedFilters(query: unknown): SharedFilters {
  const raw = typeof query === 'object' && query !== null ? (query as Record<string, unknown>) : {}
  const cleaned: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' && v.trim() !== '') cleaned[k] = v.trim()
  }
  const parsed = sharedFilterSchema.safeParse(cleaned)
  return parsed.success ? parsed.data : {}
}

export function dateBounds(filters: SharedFilters) {
  let { from, to } = filters
  if (from && to && from > to) [from, to] = [to, from]
  const fromDate = from ? new Date(from + 'T00:00:00.000+05:30') : null
  const toDate = to ? new Date(to + 'T23:59:59.999+05:30') : null
  return { fromDate, toDate }
}

export function computeMedian(values: number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const raw = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
  return Math.round(raw * 10) / 10
}

export function highestSeverity(list: Severity[]): Severity {
  if (!list.length) return 'LOW'
  return [...list].sort((a, b) => severityWeight[b] - severityWeight[a])[0]
}

function actionTitle(action: string, details: string | null) {
  switch (action) {
    case 'REPORT':
      return 'New damage complaint submitted'
    case 'ADD_EVIDENCE':
      return 'Additional citizen evidence attached'
    case 'SUPPORT_REPORT':
      return 'Citizen supported existing report'
    case 'POSSIBLE_RECURRENCE':
      return 'Possible recurrence flagged'
    case 'CONFIRM_RECURRENCE':
      return 'Inspector confirmed recurring damage'
    case 'CONFIRM_DAMAGE':
      return 'Inspector confirmed damage observation'
    case 'MARK_DUPLICATE':
      return 'Observation linked as duplicate'
    case 'MARK_UNRELATED':
      return 'Classified as unrelated nearby defect'
    case 'REJECT_REPORT':
      return 'Observation rejected'
    case 'ASSIGN_OFFICER':
      return 'Municipal officer assigned'
    case 'OFFICER_REVIEW':
      return 'Officer review recorded'
    case 'ASSIGN_CONTRACTOR':
      return details ? `Contractor assigned · ${details}` : 'Contractor assigned'
    case 'REPAIR_STARTED':
      return 'Repair work started'
    case 'CLAIM':
      return 'Repair completion evidence submitted'
    case 'SCHEDULE':
      return 'Site inspection scheduled'
    case 'INSPECT':
      return 'Site inspection findings recorded'
    case 'INSPECTOR_APPROVE':
      return 'Inspector approved repair claim'
    case 'INSPECTOR_REJECT':
      return 'Inspector requested rework'
    case 'CITIZEN_APPROVE':
      return 'Citizen confirmed visible repair'
    case 'CITIZEN_REJECT':
      return 'Citizen reported remaining damage'
    case 'UPDATE_SEVERITY':
      return details ? `Severity updated · ${details}` : 'Defect severity updated'
    default:
      return action
  }
}

export async function loadFilteredWorkspace(
  db: PrismaClient,
  config: Config,
  rawFilters: SharedFilters,
  isStaff: boolean,
) {
  const dataset = config.DATASET
  const publicWhere = dataset === 'live' ? { dataset, origin: 'submitted' as const } : { dataset }
  const thresholds = thresholdsFromConfig(config)
  const filters: SharedFilters = {
    ...rawFilters,
    ...(isStaff ? {} : { contractorId: undefined }),
  }
  const { fromDate, toDate } = dateBounds(filters)

  const [segments, staffContractors] = await Promise.all([
    db.roadSegment.findMany({
      where: publicWhere,
      orderBy: { road: 'asc' },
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
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            origin: true,
            category: true,
            severity: true,
            status: true,
            contractorId: true,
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
                inspector: { select: { name: true } },
              },
            },
            logs: {
              orderBy: { createdAt: 'desc' },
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
            supports: { select: { id: true, userId: true, notes: true, createdAt: true } },
          },
        },
        repairs: {
          where: publicWhere,
          orderBy: { completedAt: 'asc' },
          select: {
            id: true,
            origin: true,
            siteId: true,
            defectId: true,
            contractorId: true,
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
    }),
    isStaff
      ? db.contractor.findMany({
          where: { dataset, active: true },
          orderBy: { name: 'asc' },
          select: { id: true, name: true, city: true },
        })
      : Promise.resolve([]),
  ])

  const allCities = [...new Set(segments.map((s) => s.city))].sort()
  const qLower = filters.q?.toLowerCase()
  const hasDefectFilter = Boolean(
    filters.category || filters.severity || filters.status || filters.contractorId,
  )
  const hasDateFilter = Boolean(fromDate || toDate)
  const hasRecurrenceFilter = Boolean(filters.recurrence && filters.recurrence !== 'ALL')

  const inDateRange = (d: Date) =>
    (!fromDate || d.getTime() >= fromDate.getTime()) && (!toDate || d.getTime() <= toDate.getTime())

  const siteEntries: {
    sitePayload: Record<string, unknown>
    city: string
    matchingReports: typeof segments[number]['reports']
    matchingDefects: typeof segments[number]['defects']
    matchingRepairs: typeof segments[number]['repairs']
    matchingInspections: {
      id: string
      defectId: string
      scheduledAt: Date
      inspectedAt: Date | null
      findings: string | null
      inspector: { name: string }
    }[]
    matchingCycles: ReturnType<typeof analyzeSiteMemory>['cycles']
    priority: PriorityInfo | null
    healthBreakdown: ReturnType<typeof computeRoadHealthBreakdown>
    inspectionRisk: ReturnType<typeof computeInspectionRisk>
    recordedExpenditureInr: number
    severity: Severity
    confirmedRecurrences: number
    pendingRecurrences: number
    logs: {
      id: string
      defectId: string | null
      action: string
      details: string | null
      createdAt: Date
      role: Role
      road: string
      city: string
      siteId: string
      origin: 'seeded' | 'submitted'
    }[]
  }[] = []

  for (const seg of segments) {
    if (filters.siteId && seg.id !== filters.siteId) continue
    if (filters.city && seg.city.toLowerCase() !== filters.city.toLowerCase()) continue
    if (
      qLower &&
      ![seg.road, seg.city, seg.landmark ?? '', seg.direction ?? '']
        .join(' ')
        .toLowerCase()
        .includes(qLower)
    ) {
      continue
    }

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
      authorizedDefectIds: new Set(),
    })

    // Filter defects & reports cleanly.
    const matchingReports = reports.filter((r) => {
      if (!inDateRange(r.observedAt)) return false
      if (r.defectId) {
        const d = defects.find((x) => x.id === r.defectId)
        if (d) {
          if (filters.category && d.category !== filters.category) return false
          if (filters.severity && d.severity !== filters.severity) return false
          if (
            filters.status &&
            (filters.status === 'ACTIVE' ? d.status === 'REPAIRED' : d.status !== filters.status)
          )
            return false
          if (
            filters.contractorId &&
            d.contractorId !== filters.contractorId &&
            !repairs.some((rep) => rep.defectId === d.id && rep.contractorId === filters.contractorId)
          )
            return false
        }
      } else if (hasDefectFilter) {
        return false
      }
      return true
    })

    const matchingDefectIdsFromReports = new Set(
      matchingReports.map((r) => r.defectId).filter((id): id is string => Boolean(id)),
    )

    const matchingDefects = defects.filter((d) => {
      if (filters.category && d.category !== filters.category) return false
      if (filters.severity && d.severity !== filters.severity) return false
      if (
        filters.status &&
        (filters.status === 'ACTIVE' ? d.status === 'REPAIRED' : d.status !== filters.status)
      )
        return false
      if (
        filters.contractorId &&
        d.contractorId !== filters.contractorId &&
        !repairs.some((rep) => rep.defectId === d.id && rep.contractorId === filters.contractorId)
      )
        return false
      if (hasDateFilter && !matchingDefectIdsFromReports.has(d.id)) return false
      return true
    })

    const matchingDefectIdSet = new Set(matchingDefects.map((d) => d.id))
    const matchingRepairs = repairs.filter((rep) => {
      if (!inDateRange(rep.completedAt)) return false
      if (filters.contractorId && rep.contractorId !== filters.contractorId) return false
      if (
        (filters.category || filters.severity || filters.status) &&
        (!rep.defectId || !matchingDefectIdSet.has(rep.defectId))
      ) {
        return false
      }
      return true
    })

    const matchingCycles = mem.cycles.filter((c) => {
      const rep = repairs.find((r) => r.id === c.repairId)
      if (!rep) return false
      if (filters.contractorId && rep.contractorId !== filters.contractorId) return false
      if (hasDateFilter && !inDateRange(rep.completedAt) && (!c.firstObservedAt || !inDateRange(new Date(c.firstObservedAt)))) {
        return false
      }
      if (
        (filters.category || filters.severity || filters.status) &&
        (!rep.defectId || !matchingDefectIdSet.has(rep.defectId))
      ) {
        return false
      }
      return true
    })

    const pendingRecurrencesInScope = matchingReports.filter(
      (r) => r.recurrenceStatus === 'PENDING_REVIEW' && r.status !== 'DUPLICATE' && r.status !== 'REJECTED',
    ).length
    const confirmedRecurrencesInScope = matchingCycles.reduce((s, c) => s + c.recurrenceCount, 0)

    if (hasRecurrenceFilter) {
      const rf = filters.recurrence!
      if (rf === 'POSSIBLE' && pendingRecurrencesInScope === 0) continue
      if (rf === 'CONFIRMED' && confirmedRecurrencesInScope === 0) continue
      if (rf === 'ANY' && pendingRecurrencesInScope === 0 && confirmedRecurrencesInScope === 0) continue
      if (rf === 'NO_RECURRENCE' && (pendingRecurrencesInScope > 0 || confirmedRecurrencesInScope > 0))
        continue
      if (['VERY_EARLY', 'EARLY', 'MODERATE', 'LONG_TERM'].includes(rf)) {
        const hasBand =
          mem.summary.priority?.band === rf ||
          matchingCycles.some((c) => c.priorityBand === rf)
        if (!hasBand) continue
      }
    }

    if (
      (hasDefectFilter || hasDateFilter) &&
      matchingDefects.length === 0 &&
      matchingReports.length === 0 &&
      matchingRepairs.length === 0
    ) {
      continue
    }

    const activeDefects = matchingDefects.filter((d) => {
      const linked = reports.filter((r) => r.defectId === d.id)
      const isUnique =
        !linked.length || linked.some((r) => r.status === 'PENDING' || r.status === 'CONFIRMED')
      return isUnique && d.status !== 'REPAIRED'
    })
    const uniqueDefects = matchingDefects.filter((d) => {
      const linked = reports.filter((r) => r.defectId === d.id)
      return !linked.length || linked.some((r) => r.status === 'PENDING' || r.status === 'CONFIRMED')
    })

    const siteSeverity = activeDefects.length
      ? highestSeverity(activeDefects.map((d) => d.severity))
      : highestSeverity(uniqueDefects.map((d) => d.severity))

    const approvedInScope = matchingRepairs.filter((r) => r.status === 'APPROVED')
    const cycleDurations = matchingCycles
      .filter((c) => c.recurrenceCount === 1 && c.elapsedDays !== null)
      .map((c) => c.elapsedDays!)
    const earlyConfirmedCount = matchingCycles.filter(
      (c) => c.recurrenceCount === 1 && c.elapsedDays !== null && c.elapsedDays <= thresholds.veryEarlyDays,
    ).length
    const matchingInspections = inspections.filter(
      (ins) =>
        matchingDefectIdSet.has(ins.defectId) ||
        (!hasDefectFilter && !hasDateFilter && inDateRange(ins.scheduledAt)),
    )
    const pendingInspections = matchingInspections.filter((i) => i.inspectedAt === null).length
    if (filters.inspection === 'PENDING' && !pendingInspections) continue
    const nowRef = new Date()
    const overdueInspectionsCount = matchingInspections.filter(
      (i) => i.inspectedAt === null && i.scheduledAt.getTime() < nowRef.getTime(),
    ).length

    const healthBreakdown = computeRoadHealthBreakdown({
      now: nowRef,
      weights: healthWeightsFromConfig(config),
      defects: matchingDefects,
      reports: matchingReports,
      repairs: matchingRepairs,
      inspections: matchingInspections,
      confirmedRecurrences: confirmedRecurrencesInScope,
      pendingRecurrences: pendingRecurrencesInScope,
      earlyConfirmedRecurrences: earlyConfirmedCount,
    })

    const inspectionRisk = computeInspectionRisk({
      now: nowRef,
      openDefects: activeDefects,
      reports: matchingReports.map((r) => ({
        id: r.id,
        defectId: r.defectId,
        status: r.status,
        observedAt: r.observedAt,
        reporterId: r.reporterId,
        supporterIds: r.supports.map((s) => s.userId),
      })),
      approvedRepairs: approvedInScope,
      overdueInspections: overdueInspectionsCount,
      confirmedRecurrences: confirmedRecurrencesInScope,
      pendingRecurrences: pendingRecurrencesInScope,
      pendingIntervalDays:
        mem.summary.priority && mem.summary.priority.band !== 'BASELINE'
          ? mem.summary.priority.elapsedDays
          : null,
    })

    const enrichedPriority: PriorityInfo | null = mem.summary.priority
      ? {
          ...mem.summary.priority,
          riskScore: inspectionRisk.score,
          riskLevel: inspectionRisk.level,
          riskFactors: inspectionRisk.factors,
          methodologyNote: inspectionRisk.methodologyNote,
        }
      : inspectionRisk.score > 0
        ? {
            band: 'BASELINE',
            label: `${inspectionRisk.level} inspection risk`,
            rank: inspectionRisk.level === 'CRITICAL' ? 1 : inspectionRisk.level === 'HIGH' ? 2 : 3,
            reason: inspectionRisk.summary,
            elapsedDays: null,
            elapsedHours: null,
            priorConfirmedRecurrences: confirmedRecurrencesInScope,
            riskScore: inspectionRisk.score,
            riskLevel: inspectionRisk.level,
            riskFactors: inspectionRisk.factors,
            methodologyNote: inspectionRisk.methodologyNote,
          }
        : null

    const recordedExpenditureInr = matchingRepairs.reduce(
      (sum, r) => sum + (r.expenditureInr ?? 0),
      0,
    )

    const contractorIds = isStaff
      ? [
          ...new Set([
            ...matchingDefects.map((d) => d.contractorId).filter((id): id is string => Boolean(id)),
            ...matchingRepairs.map((r) => r.contractorId).filter((id): id is string => Boolean(id)),
          ]),
        ]
      : undefined

    const sitePayload = {
      ...site,
      severity: siteSeverity,
      categories: [...new Set(uniqueDefects.map((d) => d.category))],
      workStatuses: [...new Set(uniqueDefects.map((d) => d.status as WorkStatus))],
      totalReports: matchingReports.length,
      uniqueDefects: uniqueDefects.length,
      openDefects: activeDefects.length,
      approvedRepairs: approvedInScope.length,
      confirmedRecurrences: confirmedRecurrencesInScope,
      pendingRecurrences: pendingRecurrencesInScope,
      pendingInspections,
      latestObservedAt: matchingReports.length
        ? matchingReports[matchingReports.length - 1].observedAt.toISOString()
        : null,
      latestRepairAt: approvedInScope.length
        ? approvedInScope[approvedInScope.length - 1].completedAt.toISOString()
        : null,
      medianDurabilityDays: computeMedian(cycleDurations),
      priority: enrichedPriority,
      currentCondition: mem.summary.currentCondition,
      healthScore: healthBreakdown.score,
      healthLabel: healthBreakdown.label,
      healthBreakdown,
      inspectionRisk,
      recordedExpenditureInr,
      ...(contractorIds ? { contractorIds } : {}),
    }

    const mappedLogs = logs
      .filter(
        (l) =>
          inDateRange(l.createdAt) &&
          (!hasDefectFilter || (l.defectId && matchingDefectIdSet.has(l.defectId))),
      )
      .map((l) => ({
        id: l.id,
        defectId: l.defectId,
        action: l.action,
        details: l.details,
        createdAt: l.createdAt,
        role: l.actorRole,
        road: site.road,
        city: site.city,
        siteId: site.id,
        origin: site.origin,
      }))

    siteEntries.push({
      sitePayload,
      city: site.city,
      matchingReports,
      matchingDefects: uniqueDefects,
      matchingRepairs,
      matchingInspections,
      matchingCycles,
      priority: enrichedPriority,
      healthBreakdown,
      inspectionRisk,
      recordedExpenditureInr,
      severity: siteSeverity,
      confirmedRecurrences: confirmedRecurrencesInScope,
      pendingRecurrences: pendingRecurrencesInScope,
      logs: mappedLogs,
    })
  }

  const allRoadsList = [...new Map(segments.map((s) => [s.id, { id: s.id, road: s.road, city: s.city }])).values()]

  return {
    dataset,
    allCities,
    allRoads: allRoadsList,
    contractors: isStaff ? staffContractors : undefined,
    siteEntries,
  }
}

export async function buildSitesPayload(
  db: PrismaClient,
  config: Config,
  rawFilters: SharedFilters,
  isStaff: boolean,
) {
  const data = await loadFilteredWorkspace(db, config, rawFilters, isStaff)
  return {
    dataset: data.dataset,
    sites: data.siteEntries.map((e) => e.sitePayload),
    cities: data.allCities,
    roadOptions: data.allRoads,
    ...(data.contractors ? { contractors: data.contractors } : {}),
  }
}

export async function buildDashboardPayload(
  db: PrismaClient,
  config: Config,
  rawFilters: SharedFilters,
  isStaff: boolean,
) {
  const data = await loadFilteredWorkspace(db, config, rawFilters, isStaff)
  const { siteEntries } = data

  const allReports = siteEntries.flatMap((e) =>
    e.matchingReports.map((r) => ({ ...r, road: (e.sitePayload.road as string), city: e.city, siteId: e.sitePayload.id as string })),
  )
  const allDefects = siteEntries.flatMap((e) => e.matchingDefects)
  const allRepairs = siteEntries.flatMap((e) => e.matchingRepairs)
  const allInspections = siteEntries.flatMap((e) => e.matchingInspections)
  const allCycles = siteEntries.flatMap((e) => e.matchingCycles)

  const confirmedCycles = allCycles.filter((c) => c.recurrenceCount === 1 && c.elapsedDays !== null)
  const sampleDays = confirmedCycles.map((c) => c.elapsedDays!)
  const sampleHours = confirmedCycles.map((c) => c.elapsedHours ?? (c.elapsedDays ?? 0) * 24)
  const medianDurabilityDays = computeMedian(sampleDays)
  const medianDurabilityHours =
    medianDurabilityDays !== null && medianDurabilityDays < 1 ? computeMedian(sampleHours) : null

  const recent = [...allReports]
    .sort((a, b) => b.observedAt.getTime() - a.observedAt.getTime())
    .slice(0, 5)
    .map((r) => ({
      id: r.id,
      origin: r.origin,
      observedAt: r.observedAt.toISOString(),
      status: r.status,
      siteId: r.siteId,
      site: { road: r.road, city: r.city },
    }))

  const recentActivity = siteEntries
    .flatMap((e) => e.logs)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 8)
    .map((l) => ({
      id: l.id,
      title: actionTitle(l.action, isStaff ? l.details : null),
      status: l.action.toLowerCase().replace(/_/g, ' '),
      role: roleNames[l.role],
      time: l.createdAt.toISOString(),
      road: l.road,
      city: l.city,
      siteId: l.siteId,
      defectId: l.defectId,
      origin: l.origin,
    }))

  const cityMap = new Map<
    string,
    {
      city: string
      reports: number
      defects: number
      openComplaints: number
      approvedRepairs: number
      confirmedRecurrences: number
    }
  >()
  for (const e of siteEntries) {
    const entry = cityMap.get(e.city) ?? {
      city: e.city,
      reports: 0,
      defects: 0,
      openComplaints: 0,
      approvedRepairs: 0,
      confirmedRecurrences: 0,
    }
    entry.reports += e.matchingReports.length
    entry.defects += e.matchingDefects.length
    entry.openComplaints += e.matchingDefects.filter((d) => d.status !== 'REPAIRED').length
    entry.approvedRepairs += e.matchingRepairs.filter((r) => r.status === 'APPROVED').length
    entry.confirmedRecurrences += e.confirmedRecurrences
    cityMap.set(e.city, entry)
  }
  const locationDistribution = [...cityMap.values()].sort((a, b) => b.reports - a.reports)

  const trendMap = new Map<
    string,
    { period: string; label: string; reports: number; confirmedRecurrences: number; approvedRepairs: number }
  >()
  const ensureBucket = (d: Date) => {
    const period = istMonthDay.format(d).slice(0, 7)
    let bucket = trendMap.get(period)
    if (!bucket) {
      bucket = {
        period,
        label: istMonthLabel.format(d),
        reports: 0,
        confirmedRecurrences: 0,
        approvedRepairs: 0,
      }
      trendMap.set(period, bucket)
    }
    return bucket
  }
  for (const r of allReports) ensureBucket(r.observedAt).reports += 1
  for (const r of allRepairs) if (r.status === 'APPROVED') ensureBucket(r.completedAt).approvedRepairs += 1
  const { fromDate, toDate } = dateBounds(rawFilters)
  for (const c of confirmedCycles) {
    if (!c.firstObservedAt) continue
    const observed = new Date(c.firstObservedAt)
    if ((fromDate && observed < fromDate) || (toDate && observed > toDate)) continue
    ensureBucket(observed).confirmedRecurrences += 1
  }
  const recurrenceTrends = [...trendMap.values()].sort((a, b) => a.period.localeCompare(b.period))

  const priorityQueue = siteEntries
    .filter((e) => e.priority !== null)
    .sort((a, b) => {
      const pCmp = comparePriority(a.priority, b.priority)
      if (pCmp !== 0) return pCmp
      return (b.inspectionRisk.score ?? 0) - (a.inspectionRisk.score ?? 0)
    })
    .map((e) => {
      const targetDefect =
        e.matchingDefects.find((d) => d.status !== 'REPAIRED') ?? e.matchingDefects[0] ?? null
      return {
        siteId: e.sitePayload.id as string,
        road: e.sitePayload.road as string,
        city: e.city,
        landmark: (e.sitePayload.landmark as string | null) ?? null,
        severity: e.severity,
        openDefects: e.matchingDefects.filter((d) => d.status !== 'REPAIRED').length,
        pendingInspections: e.matchingInspections.filter((i) => i.inspectedAt === null).length,
        confirmedRecurrences: e.confirmedRecurrences,
        defectId: targetDefect?.id ?? null,
        priority: e.priority!,
      }
    })

  const approvedCount = allRepairs.filter((r) => r.status === 'APPROVED').length

  return {
    dataset: data.dataset,
    roads: siteEntries.length,
    reports: allReports.length,
    pending: allReports.filter((r) => r.status === 'PENDING').length,
    repairs: approvedCount,
    totalDefects: allDefects.length,
    openComplaints: allDefects.filter((d) => d.status !== 'REPAIRED').length,
    awaitingVerification: allRepairs.filter((r) => r.status === 'SUBMITTED').length,
    verifiedRepairs: approvedCount,
    confirmedRecurrences: confirmedCycles.length,
    medianDurabilityDays,
    medianDurabilityHours,
    durabilitySampleSize: confirmedCycles.length,
    pendingInspections: allInspections.filter((i) => i.inspectedAt === null).length,
    recent,
    recentActivity,
    locationDistribution,
    recurrenceTrends,
    priorityQueue,
    cities: data.allCities,
    roadOptions: data.allRoads,
    ...(data.contractors ? { contractors: data.contractors } : {}),
  }
}
