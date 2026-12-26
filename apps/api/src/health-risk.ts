import type {
  HealthBreakdown,
  HealthFactor,
  InspectionRiskFactor,
  InspectionRiskInfo,
  Severity,
} from '@roadwatch/contracts'
import type { Config } from './config.js'

export type HealthWeights = {
  severity: number
  recurrence: number
  delay: number
  density: number
  inspection: number
}

export function healthWeightsFromConfig(config: Config): HealthWeights {
  return {
    severity: config.HEALTH_WEIGHT_SEVERITY,
    recurrence: config.HEALTH_WEIGHT_RECURRENCE,
    delay: config.HEALTH_WEIGHT_DELAY,
    density: config.HEALTH_WEIGHT_DENSITY,
    inspection: config.HEALTH_WEIGHT_INSPECTION,
  }
}

export function healthLabelForScore(score: number | null): string {
  if (score === null) return 'Unavailable (Insufficient data)'
  if (score >= 85) return 'Good'
  if (score >= 70) return 'Satisfactory'
  if (score >= 50) return 'Needs Attention'
  if (score >= 30) return 'Poor'
  return 'Critical'
}

export const HEALTH_SCORE_DISCLAIMER =
  'Prototype report-based road condition indicator derived from persisted complaints, repairs, recurrences, and inspection records; not a certified engineering assessment.'

export const RISK_METHODOLOGY_NOTE =
  'Deterministic rule-based inspection risk index summing 6 documented operational factors (0–100 points); does not use machine learning probabilities.'

const clamp = (min: number, max: number, v: number) => Math.max(min, Math.min(max, v))

export function computeRoadHealthBreakdown(params: {
  now?: Date
  weights?: HealthWeights
  defects: { id: string; severity: Severity; status: string; createdAt: Date }[]
  reports: {
    id: string
    defectId: string | null
    status: string
    observedAt: Date
    recurrenceStatus: string
  }[]
  repairs: {
    id: string
    status: string
    completedAt: Date
    verifications: { decision: string }[]
  }[]
  inspections: { id: string; scheduledAt: Date; inspectedAt: Date | null }[]
  confirmedRecurrences: number
  pendingRecurrences: number
  earlyConfirmedRecurrences?: number
}): HealthBreakdown {
  const now = params.now ?? new Date()
  const weights = params.weights ?? {
    severity: 30,
    recurrence: 25,
    delay: 20,
    density: 15,
    inspection: 10,
  }

  const duplicateReportsExcluded = params.reports.filter((r) => r.status === 'DUPLICATE').length
  const validReports = params.reports.filter(
    (r) => r.status !== 'DUPLICATE' && r.status !== 'REJECTED',
  )

  // Deduplicate defects so multiple duplicate reports against one defect never inflate burden.
  const uniqueDefects = params.defects.filter((d) => {
    const linked = params.reports.filter((r) => r.defectId === d.id)
    return !linked.length || linked.some((r) => r.status === 'PENDING' || r.status === 'CONFIRMED')
  })
  const unresolvedDefects = uniqueDefects.filter((d) => d.status !== 'REPAIRED')
  const approvedRepairs = params.repairs.filter((r) => r.status === 'APPROVED')
  const rejectedRepairs = params.repairs.filter((r) => r.status === 'REJECTED')
  const completedInspections = params.inspections.filter((i) => i.inspectedAt !== null)
  const overduePendingInspections = params.inspections.filter(
    (i) => i.inspectedAt === null && i.scheduledAt.getTime() < now.getTime(),
  ).length
  const allVerifications = params.repairs.flatMap((r) => r.verifications)

  const confirmedSignals =
    uniqueDefects.filter(
      (d) =>
        d.status !== 'OPEN' ||
        validReports.some((r) => r.defectId === d.id && r.status === 'CONFIRMED'),
    ).length +
    params.repairs.length +
    completedInspections.length

  const insufficientCoverage =
    (uniqueDefects.length === 0 && validReports.length === 0 && params.repairs.length === 0) ||
    (confirmedSignals === 0 &&
      params.repairs.length === 0 &&
      completedInspections.length === 0 &&
      validReports.length <= 1)

  if (insufficientCoverage) {
    const emptyFactors: HealthFactor[] = [
      {
        key: 'severity',
        label: 'Unresolved defect severity',
        configuredWeight: weights.severity,
        effectiveWeight: 0,
        rawScore: null,
        contribution: null,
        available: false,
        summary: 'Insufficient verified observations to score severity burden.',
      },
      {
        key: 'recurrence',
        label: 'Confirmed recurrence history',
        configuredWeight: weights.recurrence,
        effectiveWeight: 0,
        rawScore: null,
        contribution: null,
        available: false,
        summary: 'No completed repair cycles or verified recurrence history yet.',
      },
      {
        key: 'delay',
        label: 'Outstanding repair delays',
        configuredWeight: weights.delay,
        effectiveWeight: 0,
        rawScore: null,
        contribution: null,
        available: false,
        summary: 'Insufficient confirmed backlog history.',
      },
      {
        key: 'density',
        label: 'Active defect density',
        configuredWeight: weights.density,
        effectiveWeight: 0,
        rawScore: null,
        contribution: null,
        available: false,
        summary: 'Insufficient verified observations to establish active density.',
      },
      {
        key: 'inspection',
        label: 'Verified inspection findings',
        configuredWeight: weights.inspection,
        effectiveWeight: 0,
        rawScore: null,
        contribution: null,
        available: false,
        summary: 'No inspections or repair verifications recorded yet.',
      },
    ]
    return {
      score: null,
      label: healthLabelForScore(null),
      coverageStatus: 'INSUFFICIENT',
      disclaimer: HEALTH_SCORE_DISCLAIMER,
      duplicateReportsExcluded,
      activeWeightTotal: 0,
      factors: emptyFactors,
    }
  }

  // Factor 1: Unresolved defect severity (30%)
  const severityPenalty: Record<Severity, number> = {
    CRITICAL: 92,
    HIGH: 72,
    MEDIUM: 46,
    LOW: 20,
  }
  const severityOrder: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']
  let severityRaw = 100
  let severitySummary = 'No unresolved defects remaining on this road segment.'
  if (unresolvedDefects.length > 0) {
    const worst = severityOrder.find((s) => unresolvedDefects.some((d) => d.severity === s)) ?? 'MEDIUM'
    const extraMulti = Math.min(12, (unresolvedDefects.length - 1) * 5)
    severityRaw = clamp(0, 100, 100 - severityPenalty[worst] - extraMulti)
    severitySummary = `${unresolvedDefects.length} unresolved defect(s); highest severity is ${worst}.`
  }

  // Factor 2: Confirmed recurrence history (25%) — missing data if no approved repairs and no recurrence signal
  const earlyCount = params.earlyConfirmedRecurrences ?? 0
  const recurrenceAvailable =
    approvedRepairs.length > 0 || params.confirmedRecurrences > 0 || params.pendingRecurrences > 0
  let recurrenceRaw: number | null = null
  let recurrenceSummary = 'No completed repair cycles yet (weight redistributed).'
  if (recurrenceAvailable) {
    const deduction =
      params.confirmedRecurrences * 38 + earlyCount * 15 + params.pendingRecurrences * 12
    const stabilityBonus =
      params.confirmedRecurrences === 0 && params.pendingRecurrences === 0
        ? Math.min(6, approvedRepairs.length * 3)
        : 0
    recurrenceRaw = clamp(0, 100, 94 - deduction + stabilityBonus)
    recurrenceSummary = `${params.confirmedRecurrences} confirmed recurrence(s), ${params.pendingRecurrences} pending observation(s) across ${approvedRepairs.length} approved repair(s).`
  }

  // Factor 3: Outstanding repair delays (20%)
  let delayRaw = 100
  let delaySummary = 'No unresolved backlog or overdue inspections.'
  if (unresolvedDefects.length > 0) {
    const oldestMs = Math.min(
      ...unresolvedDefects.map((d) => {
        const linked = validReports.filter((r) => r.defectId === d.id)
        if (linked.length) return Math.min(...linked.map((r) => r.observedAt.getTime()))
        return d.createdAt.getTime()
      }),
    )
    const maxOpenDays = Math.max(0, Math.floor((now.getTime() - oldestMs) / 86_400_000))
    const agePenalty =
      maxOpenDays <= 2
        ? 6
        : maxOpenDays <= 7
          ? 20
          : maxOpenDays <= 14
            ? 42
            : maxOpenDays <= 30
              ? 68
              : Math.min(92, 68 + Math.floor((maxOpenDays - 30) * 0.8))
    const reworkPenalty = unresolvedDefects.filter((d) => d.status === 'REWORK').length * 10
    const overduePenalty = overduePendingInspections * 12
    delayRaw = clamp(0, 100, 100 - agePenalty - reworkPenalty - overduePenalty)
    delaySummary = `Oldest unresolved complaint is ${maxOpenDays} day(s) old${overduePendingInspections ? ` with ${overduePendingInspections} overdue inspection(s)` : ''}.`
  } else if (overduePendingInspections > 0) {
    delayRaw = clamp(0, 100, 100 - overduePendingInspections * 18)
    delaySummary = `All defects resolved, but ${overduePendingInspections} scheduled inspection(s) are overdue.`
  }

  // Factor 4: Active defect density (15%) — duplicates excluded
  const openCount = unresolvedDefects.length
  const densityRaw =
    openCount === 0
      ? 100
      : openCount === 1
        ? 75
        : openCount === 2
          ? 48
          : openCount === 3
            ? 24
            : 5
  const densitySummary = `${openCount} unique unresolved defect(s) (${duplicateReportsExcluded} duplicate report(s) excluded).`

  // Factor 5: Verified inspection findings (10%) — missing data if zero completed inspections & zero repair verifications
  const inspectionAvailable = completedInspections.length > 0 || allVerifications.length > 0
  let inspectionRaw: number | null = null
  let inspectionSummary = 'No completed field inspections or repair verifications yet (weight redistributed).'
  if (inspectionAvailable) {
    const approvals = allVerifications.filter((v) => v.decision === 'APPROVE').length
    const rejections = allVerifications.filter((v) => v.decision === 'REJECT').length
    inspectionRaw = clamp(
      0,
      100,
      82 +
        Math.min(18, approvals * 6 + completedInspections.length * 5) -
        rejections * 32 -
        rejectedRepairs.length * 10 -
        params.confirmedRecurrences * 14,
    )
    inspectionSummary = `${completedInspections.length} completed inspection(s), ${approvals} approval verification(s), ${rejections} rejection(s).`
  }

  const rawFactors: Array<{
    key: HealthFactor['key']
    label: string
    configuredWeight: number
    rawScore: number | null
    available: boolean
    summary: string
  }> = [
    {
      key: 'severity',
      label: 'Unresolved defect severity',
      configuredWeight: weights.severity,
      rawScore: severityRaw,
      available: true,
      summary: severitySummary,
    },
    {
      key: 'recurrence',
      label: 'Confirmed recurrence history',
      configuredWeight: weights.recurrence,
      rawScore: recurrenceRaw,
      available: recurrenceAvailable,
      summary: recurrenceSummary,
    },
    {
      key: 'delay',
      label: 'Outstanding repair delays',
      configuredWeight: weights.delay,
      rawScore: delayRaw,
      available: true,
      summary: delaySummary,
    },
    {
      key: 'density',
      label: 'Active defect density',
      configuredWeight: weights.density,
      rawScore: densityRaw,
      available: true,
      summary: densitySummary,
    },
    {
      key: 'inspection',
      label: 'Verified inspection findings',
      configuredWeight: weights.inspection,
      rawScore: inspectionRaw,
      available: inspectionAvailable,
      summary: inspectionSummary,
    },
  ]

  const activeWeightTotal = rawFactors.reduce(
    (sum, f) => sum + (f.available ? f.configuredWeight : 0),
    0,
  )

  let weightedScore = 0
  const factors: HealthFactor[] = rawFactors.map((f) => {
    if (!f.available || f.rawScore === null || activeWeightTotal === 0) {
      return {
        ...f,
        effectiveWeight: 0,
        contribution: null,
      }
    }
    const effectiveWeight = Math.round(((f.configuredWeight / activeWeightTotal) * 100) * 10) / 10
    const contribution = Math.round(((f.rawScore * f.configuredWeight) / activeWeightTotal) * 10) / 10
    weightedScore += (f.rawScore * f.configuredWeight) / activeWeightTotal
    return {
      ...f,
      effectiveWeight,
      contribution,
    }
  })

  const score = activeWeightTotal === 0 ? null : clamp(0, 100, Math.round(weightedScore))
  const label = healthLabelForScore(score)
  const coverageStatus =
    activeWeightTotal === 0 ? 'INSUFFICIENT' : activeWeightTotal >= 75 ? 'ADEQUATE' : 'LIMITED'

  return {
    score,
    label,
    coverageStatus,
    disclaimer: HEALTH_SCORE_DISCLAIMER,
    duplicateReportsExcluded,
    activeWeightTotal,
    factors,
  }
}

export function computeInspectionRisk(params: {
  now?: Date
  openDefects: { id: string; severity: Severity; status: string; createdAt: Date }[]
  reports: {
    id: string
    defectId: string | null
    status: string
    observedAt: Date
    reporterId?: string | null
    supporterIds?: string[]
    supportCount?: number
  }[]
  approvedRepairs: { completedAt: Date }[]
  overdueInspections: number
  confirmedRecurrences: number
  pendingRecurrences: number
  pendingIntervalDays: number | null
}): InspectionRiskInfo {
  const now = params.now ?? new Date()
  const validReports = params.reports.filter(
    (r) => r.status !== 'DUPLICATE' && r.status !== 'REJECTED',
  )

  // 1. Severity (0–25)
  const sevPtsMap: Record<Severity, number> = {
    CRITICAL: 25,
    HIGH: 18,
    MEDIUM: 10,
    LOW: 4,
  }
  const sevOrder: Severity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']
  const topSev = params.openDefects.length
    ? (sevOrder.find((s) => params.openDefects.some((d) => d.severity === s)) ?? 'MEDIUM')
    : null
  const severityPoints = topSev ? sevPtsMap[topSev] : 0
  const severityEvidence = topSev
    ? `Highest active severity is ${topSev} (${params.openDefects.length} open defect(s)).`
    : 'No unresolved defects currently active.'

  // 2. Recently completed repairs / post-repair observation window (0–25)
  let repairProximityPoints = 0
  let repairProximityEvidence = 'No post-repair failure window triggered.'
  if (params.pendingIntervalDays !== null) {
    if (params.pendingIntervalDays <= 30) {
      repairProximityPoints = 25
      repairProximityEvidence = `Pending observation reported ${params.pendingIntervalDays} day(s) after completed repair (0–30 day very early window).`
    } else if (params.pendingIntervalDays <= 90) {
      repairProximityPoints = 16
      repairProximityEvidence = `Pending observation reported ${params.pendingIntervalDays} day(s) after repair (31–90 day early window).`
    } else if (params.pendingIntervalDays <= 180) {
      repairProximityPoints = 9
      repairProximityEvidence = `Pending observation reported ${params.pendingIntervalDays} day(s) after repair (91–180 day moderate window).`
    } else {
      repairProximityPoints = 4
      repairProximityEvidence = `Pending observation reported ${params.pendingIntervalDays} day(s) after repair (>180 days).`
    }
  } else if (params.approvedRepairs.length > 0) {
    const latestRepair = Math.max(...params.approvedRepairs.map((r) => r.completedAt.getTime()))
    const daysSinceRepair = Math.max(0, Math.floor((now.getTime() - latestRepair) / 86_400_000))
    if (daysSinceRepair <= 30) {
      repairProximityPoints = 6
      repairProximityEvidence = `Recent approved repair completed ${daysSinceRepair} day(s) ago (under early observation).`
    } else {
      repairProximityEvidence = `Latest approved repair completed ${daysSinceRepair} day(s) ago with no new observation.`
    }
  }

  // 3. Pending recurrence observations (0–15)
  const pendingRecPoints =
    params.pendingRecurrences === 0 ? 0 : Math.min(15, 10 + (params.pendingRecurrences - 1) * 5)
  const pendingRecEvidence =
    params.pendingRecurrences > 0
      ? `${params.pendingRecurrences} unreviewed post-repair observation(s) awaiting inspection.`
      : 'No pending recurrence reviews.'

  // 4. Confirmed recurrence history (0–15)
  const confirmedRecPoints = Math.min(15, params.confirmedRecurrences * 7)
  const confirmedRecEvidence =
    params.confirmedRecurrences > 0
      ? `${params.confirmedRecurrences} confirmed recurrence cycle(s) on this road segment.`
      : 'No prior confirmed recurrences.'

  // 5. Outstanding complaint age & overdue inspections (0–12)
  let maxAgeDays = 0
  let agePoints = 0
  if (params.openDefects.length > 0) {
    const oldestMs = Math.min(
      ...params.openDefects.map((d) => {
        const linked = validReports.filter((r) => r.defectId === d.id)
        return linked.length
          ? Math.min(...linked.map((r) => r.observedAt.getTime()))
          : d.createdAt.getTime()
      }),
    )
    maxAgeDays = Math.max(0, Math.floor((now.getTime() - oldestMs) / 86_400_000))
    agePoints = maxAgeDays >= 30 ? 9 : maxAgeDays >= 14 ? 7 : maxAgeDays >= 5 ? 4 : 2
  }
  const overdueBonus =
    params.overdueInspections > 0 ? Math.min(4, params.overdueInspections * 3) : 0
  const ageTotalPoints = Math.min(12, agePoints + overdueBonus)
  const ageEvidence = params.openDefects.length
    ? `Oldest open complaint is ${maxAgeDays} day(s) old${params.overdueInspections ? `; ${params.overdueInspections} inspection(s) overdue` : ''}.`
    : params.overdueInspections > 0
      ? `${params.overdueInspections} inspection(s) past scheduled date.`
      : 'No aging complaint backlog.'

  // 6. Independent supporting reports / endorsements (0–8)
  const activeDefectIds = new Set(params.openDefects.map((d) => d.id))
  const activeValidReports = validReports.filter(
    (r) => !r.defectId || activeDefectIds.has(r.defectId),
  )
  // Historical self-support and repeated endorsements are not independent observations.
  const people = new Set(activeValidReports.map((r) => r.reporterId).filter(Boolean))
  let totalSupports = 0
  for (const report of activeValidReports) {
    if (!report.supporterIds) totalSupports += report.supportCount ?? 0
    for (const id of report.supporterIds ?? []) {
      if (!people.has(id)) totalSupports++
      people.add(id)
    }
  }
  const uniqueReporters = new Set(
    activeValidReports.map((r) => r.reporterId).filter((id): id is string => Boolean(id)),
  ).size
  const independentSignals = Math.max(0, totalSupports + Math.max(0, uniqueReporters - 1))
  const supportPoints = Math.min(8, independentSignals * 2)
  const supportEvidence =
    independentSignals > 0
      ? `${independentSignals} independent supporting endorsement(s) or distinct reporter observation(s).`
      : 'Single-source or baseline reporting only.'

  const factors: InspectionRiskFactor[] = [
    {
      key: 'severity',
      label: 'Defect severity',
      points: severityPoints,
      maxPoints: 25,
      evidence: severityEvidence,
    },
    {
      key: 'recent_repair',
      label: 'Recent repair proximity',
      points: repairProximityPoints,
      maxPoints: 25,
      evidence: repairProximityEvidence,
    },
    {
      key: 'pending_recurrence',
      label: 'Pending recurrence observations',
      points: pendingRecPoints,
      maxPoints: 15,
      evidence: pendingRecEvidence,
    },
    {
      key: 'confirmed_recurrence',
      label: 'Confirmed recurrence history',
      points: confirmedRecPoints,
      maxPoints: 15,
      evidence: confirmedRecEvidence,
    },
    {
      key: 'complaint_age',
      label: 'Outstanding age & overdue inspections',
      points: ageTotalPoints,
      maxPoints: 12,
      evidence: ageEvidence,
    },
    {
      key: 'supporting_reports',
      label: 'Independent supporting reports',
      points: supportPoints,
      maxPoints: 8,
      evidence: supportEvidence,
    },
  ]

  const score = clamp(
    0,
    100,
    factors.reduce((sum, f) => sum + f.points, 0),
  )
  const level: InspectionRiskInfo['level'] =
    score >= 65 ? 'CRITICAL' : score >= 45 ? 'HIGH' : score >= 25 ? 'MODERATE' : 'LOW'

  const activeReasons = factors
    .filter((f) => f.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 3)
    .map((f) => `${f.label.toLowerCase()} (${f.points}/${f.maxPoints} pts)`)

  const summary = activeReasons.length
    ? `Risk ${score}/100 (${level.toLowerCase()}) driven by ${activeReasons.join(', ')}.`
    : `Risk ${score}/100 (low): no active defects, pending recurrences, or overdue work.`

  return {
    score,
    level,
    summary,
    methodologyNote: RISK_METHODOLOGY_NOTE,
    factors,
  }
}
