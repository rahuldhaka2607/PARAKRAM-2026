import type {
  Contractor,
  PriorityBand,
  PriorityInfo,
  RecurrenceAlertItem,
  RecurrenceStatus,
  RepairCycleSummary,
  RoadIdentitySummary,
  Role,
  Site,
  TimelineEvent,
} from '@roadwatch/contracts'
import { roleNames, workLabels } from '@roadwatch/contracts'
import type { Config } from './config.js'

export const MS_PER_DAY = 86_400_000
export const MS_PER_HOUR = 3_600_000

export type Thresholds = {
  veryEarlyDays: number
  earlyDays: number
  moderateDays: number
}

export function thresholdsFromConfig(config: Config): Thresholds {
  return {
    veryEarlyDays: config.VERY_EARLY_DAYS,
    earlyDays: config.EARLY_DAYS,
    moderateDays: config.MODERATE_DAYS,
  }
}

export function haversineMetres(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, a)))
}

export function computeInterval(completedAt: Date, observedAt: Date) {
  const diffMs = observedAt.getTime() - completedAt.getTime()
  if (diffMs <= 0) return null
  const elapsedDays = Math.floor(diffMs / MS_PER_DAY)
  const elapsedHours = Math.floor(diffMs / MS_PER_HOUR)
  const label =
    elapsedDays === 0
      ? elapsedHours === 0
        ? 'Under 1 hour (same-day)'
        : `${elapsedHours} ${elapsedHours === 1 ? 'hour' : 'hours'} (same-day)`
      : `${elapsedDays} ${elapsedDays === 1 ? 'day' : 'days'}`
  return { diffMs, elapsedDays, elapsedHours, label }
}

export function classifyPriorityBand(
  elapsedDays: number,
  thresholds: Thresholds = { veryEarlyDays: 30, earlyDays: 90, moderateDays: 180 },
): { band: PriorityBand; label: string; rank: number } {
  if (elapsedDays <= thresholds.veryEarlyDays)
    return { band: 'VERY_EARLY', label: 'Very Early Recurrence', rank: 1 }
  if (elapsedDays <= thresholds.earlyDays)
    return { band: 'EARLY', label: 'Early Recurrence', rank: 2 }
  if (elapsedDays <= thresholds.moderateDays)
    return { band: 'MODERATE', label: 'Moderate Recurrence', rank: 3 }
  return { band: 'LONG_TERM', label: 'Long-Term Recurrence', rank: 4 }
}

export const POTENTIAL_WARRANTY_REVIEW_NOTICE = 'Potential warranty review required.'

export function inWarrantyWindow(
  repair: { completedAt: Date; warrantyStartsAt?: Date | null; warrantyExpiresAt?: Date | null },
  observedAt: Date,
) {
  return repair.warrantyExpiresAt != null &&
    observedAt >= (repair.warrantyStartsAt ?? repair.completedAt) &&
    observedAt <= repair.warrantyExpiresAt
}

export function addWarrantyMonths(start: Date, months: number): Date {
  const d = new Date(start.getTime())
  d.setUTCMonth(d.getUTCMonth() + months)
  return d
}

export function computeRepairExpenditureStats(
  repairs: { id: string; siteId?: string; defectId: string | null; status: string; expenditureInr?: number | null; completedAt: Date }[],
  confirmedCycleRepairIds: Set<string>,
) {
  let totalRecordedExpenditureInr = 0
  let repeatedRepairExpenditureInr = 0
  let recurrenceAssociatedExpenditureInr = 0

  const repairCountByDefect = new Map<string, number>()
  const repairsBySite = new Map<string, typeof repairs>()
  for (const r of repairs) {
    if (r.defectId) {
      repairCountByDefect.set(r.defectId, (repairCountByDefect.get(r.defectId) ?? 0) + 1)
    }
    const key = r.siteId ?? 'site'
    const list = repairsBySite.get(key) ?? []
    list.push(r)
    repairsBySite.set(key, list)
  }

  const repeatedRepairIds = new Set<string>()
  for (const list of repairsBySite.values()) {
    const sorted = [...list].sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime())
    sorted.forEach((r, idx) => {
      if (idx > 0 || (r.defectId && (repairCountByDefect.get(r.defectId) ?? 0) > 1)) {
        repeatedRepairIds.add(r.id)
      }
    })
  }

  for (const r of repairs) {
    const cost = r.expenditureInr ?? 0
    if (cost <= 0) continue
    totalRecordedExpenditureInr += cost
    if (repeatedRepairIds.has(r.id)) repeatedRepairExpenditureInr += cost
    if (confirmedCycleRepairIds.has(r.id)) recurrenceAssociatedExpenditureInr += cost
  }

  return {
    totalRecordedExpenditureInr,
    repeatedRepairExpenditureInr,
    recurrenceAssociatedExpenditureInr,
  }
}

export type CycleRepairInput = {
  id: string
  origin: 'seeded' | 'submitted'
  startedAt: Date | null
  completedAt: Date
  createdAt: Date
  notes: string
  expenditureInr?: number | null
  contractRef?: string | null
  warrantyMonths?: number | null
  warrantyStartsAt?: Date | null
  warrantyExpiresAt?: Date | null
  status: 'SUBMITTED' | 'APPROVED' | 'REJECTED'
  defectId: string | null
  contractor: Contractor | null
  images: { id: string }[]
  verifications: {
    reviewerId: string
    role: Role
    decision: 'APPROVE' | 'REJECT'
    citizenOutcome?: string | null
    requestedReinspection?: boolean
    notes: string
    createdAt: Date
  }[]
}

export type CycleReportInput = {
  id: string
  origin: 'seeded' | 'submitted'
  defectId: string | null
  observedAt: Date
  createdAt: Date
  description: string
  gpsAccuracy: number | null
  direction: string | null
  status: 'PENDING' | 'CONFIRMED' | 'DUPLICATE' | 'REJECTED'
  possibleRecurrence: boolean
  recurrenceStatus: RecurrenceStatus
  linkedRepairId: string | null
  duplicateOfId: string | null
  reviewedAt: Date | null
  reviewNotes: string | null
  images: { id: string }[]
  supports: { id: string; notes: string | null; createdAt: Date }[]
}

export type CycleDefectInput = {
  id: string
  origin: 'seeded' | 'submitted'
  category: string
  status: keyof typeof workLabels
  createdAt: Date
  contractor: Contractor | null
}

export type CycleInspectionInput = {
  id: string
  defectId: string
  scheduledAt: Date
  inspectedAt: Date | null
  intervalDays?: number | null
  inspectionKind?: string | null
  findings: string | null
}

export type CycleActivityInput = {
  id: string
  defectId: string | null
  action: string
  targetId: string | null
  details: string | null
  createdAt: Date
  actorRole: Role
}

export function findApplicableRepair<T extends { id: string; completedAt: Date; createdAt: Date }>(
  approvedRepairsAsc: T[],
  observedAt: Date,
): { repair: T; cycleNumber: number; nextRepair: T | null } | null {
  for (let i = 0; i < approvedRepairsAsc.length; i++) {
    const repair = approvedRepairsAsc[i]
    const next = approvedRepairsAsc[i + 1] ?? null
    if (
      observedAt.getTime() > repair.completedAt.getTime() &&
      (!next || observedAt.getTime() < next.completedAt.getTime())
    ) {
      return { repair, cycleNumber: i + 1, nextRepair: next }
    }
  }
  return null
}

export function sortApprovedRepairs<T extends { id: string; completedAt: Date; createdAt: Date }>(
  repairs: T[],
): T[] {
  return [...repairs].sort(
    (a, b) =>
      a.completedAt.getTime() - b.completedAt.getTime() ||
      a.createdAt.getTime() - b.createdAt.getTime() ||
      a.id.localeCompare(b.id),
  )
}

export function sortReportsAsc<T extends { id: string; observedAt: Date; createdAt: Date }>(
  reports: T[],
): T[] {
  return [...reports].sort(
    (a, b) =>
      a.observedAt.getTime() - b.observedAt.getTime() ||
      a.createdAt.getTime() - b.createdAt.getTime() ||
      a.id.localeCompare(b.id),
  )
}

function buildPriorityReason(
  bandLabel: string,
  durationLabel: string,
  cycleNumber: number,
  priorConfirmed: number,
) {
  const base = `${bandLabel} · Reported ${durationLabel} after repair (Cycle #${cycleNumber})`
  return priorConfirmed > 0 ? `${base} · ${priorConfirmed} prior confirmed recurrence(s)` : base
}

function uniqueDefectIds(defects: CycleDefectInput[], reports: CycleReportInput[]): Set<string> {
  const reportsByDefect = new Map<string, CycleReportInput[]>()
  for (const r of reports) {
    if (!r.defectId) continue
    const list = reportsByDefect.get(r.defectId) ?? []
    list.push(r)
    reportsByDefect.set(r.defectId, list)
  }
  const ids = new Set<string>()
  for (const d of defects) {
    const linked = reportsByDefect.get(d.id) ?? []
    if (!linked.length || linked.some((r) => r.status === 'PENDING' || r.status === 'CONFIRMED')) {
      ids.add(d.id)
    }
  }
  return ids
}

export function analyzeSiteMemory(params: {
  site: Site
  defects: CycleDefectInput[]
  reports: CycleReportInput[]
  repairs: CycleRepairInput[]
  inspections: CycleInspectionInput[]
  logs: CycleActivityInput[]
  thresholds: Thresholds
  authorizedDefectIds: Set<string>
}): {
  summary: RoadIdentitySummary
  cycles: RepairCycleSummary[]
  recurrenceAlerts: RecurrenceAlertItem[]
  timeline: TimelineEvent[]
  casePriorities: Map<string, PriorityInfo>
  caseAlerts: Map<string, RecurrenceAlertItem[]>
} {
  const { site, defects, reports, repairs, inspections, logs, thresholds, authorizedDefectIds } =
    params
  const approvedRepairs = sortApprovedRepairs(repairs.filter((r) => r.status === 'APPROVED'))
  const reportsAsc = sortReportsAsc(reports)

  const cycleByRepairId = new Map<string, number>()
  approvedRepairs.forEach((r, idx) => cycleByRepairId.set(r.id, idx + 1))

  const cycles: RepairCycleSummary[] = []
  const confirmedPerCycle = new Map<string, CycleReportInput>()
  const recurrenceAlerts: RecurrenceAlertItem[] = []
  const caseAlerts = new Map<string, RecurrenceAlertItem[]>()
  const pushCaseAlert = (defectId: string | null, alert: RecurrenceAlertItem) => {
    if (!defectId) return
    const arr = caseAlerts.get(defectId) ?? []
    arr.push(alert)
    caseAlerts.set(defectId, arr)
  }

  for (let i = 0; i < approvedRepairs.length; i++) {
    const repair = approvedRepairs[i]
    const nextRepair = approvedRepairs[i + 1] ?? null
    const cycleNumber = i + 1
    const windowStart = repair.completedAt.getTime()
    const windowEnd = nextRepair ? nextRepair.completedAt.getTime() : null

    const inWindow = reportsAsc.filter((rep) => {
      const t = rep.observedAt.getTime()
      return t > windowStart && (windowEnd === null || t < windowEnd)
    })

    const confirmed = inWindow.find(
      (rep) =>
        rep.status === 'CONFIRMED' &&
        rep.recurrenceStatus === 'CONFIRMED' &&
        (!rep.linkedRepairId || rep.linkedRepairId === repair.id),
    )
    const pending = inWindow.find(
      (rep) => rep.status !== 'DUPLICATE' && rep.status !== 'REJECTED' && rep.recurrenceStatus === 'PENDING_REVIEW',
    )

    if (confirmed) {
      confirmedPerCycle.set(repair.id, confirmed)
      const interval = computeInterval(repair.completedAt, confirmed.observedAt)!
      const band = classifyPriorityBand(interval.elapsedDays, thresholds)
      const warrantyExpiresAt = repair.warrantyExpiresAt ?? null
      const inWarranty =
        inWarrantyWindow(repair, confirmed.observedAt)
      cycles.push({
        cycleNumber,
        repairId: repair.id,
        origin: repair.origin,
        completedAt: repair.completedAt.toISOString(),
        startedAt: repair.startedAt?.toISOString() ?? null,
        contractor: repair.contractor,
        notes: repair.notes,
        expenditureInr: repair.expenditureInr ?? null,
        contractRef: repair.contractRef ?? null,
        warrantyMonths: repair.warrantyMonths ?? null,
        warrantyStartsAt: repair.warrantyStartsAt?.toISOString() ?? null,
        warrantyExpiresAt: warrantyExpiresAt?.toISOString() ?? null,
        warrantyReviewRequired: inWarranty,
        warrantyNotice: inWarranty ? POTENTIAL_WARRANTY_REVIEW_NOTICE : null,
        status: 'RECURRENCE_CONFIRMED',
        recurrenceCount: 1,
        firstObservedAt: confirmed.observedAt.toISOString(),
        observationWindowEnd: nextRepair ? nextRepair.completedAt.toISOString() : null,
        elapsedDays: interval.elapsedDays,
        elapsedHours: interval.elapsedHours,
        durationLabel: interval.label,
        priorityBand: band.band,
        priorityLabel: band.label,
        confirmedReportId: confirmed.id,
      })

      const priorCount = cycles.slice(0, i).reduce((acc, c) => acc + c.recurrenceCount, 0)
      const allowPrev = repair.defectId ? authorizedDefectIds.has(repair.defectId) : false
      const allowCurr = confirmed.defectId ? authorizedDefectIds.has(confirmed.defectId) : false
      const alert: RecurrenceAlertItem = {
        reportId: confirmed.id,
        defectId: confirmed.defectId,
        repairId: repair.id,
        cycleNumber,
        status: 'CONFIRMED',
        previousRepairDate: repair.completedAt.toISOString(),
        newObservationDate: confirmed.observedAt.toISOString(),
        elapsedDays: interval.elapsedDays,
        elapsedHours: interval.elapsedHours,
        durationLabel: interval.label,
        priorityBand: band.band,
        priorityLabel: band.label,
        priorityReason: buildPriorityReason(band.label, interval.label, cycleNumber, priorCount),
        previousContractor: repair.contractor,
        hasPreviousEvidence: repair.images.length > 0,
        hasCurrentEvidence: confirmed.images.length > 0,
        previousEvidenceImageId: allowPrev ? (repair.images[0]?.id ?? null) : null,
        currentEvidenceImageId: allowCurr ? (confirmed.images[0]?.id ?? null) : null,
        reviewNotes: confirmed.reviewNotes,
        reviewedAt: confirmed.reviewedAt?.toISOString() ?? null,
        contractRef: repair.contractRef ?? null,
        warrantyMonths: repair.warrantyMonths ?? null,
        warrantyExpiresAt: warrantyExpiresAt?.toISOString() ?? null,
        warrantyReviewRequired: inWarranty,
        warrantyNotice: inWarranty ? POTENTIAL_WARRANTY_REVIEW_NOTICE : null,
      }
      recurrenceAlerts.push(alert)
      pushCaseAlert(confirmed.defectId, alert)
    } else {
      cycles.push({
        cycleNumber,
        repairId: repair.id,
        origin: repair.origin,
        completedAt: repair.completedAt.toISOString(),
        startedAt: repair.startedAt?.toISOString() ?? null,
        contractor: repair.contractor,
        notes: repair.notes,
        expenditureInr: repair.expenditureInr ?? null,
        contractRef: repair.contractRef ?? null,
        warrantyMonths: repair.warrantyMonths ?? null,
        warrantyStartsAt: repair.warrantyStartsAt?.toISOString() ?? null,
        warrantyExpiresAt: repair.warrantyExpiresAt?.toISOString() ?? null,
        warrantyReviewRequired: false,
        warrantyNotice: null,
        status: pending
          ? 'PENDING_OBSERVATION'
          : nextRepair
            ? 'NO_RECURRENCE_RECORDED'
            : 'UNDER_OBSERVATION',
        recurrenceCount: 0,
        firstObservedAt: null,
        observationWindowEnd: nextRepair ? nextRepair.completedAt.toISOString() : null,
        elapsedDays: null,
        elapsedHours: null,
        durationLabel: null,
        priorityBand: null,
        priorityLabel: null,
        confirmedReportId: null,
      })
    }
  }

  const confirmedRecurringCount = cycles.reduce((sum, c) => sum + c.recurrenceCount, 0)

  // Build alerts for any pending recurrence observations awaiting inspector review.
  const pendingRecurrenceReports = reportsAsc.filter(
    (rep) => rep.recurrenceStatus === 'PENDING_REVIEW' && rep.status !== 'DUPLICATE' && rep.status !== 'REJECTED',
  )
  for (const rep of pendingRecurrenceReports) {
    const match = findApplicableRepair(approvedRepairs, rep.observedAt)
    if (!match) continue
    const interval = computeInterval(match.repair.completedAt, rep.observedAt)
    if (!interval) continue
    const band = classifyPriorityBand(interval.elapsedDays, thresholds)
    const allowPrev = match.repair.defectId ? authorizedDefectIds.has(match.repair.defectId) : false
    const allowCurr = rep.defectId ? authorizedDefectIds.has(rep.defectId) : false
    const underWarrantyWindow =
      inWarrantyWindow(match.repair, rep.observedAt)
    const alert: RecurrenceAlertItem = {
      reportId: rep.id,
      defectId: rep.defectId,
      repairId: match.repair.id,
      cycleNumber: match.cycleNumber,
      status: 'PENDING_REVIEW',
      previousRepairDate: match.repair.completedAt.toISOString(),
      newObservationDate: rep.observedAt.toISOString(),
      elapsedDays: interval.elapsedDays,
      elapsedHours: interval.elapsedHours,
      durationLabel: interval.label,
      priorityBand: band.band,
      priorityLabel: band.label,
      priorityReason: buildPriorityReason(
        band.label,
        interval.label,
        match.cycleNumber,
        confirmedRecurringCount,
      ),
      previousContractor: match.repair.contractor,
      hasPreviousEvidence: match.repair.images.length > 0,
      hasCurrentEvidence: rep.images.length > 0,
      previousEvidenceImageId: allowPrev ? (match.repair.images[0]?.id ?? null) : null,
      currentEvidenceImageId: allowCurr ? (rep.images[0]?.id ?? null) : null,
      reviewNotes: rep.reviewNotes,
      reviewedAt: rep.reviewedAt?.toISOString() ?? null,
      contractRef: match.repair.contractRef ?? null,
      warrantyMonths: match.repair.warrantyMonths ?? null,
      warrantyExpiresAt: match.repair.warrantyExpiresAt?.toISOString() ?? null,
      warrantyReviewRequired: underWarrantyWindow,
      warrantyNotice: underWarrantyWindow ? POTENTIAL_WARRANTY_REVIEW_NOTICE : null,
    }
    recurrenceAlerts.push(alert)
    pushCaseAlert(rep.defectId, alert)
  }

  recurrenceAlerts.sort((a, b) => {
    const statusOrder = (s: RecurrenceAlertItem['status']) => (s === 'PENDING_REVIEW' ? 0 : 1)
    return (
      statusOrder(a.status) - statusOrder(b.status) ||
      a.elapsedDays - b.elapsedDays ||
      new Date(b.newObservationDate).getTime() - new Date(a.newObservationDate).getTime()
    )
  })

  // Compute site-level and per-defect inspection priority.
  const casePriorities = new Map<string, PriorityInfo>()
  const pendingReports = reportsAsc.filter((r) => r.status === 'PENDING')
  for (const defect of defects) {
    const dReports = reportsAsc.filter((r) => r.defectId === defect.id)
    const pendingRec = dReports.find((r) => r.recurrenceStatus === 'PENDING_REVIEW')
    const confirmedRec = dReports.find(
      (r) => r.status === 'CONFIRMED' && r.recurrenceStatus === 'CONFIRMED',
    )
    const pendingBaseline = dReports.find((r) => r.status === 'PENDING')

    const refReport = pendingRec ?? (defect.status !== 'REPAIRED' ? confirmedRec : undefined)
    if (refReport) {
      const match = findApplicableRepair(approvedRepairs, refReport.observedAt)
      if (match) {
        const interval = computeInterval(match.repair.completedAt, refReport.observedAt)
        if (interval) {
          const band = classifyPriorityBand(interval.elapsedDays, thresholds)
          casePriorities.set(defect.id, {
            band: band.band,
            label: band.label,
            rank: band.rank,
            reason: buildPriorityReason(
              band.label,
              interval.label,
              match.cycleNumber,
              confirmedRecurringCount,
            ),
            elapsedDays: interval.elapsedDays,
            elapsedHours: interval.elapsedHours,
            priorConfirmedRecurrences: confirmedRecurringCount,
          })
          continue
        }
      }
    }
    if (pendingBaseline) {
      casePriorities.set(defect.id, {
        band: 'BASELINE',
        label: 'Baseline observation',
        rank: 5,
        reason:
          confirmedRecurringCount > 0
            ? `New site observation · ${confirmedRecurringCount} prior confirmed recurrence(s)`
            : 'New site observation · No prior completed repair',
        elapsedDays: null,
        elapsedHours: null,
        priorConfirmedRecurrences: confirmedRecurringCount,
      })
    }
  }

  let sitePriority: PriorityInfo | null = null
  const pendingRecAlerts = recurrenceAlerts.filter((a) => a.status === 'PENDING_REVIEW')
  if (pendingRecAlerts.length) {
    const top = [...pendingRecAlerts].sort(
      (a, b) =>
        a.elapsedDays - b.elapsedDays ||
        new Date(a.newObservationDate).getTime() - new Date(b.newObservationDate).getTime(),
    )[0]
    const band = classifyPriorityBand(top.elapsedDays, thresholds)
    sitePriority = {
      band: band.band,
      label: band.label,
      rank: band.rank,
      reason: top.priorityReason,
      elapsedDays: top.elapsedDays,
      elapsedHours: top.elapsedHours,
      priorConfirmedRecurrences: confirmedRecurringCount,
    }
  } else if (pendingReports.length) {
    sitePriority = {
      band: 'BASELINE',
      label: 'Baseline observation',
      rank: 5,
      reason: 'Pending observation · No prior completed repair',
      elapsedDays: null,
      elapsedHours: null,
      priorConfirmedRecurrences: confirmedRecurringCount,
    }
  }

  // Unique defects, contractors, and condition summary.
  const uniqueIds = uniqueDefectIds(defects, reports)
  const activeDefects = defects.filter((d) => uniqueIds.has(d.id))
  const contractorsMap = new Map<string, Contractor>()
  for (const d of defects) if (d.contractor) contractorsMap.set(d.contractor.id, d.contractor)
  for (const r of repairs) if (r.contractor) contractorsMap.set(r.contractor.id, r.contractor)

  let currentCondition = 'No complaints recorded'
  if (activeDefects.some((d) => d.status === 'AWAITING_REVIEW')) {
    currentCondition = 'Repair awaiting inspection review'
  } else if (activeDefects.some((d) => d.status === 'REWORK')) {
    currentCondition = 'Rework required'
  } else if (activeDefects.some((d) => d.status === 'IN_PROGRESS')) {
    currentCondition = 'Repair in progress'
  } else if (activeDefects.some((d) => d.status === 'ASSIGNED')) {
    currentCondition = 'Repair assigned'
  } else if (pendingRecurrenceReports.length > 0) {
    currentCondition = 'Possible recurring damage under review'
  } else if (
    activeDefects.some((d) => d.status === 'OPEN') &&
    reportsAsc.some((r) => r.status === 'CONFIRMED' && r.defectId && activeDefects.some((d) => d.id === r.defectId && d.status !== 'REPAIRED'))
  ) {
    currentCondition = 'Confirmed unresolved damage'
  } else if (activeDefects.some((d) => d.status === 'OPEN')) {
    currentCondition = 'Reported damage awaiting review'
  } else if (approvedRepairs.length > 0) {
    currentCondition =
      confirmedRecurringCount > 0
        ? `Repaired · ${confirmedRecurringCount} historical recurrence(s) · Under observation`
        : 'Repaired · Under observation'
  }

  // Build interactive vertical timeline covering all 11 event kinds.
  const timeline: TimelineEvent[] = []
  const firstReportByDefect = new Map<string, string>()
  for (const rep of reportsAsc) {
    if (rep.defectId && !firstReportByDefect.has(rep.defectId)) {
      firstReportByDefect.set(rep.defectId, rep.id)
    }
  }

  for (const rep of reportsAsc) {
    const canSeeImg = rep.defectId ? authorizedDefectIds.has(rep.defectId) : false
    const imgId = canSeeImg ? (rep.images[0]?.id ?? null) : null
    const isFirstForDefect = rep.defectId ? firstReportByDefect.get(rep.defectId) === rep.id : true

    if (rep.possibleRecurrence || rep.recurrenceStatus === 'CONFIRMED' || rep.recurrenceStatus === 'PENDING_REVIEW') {
      const match = findApplicableRepair(approvedRepairs, rep.observedAt)
      const interval = match ? computeInterval(match.repair.completedAt, rep.observedAt) : null
      timeline.push({
        id: `report-${rep.id}`,
        kind: 'RECURRENCE_OBSERVATION',
        time: rep.observedAt.toISOString(),
        title: `Possible recurrence observed${interval ? ` (${interval.label} after Cycle #${match!.cycleNumber} repair)` : ''}`,
        status:
          rep.recurrenceStatus === 'CONFIRMED'
            ? 'Confirmed recurrence'
            : rep.recurrenceStatus === 'PENDING_REVIEW'
              ? 'Pending review'
              : rep.status,
        role: 'Citizen',
        origin: rep.origin,
        details: rep.description + (rep.gpsAccuracy != null ? ` · GPS ±${Math.round(rep.gpsAccuracy)} m` : ''),
        defectId: rep.defectId,
        cycleNumber: match?.cycleNumber ?? null,
        hasEvidence: rep.images.length > 0,
        evidenceImageId: imgId,
      })
    } else if (rep.status === 'DUPLICATE' || !isFirstForDefect) {
      timeline.push({
        id: `report-${rep.id}`,
        kind: 'LINKED_COMPLAINT',
        time: rep.observedAt.toISOString(),
        title:
          rep.status === 'DUPLICATE'
            ? 'Duplicate observation linked to original report'
            : 'Additional citizen evidence attached',
        status: rep.status === 'DUPLICATE' ? 'Duplicate' : rep.status,
        role: 'Citizen',
        origin: rep.origin,
        details: rep.description,
        defectId: rep.defectId,
        cycleNumber: null,
        hasEvidence: rep.images.length > 0,
        evidenceImageId: imgId,
      })
    } else {
      timeline.push({
        id: `report-${rep.id}`,
        kind: 'INITIAL_COMPLAINT',
        time: rep.observedAt.toISOString(),
        title:
          rep.status === 'REJECTED' ? 'Initial complaint rejected' : 'Initial road damage complaint',
        status: rep.status,
        role: 'Citizen',
        origin: rep.origin,
        details: rep.description + (rep.gpsAccuracy != null ? ` · GPS ±${Math.round(rep.gpsAccuracy)} m` : ''),
        defectId: rep.defectId,
        cycleNumber: null,
        hasEvidence: rep.images.length > 0,
        evidenceImageId: imgId,
      })
    }

    for (const sup of rep.supports) {
      timeline.push({
        id: `support-${sup.id}`,
        kind: 'LINKED_COMPLAINT',
        time: sup.createdAt.toISOString(),
        title: 'Citizen supported existing report',
        status: 'Supported',
        role: 'Citizen',
        origin: rep.origin,
        details: sup.notes || 'Confirmed matching damage at this site.',
        defectId: rep.defectId,
        cycleNumber: null,
        hasEvidence: false,
        evidenceImageId: null,
      })
    }

    if (rep.reviewedAt && rep.recurrenceStatus === 'CONFIRMED') {
      const cycleNum = rep.linkedRepairId ? (cycleByRepairId.get(rep.linkedRepairId) ?? null) : null
      timeline.push({
        id: `rec-confirm-${rep.id}`,
        kind: 'RECURRENCE_CONFIRMATION',
        time: rep.reviewedAt.toISOString(),
        title: `Inspector confirmed recurring damage${cycleNum ? ` (Cycle #${cycleNum})` : ''}`,
        status: 'Confirmed recurrence',
        role: 'Inspector',
        origin: rep.origin,
        details: rep.reviewNotes,
        defectId: rep.defectId,
        cycleNumber: cycleNum,
        hasEvidence: rep.images.length > 0,
        evidenceImageId: imgId,
      })
    } else if (rep.reviewedAt && (rep.status === 'DUPLICATE' || rep.status === 'REJECTED' || rep.recurrenceStatus === 'UNRELATED')) {
      timeline.push({
        id: `report-review-${rep.id}`,
        kind: 'INSPECTION_RESULT',
        time: rep.reviewedAt.toISOString(),
        title:
          rep.status === 'DUPLICATE'
            ? 'Inspector marked observation as duplicate'
            : rep.recurrenceStatus === 'UNRELATED'
              ? 'Inspector classified observation as unrelated defect'
              : 'Inspector rejected observation',
        status: rep.status === 'DUPLICATE' ? 'Duplicate' : rep.recurrenceStatus === 'UNRELATED' ? 'Unrelated' : 'Rejected',
        role: 'Inspector',
        origin: rep.origin,
        details: rep.reviewNotes,
        defectId: rep.defectId,
        cycleNumber: null,
        hasEvidence: false,
        evidenceImageId: null,
      })
    }
  }

  for (const log of logs) {
    if (log.action === 'ASSIGN_OFFICER' || log.action === 'OFFICER_REVIEW') {
      timeline.push({
        id: `log-${log.id}`,
        kind: 'OFFICER_REVIEW',
        time: log.createdAt.toISOString(),
        title: log.action === 'OFFICER_REVIEW' ? 'Municipal officer review recorded' : 'Complaint assigned to municipal officer',
        status: 'Reviewed',
        role: roleNames[log.actorRole],
        origin: 'submitted',
        details: log.details,
        defectId: log.defectId,
        cycleNumber: null,
        hasEvidence: false,
        evidenceImageId: null,
      })
    } else if (log.action === 'ASSIGN_CONTRACTOR') {
      timeline.push({
        id: `log-${log.id}`,
        kind: 'CONTRACTOR_ASSIGNMENT',
        time: log.createdAt.toISOString(),
        title: 'Contractor assigned for repair work',
        status: 'Assigned',
        role: roleNames[log.actorRole],
        origin: 'submitted',
        details: log.details,
        defectId: log.defectId,
        cycleNumber: null,
        hasEvidence: false,
        evidenceImageId: null,
      })
    } else if (log.action === 'REPAIR_STARTED') {
      timeline.push({
        id: `log-${log.id}`,
        kind: 'REPAIR_STARTED',
        time: log.createdAt.toISOString(),
        title: 'Road repair work started',
        status: 'In progress',
        role: roleNames[log.actorRole],
        origin: 'submitted',
        details: log.details,
        defectId: log.defectId,
        cycleNumber: null,
        hasEvidence: false,
        evidenceImageId: null,
      })
    }
  }

  const startedLogDefects = new Set(
    logs.filter((l) => l.action === 'REPAIR_STARTED' && l.defectId).map((l) => l.defectId!),
  )
  const allRepairsAsc = sortApprovedRepairs(repairs)
  allRepairsAsc.forEach((rep, idx) => {
    const canSeeImg = rep.defectId ? authorizedDefectIds.has(rep.defectId) : false
    const imgId = canSeeImg ? (rep.images[0]?.id ?? null) : null
    const cycleNum = cycleByRepairId.get(rep.id) ?? null
    const isSubsequent = cycleNum ? cycleNum > 1 : idx > 0

    if (rep.startedAt && !(rep.defectId && startedLogDefects.has(rep.defectId))) {
      timeline.push({
        id: `repair-start-${rep.id}`,
        kind: 'REPAIR_STARTED',
        time: rep.startedAt.toISOString(),
        title: `Repair execution started${rep.contractor ? ` · ${rep.contractor.name}` : ''}`,
        status: 'In progress',
        role: 'Municipal Officer',
        origin: rep.origin,
        details: null,
        defectId: rep.defectId,
        cycleNumber: cycleNum,
        hasEvidence: false,
        evidenceImageId: null,
      })
    }

    timeline.push({
      id: `repair-${rep.id}`,
      kind: isSubsequent ? 'SUBSEQUENT_REPAIR' : 'COMPLETION_EVIDENCE',
      time: rep.completedAt.toISOString(),
      title: isSubsequent
        ? `Subsequent repair completed${cycleNum ? ` (Cycle #${cycleNum})` : ''}`
        : `Repair completion evidence submitted${cycleNum ? ` (Cycle #${cycleNum})` : ''}`,
      status:
        rep.status === 'APPROVED'
          ? 'Approved'
          : rep.status === 'REJECTED'
            ? 'Rejected'
            : 'Awaiting review',
      role: 'Municipal Officer',
      origin: rep.origin,
      details: `${rep.contractor ? rep.contractor.name + ' · ' : ''}${rep.notes}`,
      defectId: rep.defectId,
      cycleNumber: cycleNum,
      hasEvidence: rep.images.length > 0,
      evidenceImageId: imgId,
    })

    for (const v of rep.verifications) {
      if (v.role === 'INSPECTOR') {
        timeline.push({
          id: `verify-${rep.id}-${v.reviewerId}`,
          kind: 'INSPECTION_RESULT',
          time: v.createdAt.toISOString(),
          title:
            v.decision === 'APPROVE'
              ? 'Inspector approved repair completion claim'
              : 'Inspector rejected claim and requested rework',
          status: v.decision === 'APPROVE' ? 'Approved' : 'Rework needed',
          role: 'Inspector',
          origin: rep.origin,
          details: v.notes,
          defectId: rep.defectId,
          cycleNumber: cycleNum,
          hasEvidence: false,
          evidenceImageId: null,
        })
      } else if (v.role === 'CITIZEN') {
        timeline.push({
          id: `feedback-${rep.id}-${v.reviewerId}`,
          kind: 'CITIZEN_FEEDBACK',
          time: v.createdAt.toISOString(),
          title:
            v.decision === 'APPROVE'
              ? 'Citizen confirmed visible repair quality'
              : 'Citizen reported remaining damage in feedback',
          status: v.decision === 'APPROVE' ? 'Confirmed' : 'Issue remains',
          role: 'Citizen',
          origin: rep.origin,
          details: v.notes,
          defectId: rep.defectId,
          cycleNumber: cycleNum,
          hasEvidence: false,
          evidenceImageId: null,
        })
      }
    }
  })

  for (const ins of inspections) {
    if (ins.inspectedAt) {
      timeline.push({
        id: `inspect-${ins.id}`,
        kind: 'INSPECTION_RESULT',
        time: ins.inspectedAt.toISOString(),
        title: 'Site inspection findings recorded',
        status: 'Inspected',
        role: 'Inspector',
        origin: 'submitted',
        details: ins.findings,
        defectId: ins.defectId,
        cycleNumber: null,
        hasEvidence: false,
        evidenceImageId: null,
      })
    }
  }

  timeline.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())

  const timelineTimes = [
    ...reportsAsc.map((r) => r.observedAt.getTime()),
    ...repairs.map((r) => r.completedAt.getTime()),
    ...inspections.map((i) => (i.inspectedAt ?? i.scheduledAt).getTime()),
    ...logs.map((l) => l.createdAt.getTime()),
  ]
  const lastUpdatedAt = timelineTimes.length
    ? new Date(Math.max(...timelineTimes)).toISOString()
    : null

  const earliestValidReport =
    reportsAsc.find((r) => r.status !== 'REJECTED' && r.status !== 'DUPLICATE') ?? reportsAsc[0]
  const earliestDefect = earliestValidReport?.defectId
    ? defects.find((d) => d.id === earliestValidReport.defectId)
    : defects[0]
  const firstReportedIssue = earliestValidReport
    ? {
        observedAt: earliestValidReport.observedAt.toISOString(),
        category: earliestDefect?.category ?? 'Road defect',
        severity: null,
        summary: earliestValidReport.description,
      }
    : null

  const confirmedCycleRepairIds = new Set(confirmedPerCycle.keys())
  const expStats = computeRepairExpenditureStats(repairs, confirmedCycleRepairIds)
  const confirmedCycleDays = cycles
    .filter((c) => c.recurrenceCount === 1 && c.elapsedDays !== null)
    .map((c) => c.elapsedDays!)
  const sortedDays = [...confirmedCycleDays].sort((a, b) => a - b)
  const medianDurabilityDays = sortedDays.length
    ? Math.round(
        (sortedDays.length % 2 === 1
          ? sortedDays[Math.floor(sortedDays.length / 2)]
          : (sortedDays[sortedDays.length / 2 - 1] + sortedDays[sortedDays.length / 2]) / 2) *
          10,
      ) / 10
    : null
  const warrantyReviewCount = cycles.filter((c) => c.warrantyReviewRequired).length
  const cyclesUnderObservation = cycles.filter(
    (c) => c.status === 'UNDER_OBSERVATION' || c.status === 'PENDING_OBSERVATION',
  ).length

  return {
    summary: {
      id: site.id,
      road: site.road,
      landmark: site.landmark,
      direction: site.direction ?? null,
      city: site.city,
      latitude: site.latitude,
      longitude: site.longitude,
      origin: site.origin,
      firstReportedAt: reportsAsc[0]?.observedAt.toISOString() ?? null,
      lastUpdatedAt,
      firstReportedIssue,
      totalComplaints: reports.length,
      uniqueDefectCount: uniqueIds.size,
      confirmedRecurringCount,
      pendingRecurrenceCount: pendingRecurrenceReports.length,
      approvedRepairCount: approvedRepairs.length,
      currentCondition,
      priority: sitePriority,
      recordedExpenditureInr: expStats.totalRecordedExpenditureInr,
      repeatedRepairExpenditureInr: expStats.repeatedRepairExpenditureInr,
      recurrenceAssociatedExpenditureInr: expStats.recurrenceAssociatedExpenditureInr,
      medianDurabilityDays,
      durabilitySampleSize: confirmedCycleDays.length,
      cyclesUnderObservation,
      warrantyReviewCount,
      contractors: [...contractorsMap.values()],
      inspections: inspections
        .slice()
        .sort((a, b) => b.scheduledAt.getTime() - a.scheduledAt.getTime())
        .map((ins) => ({
          id: ins.id,
          scheduledAt: ins.scheduledAt.toISOString(),
          inspectedAt: ins.inspectedAt?.toISOString() ?? null,
          intervalDays: ins.intervalDays ?? null,
          inspectionKind: ins.inspectionKind ?? 'CUSTOM',
          findings: ins.findings,
          defectId: ins.defectId,
        })),
    },
    cycles,
    recurrenceAlerts,
    timeline,
    casePriorities,
    caseAlerts,
  }
}

export function comparePriority(a: PriorityInfo | null, b: PriorityInfo | null): number {
  const rankA = a?.rank ?? 99
  const rankB = b?.rank ?? 99
  if (rankA !== rankB) return rankA - rankB
  const confA = a?.priorConfirmedRecurrences ?? 0
  const confB = b?.priorConfirmedRecurrences ?? 0
  if (confA !== confB) return confB - confA
  const daysA = a?.elapsedDays ?? Number.MAX_SAFE_INTEGER
  const daysB = b?.elapsedDays ?? Number.MAX_SAFE_INTEGER
  return daysA - daysB
}
