import { z } from 'zod'

export const dataset = z.enum(['live', 'demo'])
export const origin = z.enum(['seeded', 'submitted'])
export const reportStatuses = z.enum(['PENDING', 'CONFIRMED', 'REJECTED', 'DUPLICATE'])
export const recurrenceStatuses = z.enum([
  'NONE',
  'PENDING_REVIEW',
  'CONFIRMED',
  'UNRELATED',
  'REJECTED',
])
export type RecurrenceStatus = z.infer<typeof recurrenceStatuses>
export const priorityBands = z.enum([
  'VERY_EARLY',
  'EARLY',
  'MODERATE',
  'LONG_TERM',
  'BASELINE',
])
export type PriorityBand = z.infer<typeof priorityBands>
export const severities = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
export type Severity = z.infer<typeof severities>
export const severityLabels: Record<Severity, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
}
export const workStatuses = z.enum([
  'OPEN',
  'ASSIGNED',
  'IN_PROGRESS',
  'AWAITING_REVIEW',
  'REWORK',
  'REPAIRED',
])
export type WorkStatus = z.infer<typeof workStatuses>
export const recurrenceFilterValues = z.enum([
  'ALL',
  'POSSIBLE',
  'CONFIRMED',
  'ANY',
  'NO_RECURRENCE',
  'VERY_EARLY',
  'EARLY',
  'MODERATE',
  'LONG_TERM',
])
export type RecurrenceFilter = z.infer<typeof recurrenceFilterValues>

export const repairClaimStatuses = z.enum(['SUBMITTED', 'APPROVED', 'REJECTED'])

export const sharedFilterSchema = z.object({
  inspection: z.literal('PENDING').optional(),
  q: z.string().trim().max(120).optional(),
  complaintId: z.string().trim().max(80).optional(),
  roadId: z.string().trim().max(80).optional(),
  landmark: z.string().trim().max(120).optional(),
  contractorName: z.string().trim().max(100).optional(),
  repairStatus: repairClaimStatuses.optional(),
  city: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  severity: severities.optional(),
  status: z.union([workStatuses, z.literal('ACTIVE')]).optional(),
  recurrence: recurrenceFilterValues.optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  contractorId: z.uuid().optional(),
  siteId: z.uuid().optional(),
})
export type SharedFilters = z.infer<typeof sharedFilterSchema>

export const inspectionRiskFactorSchema = z.object({
  key: z.string(),
  label: z.string(),
  points: z.number(),
  maxPoints: z.number(),
  evidence: z.string(),
})
export type InspectionRiskFactor = z.infer<typeof inspectionRiskFactorSchema>

export const inspectionRiskSchema = z.object({
  score: z.number().min(0).max(100),
  level: z.enum(['CRITICAL', 'HIGH', 'MODERATE', 'LOW']),
  summary: z.string(),
  methodologyNote: z.string(),
  factors: z.array(inspectionRiskFactorSchema),
})
export type InspectionRiskInfo = z.infer<typeof inspectionRiskSchema>

export const healthFactorSchema = z.object({
  key: z.enum(['severity', 'recurrence', 'delay', 'density', 'inspection']),
  label: z.string(),
  configuredWeight: z.number(),
  effectiveWeight: z.number(),
  rawScore: z.number().min(0).max(100).nullable(),
  contribution: z.number().nullable(),
  available: z.boolean(),
  summary: z.string(),
})
export type HealthFactor = z.infer<typeof healthFactorSchema>

export const healthBreakdownSchema = z.object({
  score: z.number().min(0).max(100).nullable(),
  label: z.string(),
  coverageStatus: z.enum(['ADEQUATE', 'LIMITED', 'INSUFFICIENT']),
  disclaimer: z.string(),
  duplicateReportsExcluded: z.number().int().nonnegative(),
  activeWeightTotal: z.number().nonnegative(),
  factors: z.array(healthFactorSchema),
})
export type HealthBreakdown = z.infer<typeof healthBreakdownSchema>

export const priorityInfoSchema = z.object({
  band: priorityBands,
  label: z.string(),
  rank: z.number(),
  reason: z.string(),
  elapsedDays: z.number().nullable(),
  elapsedHours: z.number().nullable(),
  priorConfirmedRecurrences: z.number(),
  riskScore: z.number().min(0).max(100).optional(),
  riskLevel: z.enum(['CRITICAL', 'HIGH', 'MODERATE', 'LOW']).optional(),
  riskFactors: z.array(inspectionRiskFactorSchema).optional(),
  methodologyNote: z.string().optional(),
})

export const siteSchema = z.object({
  id: z.uuid(),
  road: z.string(),
  city: z.string(),
  landmark: z.string().nullable(),
  direction: z.string().nullable().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  origin,
  severity: severities.optional(),
  categories: z.array(z.string()).optional(),
  workStatuses: z.array(workStatuses).optional(),
  totalReports: z.number().int().nonnegative().optional(),
  uniqueDefects: z.number().int().nonnegative().optional(),
  openDefects: z.number().int().nonnegative().optional(),
  approvedRepairs: z.number().int().nonnegative().optional(),
  confirmedRecurrences: z.number().int().nonnegative().optional(),
  pendingRecurrences: z.number().int().nonnegative().optional(),
  pendingInspections: z.number().int().nonnegative().optional(),
  latestObservedAt: z.string().nullable().optional(),
  latestRepairAt: z.string().nullable().optional(),
  medianDurabilityDays: z.number().nullable().optional(),
  priority: priorityInfoSchema.nullable().optional(),
  currentCondition: z.string().optional(),
  healthScore: z.number().min(0).max(100).nullable().optional(),
  healthLabel: z.string().optional(),
  healthBreakdown: healthBreakdownSchema.optional(),
  inspectionRisk: inspectionRiskSchema.optional(),
  recordedExpenditureInr: z.number().nonnegative().optional(),
  contractorIds: z.array(z.string()).optional(),
})

export const sitesSchema = z.object({
  dataset,
  sites: z.array(siteSchema),
  cities: z.array(z.string()).optional(),
  roadOptions: z.array(z.object({ id: z.uuid(), road: z.string(), city: z.string() })).optional(),
  contractors: z
    .array(z.object({ id: z.uuid(), name: z.string(), city: z.string() }))
    .optional(),
})

export const contractorAnalyticsItemSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  city: z.string(),
  origin,
  active: z.boolean(),
  assignedRepairs: z.number().int().nonnegative(),
  approvedRepairs: z.number().int().nonnegative(),
  pendingRepairs: z.number().int().nonnegative(),
  rejectedRepairs: z.number().int().nonnegative(),
  confirmedRepeatDamage: z.number().int().nonnegative(),
  eligibleCycles: z.number().int().nonnegative(),
  cyclesUnderObservation: z.number().int().nonnegative(),
  observedRecurrenceRatePct: z.number().nullable(),
  sufficientEvidence: z.boolean(),
  avgCompletionHours: z.number().nullable(),
  avgCompletionSampleSize: z.number().int().nonnegative(),
  recordedExpenditureInr: z.number().int().nonnegative(),
  expenditureRecordedCount: z.number().int().nonnegative(),
  medianDurabilityDays: z.number().nullable(),
  medianDurabilityHours: z.number().nullable(),
  durabilitySampleSize: z.number().int().nonnegative(),
  evidenceNote: z.string(),
  _count: z.object({ defects: z.number().int().nonnegative(), repairs: z.number().int().nonnegative() }),
})
export type ContractorAnalyticsItem = z.infer<typeof contractorAnalyticsItemSchema>

export const analyticsOverviewSchema = z.object({
  dataset,
  generatedAt: z.iso.datetime(),
  filtersApplied: sharedFilterSchema,
  roads: z.array(z.object({ id: z.uuid(), road: z.string(), city: z.string() })),
  cityOptions: z.array(z.string()),
  contractors: z
    .array(z.object({ id: z.uuid(), name: z.string(), city: z.string() }))
    .optional(),
  overview: z.object({
    totalRoads: z.number().int().nonnegative(),
    scoredRoads: z.number().int().nonnegative(),
    insufficientDataRoads: z.number().int().nonnegative(),
    totalComplaints: z.number().int().nonnegative(),
    uniqueDefects: z.number().int().nonnegative(),
    totalRepairs: z.number().int().nonnegative(),
    approvedRepairs: z.number().int().nonnegative(),
    pendingRepairs: z.number().int().nonnegative(),
    rejectedRepairs: z.number().int().nonnegative(),
    eligibleCycles: z.number().int().nonnegative(),
    cyclesUnderObservation: z.number().int().nonnegative(),
    confirmedRecurrences: z.number().int().nonnegative(),
    observedRecurrenceRatePct: z.number().nullable(),
    medianDurabilityDays: z.number().nullable(),
    medianDurabilityHours: z.number().nullable(),
    durabilitySampleSize: z.number().int().nonnegative(),
    totalRecordedExpenditureInr: z.number().int().nonnegative(),
    repeatedRepairExpenditureInr: z.number().int().nonnegative().optional(),
    recurrenceAssociatedExpenditureInr: z.number().int().nonnegative().optional(),
    repairsWithExpenditure: z.number().int().nonnegative(),
    overdueInspectionCount: z.number().int().nonnegative(),
  }),
  monthlyTrends: z.array(
    z.object({
      period: z.string(),
      label: z.string(),
      complaints: z.number().int().nonnegative(),
      uniqueDefects: z.number().int().nonnegative(),
      repairsSubmitted: z.number().int().nonnegative(),
      approvedRepairs: z.number().int().nonnegative(),
      confirmedRecurrences: z.number().int().nonnegative(),
      expenditureInr: z.number().int().nonnegative(),
    }),
  ),
  completionDistribution: z.array(
    z.object({
      status: z.enum(['APPROVED', 'SUBMITTED', 'REJECTED']),
      label: z.string(),
      count: z.number().int().nonnegative(),
      denominator: z.number().int().nonnegative(),
      sharePct: z.number(),
    }),
  ),
  categoryDistribution: z.array(
    z.object({
      category: z.string(),
      count: z.number().int().nonnegative(),
      openCount: z.number().int().nonnegative(),
      denominator: z.number().int().nonnegative(),
      sharePct: z.number(),
    }),
  ),
  healthDistribution: z.array(
    z.object({
      band: z.string(),
      range: z.string(),
      count: z.number().int().nonnegative(),
      denominator: z.number().int().nonnegative(),
      sharePct: z.number(),
    }),
  ),
  cityExpenditure: z.array(
    z.object({
      city: z.string(),
      expenditureInr: z.number().int().nonnegative(),
      repairsWithCost: z.number().int().nonnegative(),
      totalRepairs: z.number().int().nonnegative(),
      approvedRepairs: z.number().int().nonnegative(),
      reports: z.number().int().nonnegative(),
      confirmedRecurrences: z.number().int().nonnegative(),
    }),
  ),
  frequentRoads: z.array(
    z.object({
      siteId: z.uuid(),
      road: z.string(),
      city: z.string(),
      landmark: z.string().nullable(),
      approvedRepairs: z.number().int().nonnegative(),
      totalRepairs: z.number().int().nonnegative(),
      confirmedRecurrences: z.number().int().nonnegative(),
      recordedExpenditureInr: z.number().int().nonnegative(),
      medianDurabilityDays: z.number().nullable(),
      durabilitySampleSize: z.number().int().nonnegative(),
      healthScore: z.number().nullable(),
      healthLabel: z.string(),
    }),
  ),
  overdueInspections: z.array(
    z.object({
      inspectionId: z.uuid(),
      defectId: z.uuid(),
      siteId: z.uuid(),
      road: z.string(),
      city: z.string(),
      category: z.string(),
      severity: severities,
      inspectorName: z.string(),
      scheduledAt: z.iso.datetime(),
      overdueDays: z.number().int().nonnegative(),
      overdueHours: z.number().int().nonnegative(),
      overdueLabel: z.string(),
      riskScore: z.number().min(0).max(100),
      riskLevel: z.enum(['CRITICAL', 'HIGH', 'MODERATE', 'LOW']),
    }),
  ),
  roadScores: z.array(
    z.object({
      siteId: z.uuid(),
      road: z.string(),
      city: z.string(),
      landmark: z.string().nullable(),
      origin,
      severity: severities,
      totalReports: z.number().int().nonnegative(),
      uniqueDefects: z.number().int().nonnegative(),
      openDefects: z.number().int().nonnegative(),
      approvedRepairs: z.number().int().nonnegative(),
      confirmedRecurrences: z.number().int().nonnegative(),
      recordedExpenditureInr: z.number().int().nonnegative(),
      healthBreakdown: healthBreakdownSchema,
      inspectionRisk: inspectionRiskSchema,
    }),
  ),
  contractorAnalytics: z.array(contractorAnalyticsItemSchema).optional(),
  // Legacy keys preserved for existing admin dashboard consumers
  cities: z.array(
    z.object({
      city: z.string(),
      reports: z.number().int().nonnegative(),
      approved: z.number().int().nonnegative(),
    }),
  ),
})
export type AnalyticsOverviewData = z.infer<typeof analyticsOverviewSchema>

export const dashboardSchema = z.object({
  dataset,
  reports: z.int().nonnegative(),
  pending: z.int().nonnegative(),
  repairs: z.int().nonnegative(),
  roads: z.int().nonnegative(),
  totalDefects: z.int().nonnegative().optional(),
  openComplaints: z.int().nonnegative().optional(),
  awaitingVerification: z.int().nonnegative().optional(),
  verifiedRepairs: z.int().nonnegative().optional(),
  confirmedRecurrences: z.int().nonnegative().optional(),
  medianDurabilityDays: z.number().nullable().optional(),
  medianDurabilityHours: z.number().nullable().optional(),
  durabilitySampleSize: z.int().nonnegative().optional(),
  pendingInspections: z.int().nonnegative().optional(),
  recent: z.array(
    z.object({
      id: z.uuid(),
      origin,
      observedAt: z.iso.datetime(),
      status: reportStatuses,
      siteId: z.uuid().optional(),
      site: z.object({ road: z.string(), city: z.string() }),
    }),
  ),
  recentActivity: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        status: z.string(),
        role: z.string(),
        time: z.iso.datetime(),
        road: z.string(),
        city: z.string(),
        siteId: z.uuid(),
        defectId: z.uuid().nullable(),
        origin,
      }),
    )
    .optional(),
  locationDistribution: z
    .array(
      z.object({
        city: z.string(),
        reports: z.int().nonnegative(),
        defects: z.int().nonnegative(),
        openComplaints: z.int().nonnegative(),
        approvedRepairs: z.int().nonnegative(),
        confirmedRecurrences: z.int().nonnegative(),
      }),
    )
    .optional(),
  recurrenceTrends: z
    .array(
      z.object({
        period: z.string(),
        label: z.string(),
        reports: z.int().nonnegative(),
        confirmedRecurrences: z.int().nonnegative(),
        approvedRepairs: z.int().nonnegative(),
      }),
    )
    .optional(),
  priorityQueue: z
    .array(
      z.object({
        siteId: z.uuid(),
        road: z.string(),
        city: z.string(),
        landmark: z.string().nullable(),
        severity: severities,
        openDefects: z.int().nonnegative(),
        pendingInspections: z.int().nonnegative(),
        confirmedRecurrences: z.int().nonnegative(),
        defectId: z.uuid().nullable(),
        priority: priorityInfoSchema,
      }),
    )
    .optional(),
  cities: z.array(z.string()).optional(),
  roadOptions: z.array(z.object({ id: z.uuid(), road: z.string(), city: z.string() })).optional(),
  contractors: z
    .array(z.object({ id: z.uuid(), name: z.string(), city: z.string() }))
    .optional(),
})

export const healthSchema = z.object({
  database: z.boolean(),
  vision: z.boolean(),
  storage: z.boolean(),
  dataset,
  visionDetails: z
    .object({
      ready: z.boolean(),
      opencv: z.string().nullable(),
      detectorLoaded: z.boolean(),
      features: z.object({
        quality: z.boolean(),
        comparison: z.boolean(),
        reuseHash: z.boolean(),
      }),
      model: z
        .object({
          name: z.string(),
          source: z.string(),
          licence: z.string(),
          classes: z.array(z.string()),
          version: z.string(),
          inferenceRequirements: z.string(),
          inputSize: z.number(),
        })
        .nullable(),
    })
    .optional(),
})

export const roles = z.enum(['CITIZEN', 'MUNICIPAL_OFFICER', 'INSPECTOR', 'ADMINISTRATOR', 'CONTRACTOR'])
export type Role = z.infer<typeof roles>
export const roleNames: Record<Role, string> = {
  CONTRACTOR: 'Contractor',
  CITIZEN: 'Citizen',
  MUNICIPAL_OFFICER: 'Municipal Officer',
  INSPECTOR: 'Inspector',
  ADMINISTRATOR: 'Administrator',
}
export const nameSchema = z.string().trim().min(2, 'Enter at least two characters.').max(100)
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email('Enter a valid email address.'))
export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters.')
  .max(72)
  .refine(
    (s) => new TextEncoder().encode(s).length <= 72 && s.trim().length >= 10,
    'Use 10 or more characters and up to 72 bytes.',
  )
export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z
    .string()
    .min(1)
    .max(72)
    .refine((s) => new TextEncoder().encode(s).length <= 72),
})
export const registerSchema = z.strictObject({
  name: nameSchema,
  email: emailSchema.refine(
    (s) => !s.endsWith('@roadwatch.test'),
    'That domain is reserved for demonstrations.',
  ),
  password: passwordSchema,
})
export const profileSchema = z.strictObject({ name: nameSchema, city: z.string().trim().max(100) })
export const userSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  name: z.string(),
  city: z.string().nullable(),
  role: roles,
  origin,
  active: z.boolean(),
})
export type User = z.infer<typeof userSchema>
export const categories = [
  'Pothole',
  'Surface cracking',
  'Waterlogging',
  'Broken edge',
  'Other',
] as const

export const locationSchema = z.strictObject({
  city: nameSchema,
  road: nameSchema,
  landmark: z.string().trim().max(150),
  direction: z.string().trim().max(80).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
})
export const submissionModes = z.enum(['new', 'additional', 'distinct'])
export const reportSchema = z
  .strictObject({
    requestId: z.uuid(),
    category: z.enum(categories),
    severity: severities.optional(),
    description: z.string().trim().min(10).max(1000),
    gpsAccuracy: z.number().min(0).max(5000).optional(),
    submissionMode: submissionModes.optional(),
    targetDefectId: z.uuid().optional(),
    predictedCategory: z.string().trim().max(80).optional(),
    manualCategoryOverride: z.boolean().optional(),
    location: z.union([
      locationSchema,
      z.strictObject({ siteId: z.uuid(), direction: z.string().trim().max(80).optional() }),
    ]),
  })
  .superRefine((value, ctx) => {
    if (value.submissionMode === 'additional' && !value.targetDefectId) {
      ctx.addIssue({
        code: 'custom',
        message: 'Select the existing complaint when adding additional evidence.',
        path: ['targetDefectId'],
      })
    }
  })
export const supportReportSchema = z.strictObject({
  notes: z.string().trim().max(500).optional(),
})
export const reviewOutcomes = z.enum([
  'CONFIRM_DAMAGE',
  'CONFIRM_RECURRENCE',
  'MARK_DUPLICATE',
  'MARK_UNRELATED',
  'REJECT_REPORT',
])
export type ReviewOutcome = z.infer<typeof reviewOutcomes>
export const reportReviewSchema = z
  .strictObject({
    outcome: reviewOutcomes,
    notes: z.string().trim().min(3).max(1000),
    duplicateOfId: z.uuid().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.outcome === 'MARK_DUPLICATE' && !value.duplicateOfId) {
      ctx.addIssue({
        code: 'custom',
        message: 'Choose the original report when marking a duplicate.',
        path: ['duplicateOfId'],
      })
    }
  })

export const decisionSchema = z.strictObject({
  decision: z.enum(['APPROVE', 'REJECT']),
  notes: z.string().trim().min(3).max(1000),
})
export const citizenFeedbackOutcomes = z.enum([
  'VISIBLE_IMPROVEMENT',
  'DAMAGE_REMAINS',
  'DAMAGE_RETURNED',
])
export type CitizenFeedbackOutcome = z.infer<typeof citizenFeedbackOutcomes>
export const citizenFeedbackOutcomeLabels: Record<CitizenFeedbackOutcome, string> = {
  VISIBLE_IMPROVEMENT: 'Visible improvement',
  DAMAGE_REMAINS: 'Damage remains',
  DAMAGE_RETURNED: 'Damage returned',
}
export const citizenFeedbackSchema = z.strictObject({
  repairId: z.uuid(),
  outcome: citizenFeedbackOutcomes,
  notes: z.string().trim().min(3).max(1000),
  requestReinspection: z.boolean().default(false),
})
export const repairDocumentTypes = z.enum([
  'WORK_ORDER',
  'WARRANTY_DOC',
  'COMPLETION_CERT',
  'INVOICE',
  'OTHER',
])
export type RepairDocumentType = z.infer<typeof repairDocumentTypes>
export type RepairDocumentSummary = {
  id: string
  docType: string
  fileName: string
  mimeType: string
  byteSize: number
  createdAt: string
}
export const warrantyUpdateSchema = z.strictObject({
  contractRef: z.string().trim().max(120).nullable().optional(),
  warrantyMonths: z.coerce.number().int().min(0).max(120).nullable().optional(),
  warrantyStartsAt: z.iso.datetime().nullable().optional(),
  warrantyExpiresAt: z.iso.datetime().nullable().optional(),
  expenditureInr: z.coerce.number().int().min(0).max(100000000).nullable().optional(),
})
export const imageAnalysisStatuses = z.enum([
  'PENDING',
  'COMPLETED',
  'UNAVAILABLE',
  'TIMEOUT',
  'FAILED',
])
export type ImageAnalysisStatus = z.infer<typeof imageAnalysisStatuses>
export const reuseReviewStatuses = z.enum([
  'NONE',
  'PENDING_REVIEW',
  'CONFIRMED_REUSE',
  'DISMISSED',
])
export type ReuseReviewStatus = z.infer<typeof reuseReviewStatuses>
export const detectionBoxSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  xNorm: z.number(),
  yNorm: z.number(),
  widthNorm: z.number(),
  heightNorm: z.number(),
  label: z.string(),
  mappedCategory: z.string(),
  confidence: z.number(),
})
export type DetectionBox = z.infer<typeof detectionBoxSchema>
export type ImageAnalysisSummary = {
  id: string
  width: number | null
  height: number | null
  blurScore: number | null
  brightness: number | null
  contrast: number | null
  overexposedRatio: number | null
  underexposedRatio: number | null
  usable: boolean | null
  qualityStatus: string | null
  recommendations: string[]
  analysisStatus: ImageAnalysisStatus
  analysisError: string | null
  analyzedAt: string | null
  detectorLoaded: boolean | null
  detectionStatus: string | null
  predictedCategory: string | null
  confidence: number | null
  detections: DetectionBox[] | null
  modelVersion: string | null
  reuseFlagged: boolean
  reuseReason: string | null
  matchedImageId: string | null
  reuseSimilarityScore: number | null
  reuseReviewStatus: ReuseReviewStatus
  reuseReviewedBy: { id: string; name: string } | null
  reuseReviewedAt: string | null
  reuseReviewNotes: string | null
}
export type VisionPreviewResponse = {
  visionAvailable: boolean
  analysisStatus: ImageAnalysisStatus
  analysisError: string | null
  width: number
  height: number
  blurScore: number | null
  brightness: number | null
  contrast: number | null
  overexposedRatio: number | null
  underexposedRatio: number | null
  usable: boolean | null
  qualityStatus: string | null
  recommendations: string[]
  detectorLoaded: boolean
  detectionStatus: string
  detectionMessage: string | null
  predictedCategory: string | null
  confidence: number | null
  detections: DetectionBox[]
  modelVersion: string | null
  modelInfo: {
    name: string
    source: string
    licence: string
    classes: string[]
    version: string
    inferenceRequirements: string
    inputSize: number
  } | null
  reuseFlagged: boolean
  reuseReason: string | null
  matchedImageId: string | null
  reuseSimilarityScore: number | null
}
export type PhotoComparisonResult = {
  aligned: boolean
  alignmentStatus: string
  compatibilityNote: string
  disclaimer: string
  changedAreaPercent: number | null
  diffOverlayDataUrl: string | null
  metrics: {
    goodMatches: number
    inliers: number
    inlierRatio: number
    brightnessDelta: number
    overlapPercent: number
  }
}
export const reuseReviewSchema = z.strictObject({
  status: z.enum(['CONFIRMED_REUSE', 'DISMISSED']),
  notes: z.string().trim().min(3).max(500),
})
export const comparePhotosSchema = z.strictObject({
  beforeImageId: z.uuid(),
  afterImageId: z.uuid(),
})
export const contractorSchema = z.strictObject({ name: nameSchema, city: nameSchema })
export const workLabels = {
  OPEN: 'Open',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'Repair started',
  AWAITING_REVIEW: 'Awaiting review',
  REWORK: 'Rework needed',
  REPAIRED: 'Repaired',
} as const
export const recurrenceLabels: Record<RecurrenceStatus, string> = {
  NONE: 'Standard observation',
  PENDING_REVIEW: 'Possible recurrence · Pending inspection',
  CONFIRMED: 'Confirmed recurrence',
  UNRELATED: 'Unrelated nearby damage',
  REJECTED: 'Rejected observation',
}
export type Site = z.infer<typeof siteSchema>
export type Contractor = {
  id: string
  name: string
  city: string
  active: boolean
  origin: 'seeded' | 'submitted'
}
export type Staff = Pick<User, 'id' | 'name'>
export type PriorityInfo = z.infer<typeof priorityInfoSchema>
export type RecurrenceAlertItem = {
  reportId: string
  defectId: string | null
  repairId: string
  cycleNumber: number
  status: 'PENDING_REVIEW' | 'CONFIRMED'
  previousRepairDate: string
  newObservationDate: string
  elapsedDays: number
  elapsedHours: number
  durationLabel: string
  priorityBand: PriorityBand
  priorityLabel: string
  priorityReason: string
  previousContractor: Contractor | null
  hasPreviousEvidence: boolean
  hasCurrentEvidence: boolean
  previousEvidenceImageId: string | null
  currentEvidenceImageId: string | null
  reviewNotes: string | null
  reviewedAt: string | null
  contractRef?: string | null
  warrantyMonths?: number | null
  warrantyExpiresAt?: string | null
  warrantyReviewRequired?: boolean
  warrantyNotice?: string | null
}
export type CaseReportItem = {
  id: string
  description: string
  observedAt: string
  status: z.infer<typeof reportStatuses>
  origin: 'seeded' | 'submitted'
  severity: Severity | null
  gpsAccuracy: number | null
  direction: string | null
  possibleRecurrence: boolean
  recurrenceStatus: RecurrenceStatus
  linkedRepairId: string | null
  duplicateOfId: string | null
  reviewedAt: string | null
  reviewNotes: string | null
  predictedCategory?: string | null
  manualCategoryOverride?: boolean
  supportCount: number
  images: ImageAnalysisSummary[]
}
export type CaseRecord = {
  id: string
  category: string
  severity: Severity
  status: keyof typeof workLabels
  origin: 'seeded' | 'submitted'
  createdAt: string
  site: Site
  officer: Staff | null
  contractor: Contractor | null
  priority: PriorityInfo | null
  recurrenceAlerts: RecurrenceAlertItem[]
  siteReports?: { id: string; description: string; observedAt: string; status: string }[]
  reports: CaseReportItem[]
  repairs: {
    id: string
    origin: 'seeded' | 'submitted'
    startedAt: string | null
    completedAt: string
    notes: string
    expenditureInr?: number | null
    contractRef?: string | null
    warrantyMonths?: number | null
    warrantyStartsAt?: string | null
    warrantyExpiresAt?: string | null
    warrantyReviewRequired?: boolean
    warrantyNotice?: string | null
    documents?: RepairDocumentSummary[]
    status: 'APPROVED' | 'REJECTED' | 'SUBMITTED'
    contractor: Contractor | null
    images: ImageAnalysisSummary[]
    verifications: {
      role: Role
      decision: 'APPROVE' | 'REJECT'
      citizenOutcome?: CitizenFeedbackOutcome | null
      requestedReinspection?: boolean
      evidenceImageId?: string | null
      notes: string
      createdAt: string
      reviewerId: string
    }[]
  }[]
  inspections: {
    id: string
    scheduledAt: string
    inspectedAt: string | null
    intervalDays?: number | null
    inspectionKind?: string | null
    notes?: string | null
    findings: string | null
    inspector: Staff
  }[]
}
export type WorkData = {
  cases: CaseRecord[]
  contractors: Contractor[]
  inspectors: Staff[]
  officers: Staff[]
}
export type RepairCycleSummary = {
  cycleNumber: number
  repairId: string
  origin: 'seeded' | 'submitted'
  completedAt: string
  startedAt: string | null
  contractor: Contractor | null
  notes: string
  expenditureInr?: number | null
  contractRef?: string | null
  warrantyMonths?: number | null
  warrantyStartsAt?: string | null
  warrantyExpiresAt?: string | null
  warrantyReviewRequired?: boolean
  warrantyNotice?: string | null
  status: 'NO_RECURRENCE_RECORDED' | 'UNDER_OBSERVATION' | 'PENDING_OBSERVATION' | 'RECURRENCE_CONFIRMED'
  recurrenceCount: 0 | 1
  firstObservedAt: string | null
  observationWindowEnd: string | null
  elapsedDays: number | null
  elapsedHours: number | null
  durationLabel: string | null
  priorityBand: PriorityBand | null
  priorityLabel: string | null
  confirmedReportId: string | null
}
export type TimelineEventKind =
  | 'INITIAL_COMPLAINT'
  | 'LINKED_COMPLAINT'
  | 'OFFICER_REVIEW'
  | 'CONTRACTOR_ASSIGNMENT'
  | 'REPAIR_STARTED'
  | 'COMPLETION_EVIDENCE'
  | 'INSPECTION_RESULT'
  | 'CITIZEN_FEEDBACK'
  | 'RECURRENCE_OBSERVATION'
  | 'RECURRENCE_CONFIRMATION'
  | 'SUBSEQUENT_REPAIR'
export type TimelineEvent = {
  id: string
  kind: TimelineEventKind
  time: string
  title: string
  status: string
  role: string
  origin: 'seeded' | 'submitted'
  details: string | null
  defectId: string | null
  cycleNumber: number | null
  hasEvidence: boolean
  evidenceImageId: string | null
}
export type RoadIdentitySummary = {
  id: string
  road: string
  landmark: string | null
  direction: string | null
  city: string
  latitude: number
  longitude: number
  origin: 'seeded' | 'submitted'
  firstReportedAt: string | null
  lastUpdatedAt?: string | null
  firstReportedIssue?: {
    observedAt: string
    category: string
    severity: Severity | null
    summary: string
  } | null
  totalComplaints: number
  uniqueDefectCount: number
  confirmedRecurringCount: number
  pendingRecurrenceCount: number
  approvedRepairCount: number
  currentCondition: string
  priority: PriorityInfo | null
  healthBreakdown?: HealthBreakdown
  inspectionRisk?: InspectionRiskInfo
  recordedExpenditureInr?: number
  repeatedRepairExpenditureInr?: number
  recurrenceAssociatedExpenditureInr?: number
  medianDurabilityDays?: number | null
  medianDurabilityHours?: number | null
  durabilitySampleSize?: number
  cyclesUnderObservation?: number
  warrantyReviewCount?: number
  contractors: Contractor[]
  inspections: {
    id: string
    scheduledAt: string
    inspectedAt: string | null
    intervalDays?: number | null
    inspectionKind?: string | null
    findings: string | null
    defectId: string
  }[]
}
export type InspectionListItem = {
  id: string
  defectId: string
  siteId: string
  road: string
  city: string
  category: string
  severity: Severity
  inspector: Staff
  scheduledAt: string
  inspectedAt: string | null
  intervalDays: number | null
  inspectionKind: string
  notes: string | null
  findings: string | null
  status: 'UPCOMING' | 'OVERDUE' | 'COMPLETED'
  overdueLabel: string | null
}
export type InspectionsViewData = {
  upcoming: InspectionListItem[]
  overdue: InspectionListItem[]
  completed: InspectionListItem[]
  counts: { upcoming: number; overdue: number; completed: number }
}
export type AccountabilityQueueData = {
  dataset: 'live' | 'demo'
  generatedAt: string
  earlyRecurrenceAlerts: Array<{
    reportId: string
    defectId: string | null
    siteId: string
    road: string
    city: string
    cycleNumber: number
    status: 'PENDING_REVIEW' | 'CONFIRMED'
    durationLabel: string
    priorityBand: PriorityBand
    priorityLabel: string
    contractorName: string | null
    observedAt: string
  }>
  warrantyReviewCases: Array<{
    repairId: string
    defectId: string | null
    siteId: string
    road: string
    city: string
    cycleNumber: number
    contractorName: string | null
    contractRef: string | null
    completedAt: string
    warrantyExpiresAt: string
    confirmedAt: string
    expenditureInr: number | null
    notice: string
  }>
  overdueInspections: InspectionListItem[]
  repeatedlyRepairedLocations: Array<{
    siteId: string
    road: string
    city: string
    approvedRepairs: number
    totalRepairs: number
    confirmedRecurrences: number
    totalExpenditureInr: number
    repeatedExpenditureInr: number
    healthScore: number | null
    healthLabel: string
  }>
  unverifiedRepairClaims: Array<{
    repairId: string
    defectId: string | null
    siteId: string
    road: string
    city: string
    contractorName: string | null
    completedAt: string
    expenditureInr: number | null
    contractRef: string | null
    notes: string
    waitingHours: number
  }>
  auditHistory: Array<{
    id: string
    action: string
    time: string
    actorRole: Role
    road: string | null
    city: string | null
    defectId: string | null
    details: string | null
  }>
}
export type PublicHistory = {
  site: Site
  events: { time: string; title: string; origin: 'seeded' | 'submitted' }[]
  summary: RoadIdentitySummary
  cycles: RepairCycleSummary[]
  recurrenceAlerts: RecurrenceAlertItem[]
  timeline: TimelineEvent[]
}
export type NearbyCandidate = {
  site: Site
  distanceMetres: number
  similarityScore: number
  matchReasons: string[]
  directionConflict: boolean
  unresolvedDefects: {
    defectId: string
    category: string
    severity: Severity
    status: keyof typeof workLabels
    reportId: string
    description: string
    observedAt: string
    supportCount: number
    alreadySupported: boolean
    direction: string | null
  }[]
  recentApprovedRepair: {
    repairId: string
    completedAt: string
    contractorName: string | null
    elapsedLabel: string
    priorityLabel: string
  } | null
}
export type NearbyResponse = {
  baseRadiusMetres: number
  effectiveRadiusMetres: number
  hasSimilarDamage: boolean
  candidates: NearbyCandidate[]
}
export type DashboardData = z.infer<typeof dashboardSchema>
export type SitesData = z.infer<typeof sitesSchema>

export const notificationCategories = z.enum([
  'COMPLAINT_UPDATE',
  'ASSIGNMENT_CHANGE',
  'REPAIR_COMPLETION',
  'INSPECTION_RESULT',
  'RECURRENCE_ALERT',
  'FOLLOW_UP_REMINDER',
  'WARRANTY_REVIEW',
  'SYSTEM',
])
export type NotificationCategory = z.infer<typeof notificationCategories>

export type NotificationItem = {
  id: string
  message: string
  category: NotificationCategory
  actionUrl: string | null
  defectId: string | null
  readAt: string | null
  createdAt: string
}

export type NotificationCentreData = {
  hasMore: boolean
  unreadCount: number
  items: NotificationItem[]
  followUpReminders: Array<{
    inspectionId: string
    defectId: string
    siteId: string
    road: string
    city: string
    scheduledAt: string
    overdue: boolean
    intervalDays: number | null
    label: string
  }>
  warrantyReminders: Array<{
    repairId: string
    defectId: string | null
    siteId: string
    road: string
    city: string
    contractRef: string | null
    warrantyExpiresAt: string
    notice: string
  }>
}

export type PublicTrackItem = {
  complaintId: string
  trackingCode: string
  roadCode: string
  siteId: string
  road: string
  city: string
  landmark: string | null
  direction: string | null
  latitude: number
  longitude: number
  category: string
  severity: Severity
  status: keyof typeof workLabels
  origin: 'seeded' | 'submitted'
  reportedAt: string
  updatedAt: string
  contractorName: string | null
  approvedRepairs: number
  latestRepairAt: string | null
  latestRepairStatus: 'SUBMITTED' | 'APPROVED' | 'REJECTED' | null
  recordedExpenditureInr: number
  confirmedRecurrence: boolean
  pendingRecurrence: boolean
  observedDurabilityLabel: string | null
  warrantyReviewRequired: boolean
  warrantyNotice: string | null
  healthScore: number | null
  healthLabel: string
  milestones: Array<{
    time: string
    title: string
    status: string
  }>
  passportPath: string
  publicPdfPath: string
}

export type PublicTrackResponse = {
  query: string
  dataset: 'live' | 'demo'
  results: PublicTrackItem[]
}

export type DemoStoryState = {
  available: boolean
  dataset: 'demo' | 'live'
  storyRoadId: string | null
  storyDefectId: string | null
  currentStep: number
  completedSteps: number[]
  summary: string
  steps: Array<{
    step: number
    title: string
    description: string
    done: boolean
    timestamp: string | null
  }>
  warrantyNotice: string | null
  observedDurationLabel: string | null
  links: {
    passport: string | null
    track: string | null
    accountability: string
    notifications: string
    pdfPublic: string | null
  }
}
