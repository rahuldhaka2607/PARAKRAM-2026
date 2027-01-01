import type {
  AnalyticsOverviewData,
  ContractorAnalyticsItem,
  Severity,
  SharedFilters,
} from '@roadwatch/contracts'
import type { Config } from './config.js'
import type { PrismaClient } from './generated/client.js'
import { dateBounds, computeMedian, loadFilteredWorkspace } from './analytics.js'
import { computeRepairExpenditureStats, MS_PER_DAY, MS_PER_HOUR } from './recurrence.js'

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

export async function buildAnalyticsOverviewPayload(
  db: PrismaClient,
  config: Config,
  rawFilters: SharedFilters,
  includeContractors: boolean,
): Promise<AnalyticsOverviewData> {
  const now = new Date()
  const data = await loadFilteredWorkspace(db, config, rawFilters, includeContractors)
  const { siteEntries } = data

  const allReports = siteEntries.flatMap((e) => e.matchingReports)
  const allDefects = siteEntries.flatMap((e) => e.matchingDefects)
  const allRepairs = siteEntries.flatMap((e) => e.matchingRepairs)
  const allCycles = siteEntries.flatMap((e) => e.matchingCycles)

  const approvedRepairs = allRepairs.filter((r) => r.status === 'APPROVED')
  const pendingRepairs = allRepairs.filter((r) => r.status === 'SUBMITTED')
  const rejectedRepairs = allRepairs.filter((r) => r.status === 'REJECTED')

  // Rates follow repair completion cohorts. Monthly events follow observation dates.
  const eligibleIds = new Set(approvedRepairs.map((r) => r.id))
  const cohort = allCycles.filter((c) => eligibleIds.has(c.repairId))
  const confirmedCycles = cohort.filter((c) => c.recurrenceCount === 1 && c.elapsedDays !== null)
  const cyclesUnderObservation = cohort.filter(
    (c) => c.status === 'UNDER_OBSERVATION' || c.status === 'PENDING_OBSERVATION',
  ).length
  const eligibleCycles = approvedRepairs.length

  const medianDurabilityDays = computeMedian(confirmedCycles.map((c) => c.elapsedDays!))
  const medianDurabilityHours =
    medianDurabilityDays !== null && medianDurabilityDays < 1
      ? computeMedian(confirmedCycles.map((c) => c.elapsedHours ?? (c.elapsedDays ?? 0) * 24))
      : null

  const observedRecurrenceRatePct =
    eligibleCycles > 0 ? Math.round((confirmedCycles.length / eligibleCycles) * 1000) / 10 : null

  const confirmedCycleRepairIds = new Set(confirmedCycles.map((c) => c.repairId))
  const expStats = computeRepairExpenditureStats(allRepairs, confirmedCycleRepairIds)
  const totalRecordedExpenditureInr = expStats.totalRecordedExpenditureInr
  const repairsWithExpenditure = allRepairs.filter((r) => r.expenditureInr !== null).length

  // Monthly trends (complaints, repairs, recurrences, expenditure) in IST
  const trendMap = new Map<
    string,
    {
      period: string
      label: string
      complaints: number
      uniqueDefects: number
      repairsSubmitted: number
      approvedRepairs: number
      confirmedRecurrences: number
      expenditureInr: number
    }
  >()
  const ensureBucket = (d: Date) => {
    const period = istMonthDay.format(d).slice(0, 7)
    let bucket = trendMap.get(period)
    if (!bucket) {
      bucket = {
        period,
        label: istMonthLabel.format(d),
        complaints: 0,
        uniqueDefects: 0,
        repairsSubmitted: 0,
        approvedRepairs: 0,
        confirmedRecurrences: 0,
        expenditureInr: 0,
      }
      trendMap.set(period, bucket)
    }
    return bucket
  }

  for (const r of allReports) ensureBucket(r.observedAt).complaints += 1
  for (const d of allDefects) ensureBucket(d.createdAt).uniqueDefects += 1
  for (const r of allRepairs) {
    const b = ensureBucket(r.completedAt)
    b.repairsSubmitted += 1
    b.expenditureInr += r.expenditureInr ?? 0
    if (r.status === 'APPROVED') b.approvedRepairs += 1
  }
  const { fromDate, toDate } = dateBounds(rawFilters)
  for (const c of allCycles) {
    if (!c.firstObservedAt) continue
    const observed = new Date(c.firstObservedAt)
    if ((fromDate && observed < fromDate) || (toDate && observed > toDate)) continue
    ensureBucket(observed).confirmedRecurrences += 1
  }
  const monthlyTrends = [...trendMap.values()].sort((a, b) => a.period.localeCompare(b.period))

  // Repair completion distribution
  const repairDenominator = allRepairs.length
  const pct = (num: number, denom: number) =>
    denom > 0 ? Math.round((num / denom) * 1000) / 10 : 0

  const completionDistribution: AnalyticsOverviewData['completionDistribution'] = [
    {
      status: 'APPROVED',
      label: 'Approved',
      count: approvedRepairs.length,
      denominator: repairDenominator,
      sharePct: pct(approvedRepairs.length, repairDenominator),
    },
    {
      status: 'SUBMITTED',
      label: 'Pending verification',
      count: pendingRepairs.length,
      denominator: repairDenominator,
      sharePct: pct(pendingRepairs.length, repairDenominator),
    },
    {
      status: 'REJECTED',
      label: 'Rejected / Rework',
      count: rejectedRepairs.length,
      denominator: repairDenominator,
      sharePct: pct(rejectedRepairs.length, repairDenominator),
    },
  ]

  // Damage category distribution
  const catMap = new Map<string, { count: number; openCount: number }>()
  for (const d of allDefects) {
    const cur = catMap.get(d.category) ?? { count: 0, openCount: 0 }
    cur.count += 1
    if (d.status !== 'REPAIRED') cur.openCount += 1
    catMap.set(d.category, cur)
  }
  const defectDenominator = allDefects.length
  const categoryDistribution = [...catMap.entries()]
    .map(([category, v]) => ({
      category,
      count: v.count,
      openCount: v.openCount,
      denominator: defectDenominator,
      sharePct: pct(v.count, defectDenominator),
    }))
    .sort((a, b) => b.count - a.count)

  // Road health distribution
  const healthBands: { band: string; range: string; match: (score: number | null) => boolean }[] = [
    { band: 'Good', range: '85–100', match: (s) => s !== null && s >= 85 },
    { band: 'Satisfactory', range: '70–84', match: (s) => s !== null && s >= 70 && s < 85 },
    { band: 'Needs Attention', range: '50–69', match: (s) => s !== null && s >= 50 && s < 70 },
    { band: 'Poor', range: '30–49', match: (s) => s !== null && s >= 30 && s < 50 },
    { band: 'Critical', range: '0–29', match: (s) => s !== null && s < 30 },
    { band: 'Insufficient data', range: 'N/A', match: (s) => s === null },
  ]
  const roadDenominator = siteEntries.length
  const healthDistribution = healthBands.map((b) => {
    const count = siteEntries.filter((e) => b.match(e.healthBreakdown.score)).length
    return {
      band: b.band,
      range: b.range,
      count,
      denominator: roadDenominator,
      sharePct: pct(count, roadDenominator),
    }
  })

  // Location-wise recorded expenditure
  const cityMap = new Map<
    string,
    {
      city: string
      expenditureInr: number
      repairsWithCost: number
      totalRepairs: number
      approvedRepairs: number
      reports: number
      confirmedRecurrences: number
    }
  >()
  for (const e of siteEntries) {
    const cur = cityMap.get(e.city) ?? {
      city: e.city,
      expenditureInr: 0,
      repairsWithCost: 0,
      totalRepairs: 0,
      approvedRepairs: 0,
      reports: 0,
      confirmedRecurrences: 0,
    }
    cur.reports += e.matchingReports.length
    cur.totalRepairs += e.matchingRepairs.length
    cur.approvedRepairs += e.matchingRepairs.filter((r) => r.status === 'APPROVED').length
    cur.confirmedRecurrences += e.confirmedRecurrences
    for (const r of e.matchingRepairs) {
      if (r.expenditureInr !== null) {
        cur.expenditureInr += r.expenditureInr
        cur.repairsWithCost += 1
      }
    }
    cityMap.set(e.city, cur)
  }
  const cityExpenditure = [...cityMap.values()].sort(
    (a, b) => b.expenditureInr - a.expenditureInr || b.approvedRepairs - a.approvedRepairs,
  )

  // Most frequently repaired roads
  const frequentRoads = siteEntries
    .filter((e) => e.matchingRepairs.length > 0)
    .map((e) => {
      const approved = e.matchingRepairs.filter((r) => r.status === 'APPROVED')
      const confirmed = e.matchingCycles.filter(
        (c) => c.recurrenceCount === 1 && c.elapsedDays !== null,
      )
      return {
        siteId: e.sitePayload.id as string,
        road: e.sitePayload.road as string,
        city: e.city,
        landmark: (e.sitePayload.landmark as string | null) ?? null,
        approvedRepairs: approved.length,
        totalRepairs: e.matchingRepairs.length,
        confirmedRecurrences: e.confirmedRecurrences,
        recordedExpenditureInr: e.recordedExpenditureInr,
        medianDurabilityDays: computeMedian(confirmed.map((c) => c.elapsedDays!)),
        durabilitySampleSize: confirmed.length,
        healthScore: e.healthBreakdown.score,
        healthLabel: e.healthBreakdown.label,
      }
    })
    .sort(
      (a, b) =>
        b.totalRepairs - a.totalRepairs ||
        b.confirmedRecurrences - a.confirmedRecurrences ||
        b.recordedExpenditureInr - a.recordedExpenditureInr,
    )
    .slice(0, 10)

  // Most overdue inspections
  const overdueInspections = siteEntries
    .flatMap((e) =>
      e.matchingInspections
        .filter((ins) => ins.inspectedAt === null && ins.scheduledAt.getTime() < now.getTime())
        .map((ins) => {
          const def = e.matchingDefects.find((d) => d.id === ins.defectId)
          const diffMs = Math.max(0, now.getTime() - ins.scheduledAt.getTime())
          const overdueHours = Math.max(1, Math.floor(diffMs / MS_PER_HOUR))
          const overdueDays = Math.floor(diffMs / MS_PER_DAY)
          return {
            inspectionId: ins.id,
            defectId: ins.defectId,
            siteId: e.sitePayload.id as string,
            road: e.sitePayload.road as string,
            city: e.city,
            category: def?.category ?? 'Road defect',
            severity: (def?.severity ?? e.severity) as Severity,
            inspectorName: includeContractors ? ins.inspector.name : 'Assigned inspector',
            scheduledAt: ins.scheduledAt.toISOString(),
            overdueDays,
            overdueHours,
            overdueLabel:
              overdueDays >= 1
                ? `${overdueDays} day${overdueDays === 1 ? '' : 's'} overdue`
                : `${overdueHours} hour${overdueHours === 1 ? '' : 's'} overdue`,
            riskScore: e.inspectionRisk.score,
            riskLevel: e.inspectionRisk.level,
          }
        }),
    )
    .sort((a, b) => b.overdueHours - a.overdueHours || b.riskScore - a.riskScore)

  // Road scores + inspection risk inventory
  const roadScores = siteEntries
    .map((e) => ({
      siteId: e.sitePayload.id as string,
      road: e.sitePayload.road as string,
      city: e.city,
      landmark: (e.sitePayload.landmark as string | null) ?? null,
      origin: e.sitePayload.origin as 'seeded' | 'submitted',
      severity: e.severity,
      totalReports: e.matchingReports.length,
      uniqueDefects: e.matchingDefects.length,
      openDefects: e.matchingDefects.filter((d) => d.status !== 'REPAIRED').length,
      approvedRepairs: e.matchingRepairs.filter((r) => r.status === 'APPROVED').length,
      confirmedRecurrences: e.confirmedRecurrences,
      recordedExpenditureInr: e.recordedExpenditureInr,
      healthBreakdown: e.healthBreakdown,
      inspectionRisk: e.inspectionRisk,
    }))
    .sort((a, b) => {
      if (b.inspectionRisk.score !== a.inspectionRisk.score) {
        return b.inspectionRisk.score - a.inspectionRisk.score
      }
      const sa = a.healthBreakdown.score ?? 101
      const sb = b.healthBreakdown.score ?? 101
      return sa - sb
    })

  const scoredRoads = roadScores.filter((r) => r.healthBreakdown.score !== null).length
  const insufficientDataRoads = roadScores.length - scoredRoads

  // Contractor analytics scorecard (only when authorized)
  let contractorAnalytics: ContractorAnalyticsItem[] | undefined
  if (includeContractors) {
    const dbContractors = await db.contractor.findMany({
      where: {
        dataset: data.dataset,
        ...(rawFilters.contractorId ? { id: rawFilters.contractorId } : {}),
      },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, city: true, origin: true, active: true },
    })

    contractorAnalytics = dbContractors.map((c) => {
      const assignedDefects = allDefects.filter((d) => d.contractorId === c.id)
      const repairsByFirm = allRepairs.filter((r) => r.contractorId === c.id)
      const approvedByFirm = repairsByFirm.filter((r) => r.status === 'APPROVED')
      const submittedByFirm = repairsByFirm.filter((r) => r.status === 'SUBMITTED')
      const rejectedByFirm = repairsByFirm.filter((r) => r.status === 'REJECTED')

      const defectIdsWithRepairSubmitted = new Set(submittedByFirm.map((r) => r.defectId))
      const unresolvedAssignedDefects = assignedDefects.filter(
        (d) =>
          ['ASSIGNED', 'IN_PROGRESS', 'REWORK'].includes(d.status) &&
          !defectIdsWithRepairSubmitted.has(d.id),
      ).length
      const pendingRepairsCount = submittedByFirm.length + unresolvedAssignedDefects

      const firmCycleIds = new Set(repairsByFirm.map((r) => r.id))
      const firmCycles = allCycles.filter((cyc) => firmCycleIds.has(cyc.repairId))
      const firmConfirmed = firmCycles.filter(
        (cyc) => cyc.recurrenceCount === 1 && cyc.elapsedDays !== null,
      )
      const firmUnderObs = firmCycles.filter(
        (cyc) => cyc.status === 'UNDER_OBSERVATION' || cyc.status === 'PENDING_OBSERVATION',
      ).length

      const eligible = approvedByFirm.length
      const sufficientEvidence = eligible >= 2
      const recurrenceRatePct =
        eligible > 0 ? Math.round((firmConfirmed.length / eligible) * 1000) / 10 : null

      const completionDurationsHours: number[] = []
      for (const rep of repairsByFirm) {
        const def = allDefects.find((d) => d.id === rep.defectId)
        const start = rep.startedAt ?? def?.createdAt ?? null
        if (start && rep.completedAt.getTime() > start.getTime()) {
          completionDurationsHours.push((rep.completedAt.getTime() - start.getTime()) / MS_PER_HOUR)
        }
      }
      const avgCompletionHours = completionDurationsHours.length
        ? Math.round(
            (completionDurationsHours.reduce((a, b) => a + b, 0) /
              completionDurationsHours.length) *
              10,
          ) / 10
        : null

      const firmExpenditure = repairsByFirm.reduce((s, r) => s + (r.expenditureInr ?? 0), 0)
      const firmExpCount = repairsByFirm.filter((r) => r.expenditureInr !== null).length
      const medDays = computeMedian(firmConfirmed.map((cyc) => cyc.elapsedDays!))
      const medHours =
        medDays !== null && medDays < 1
          ? computeMedian(
              firmConfirmed.map((cyc) => cyc.elapsedHours ?? (cyc.elapsedDays ?? 0) * 24),
            )
          : null

      const evidenceNote = sufficientEvidence
        ? `${eligible} completed approved cycle(s); ${firmUnderObs} still under observation (excluded from recurrence interval median).`
        : `Insufficient evidence (${eligible} eligible cycle(s); minimum 2 needed before comparative ranking).`

      return {
        id: c.id,
        name: c.name,
        city: c.city,
        origin: c.origin,
        active: c.active,
        assignedRepairs: assignedDefects.length,
        approvedRepairs: approvedByFirm.length,
        pendingRepairs: pendingRepairsCount,
        rejectedRepairs: rejectedByFirm.length,
        confirmedRepeatDamage: firmConfirmed.length,
        eligibleCycles: eligible,
        cyclesUnderObservation: firmUnderObs,
        observedRecurrenceRatePct: recurrenceRatePct,
        sufficientEvidence,
        avgCompletionHours,
        avgCompletionSampleSize: completionDurationsHours.length,
        recordedExpenditureInr: firmExpenditure,
        expenditureRecordedCount: firmExpCount,
        medianDurabilityDays: medDays,
        medianDurabilityHours: medHours,
        durabilitySampleSize: firmConfirmed.length,
        evidenceNote,
        _count: {
          defects: assignedDefects.length,
          repairs: approvedByFirm.length,
        },
      }
    })
  }

  return {
    dataset: data.dataset,
    generatedAt: now.toISOString(),
    filtersApplied: rawFilters,
    roads: data.allRoads,
    cityOptions: data.allCities,
    ...(data.contractors ? { contractors: data.contractors } : {}),
    overview: {
      totalRoads: siteEntries.length,
      scoredRoads,
      insufficientDataRoads,
      totalComplaints: allReports.length,
      uniqueDefects: allDefects.length,
      totalRepairs: allRepairs.length,
      approvedRepairs: approvedRepairs.length,
      pendingRepairs: pendingRepairs.length,
      rejectedRepairs: rejectedRepairs.length,
      eligibleCycles,
      cyclesUnderObservation,
      confirmedRecurrences: confirmedCycles.length,
      observedRecurrenceRatePct,
      medianDurabilityDays,
      medianDurabilityHours,
      durabilitySampleSize: confirmedCycles.length,
      totalRecordedExpenditureInr,
      repeatedRepairExpenditureInr: expStats.repeatedRepairExpenditureInr,
      recurrenceAssociatedExpenditureInr: expStats.recurrenceAssociatedExpenditureInr,
      repairsWithExpenditure,
      overdueInspectionCount: overdueInspections.length,
    },
    monthlyTrends,
    completionDistribution,
    categoryDistribution,
    healthDistribution,
    cityExpenditure,
    frequentRoads,
    overdueInspections,
    roadScores,
    ...(contractorAnalytics ? { contractorAnalytics } : {}),
    cities: cityExpenditure.map((c) => ({
      city: c.city,
      reports: c.reports,
      approved: c.approvedRepairs,
    })),
  }
}

function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
  if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"'
  return s
}

export function buildAnalyticsCsv(
  payload: AnalyticsOverviewData,
  scope: 'roads' | 'risk' | 'expenditure' | 'contractors',
  hackathon = false,
): string {
  const rows: unknown[][] = []
  if (scope === 'contractors' && payload.contractorAnalytics) {
    rows.push([
      'Contractor',
      'City',
      'Origin',
      'Assigned Defects',
      'Approved Repairs',
      'Pending Repairs',
      'Rejected Repairs',
      'Eligible Cycles',
      'Confirmed Repeat Damage',
      'Observed Recurrence Rate (%)',
      'Sufficient Evidence (>=2 cycles)',
      'Avg Completion Hours',
      'Median Durability Days',
      'Durability Sample Size',
      'Recorded Expenditure (INR)',
      'Note',
    ])
    for (const c of payload.contractorAnalytics) {
      rows.push([
        c.name,
        c.city,
        c.origin,
        c.assignedRepairs,
        c.approvedRepairs,
        c.pendingRepairs,
        c.rejectedRepairs,
        c.eligibleCycles,
        c.confirmedRepeatDamage,
        c.observedRecurrenceRatePct ?? 'N/A',
        c.sufficientEvidence ? 'Yes' : 'No',
        c.avgCompletionHours ?? 'N/A',
        c.medianDurabilityDays ?? 'N/A',
        c.durabilitySampleSize,
        c.recordedExpenditureInr,
        c.evidenceNote,
      ])
    }
  } else if (scope === 'expenditure') {
    rows.push([
      'City',
      'Recorded Expenditure (INR)',
      'Repairs With Cost',
      'Total Repairs',
      'Approved Repairs',
      'Reports',
      'Confirmed Recurrences',
    ])
    for (const c of payload.cityExpenditure) {
      rows.push([
        c.city,
        c.expenditureInr,
        c.repairsWithCost,
        c.totalRepairs,
        c.approvedRepairs,
        c.reports,
        c.confirmedRecurrences,
      ])
    }
  } else if (scope === 'risk') {
    rows.push([
      'Road',
      'City',
      'Risk Score (0-100)',
      'Risk Level',
      'Open Defects',
      'Confirmed Recurrences',
      'Explanation',
    ])
    for (const r of payload.roadScores) {
      rows.push([
        r.road,
        r.city,
        r.inspectionRisk.score,
        r.inspectionRisk.level,
        r.openDefects,
        r.confirmedRecurrences,
        r.inspectionRisk.summary,
      ])
    }
  } else {
    rows.push([
      'Road',
      'City',
      'Road Health Score (0-100)',
      'Condition Band',
      'Coverage Status',
      'Inspection Risk Score',
      'Inspection Risk Level',
      'Total Reports',
      'Unique Defects',
      'Open Defects',
      'Approved Repairs',
      'Confirmed Recurrences',
      'Recorded Expenditure (INR)',
      'Disclaimer',
    ])
    for (const r of payload.roadScores) {
      rows.push([
        r.road,
        r.city,
        r.healthBreakdown.score ?? 'Insufficient data',
        r.healthBreakdown.label,
        r.healthBreakdown.coverageStatus,
        r.inspectionRisk.score,
        r.inspectionRisk.level,
        r.totalReports,
        r.uniqueDefects,
        r.openDefects,
        r.approvedRepairs,
        r.confirmedRecurrences,
        r.recordedExpenditureInr,
        r.healthBreakdown.disclaimer,
      ])
    }
  }
  if (hackathon) rows.forEach((row, i) => row.unshift(i ? 'Hackathon Demo Data' : 'Dataset'))
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}
