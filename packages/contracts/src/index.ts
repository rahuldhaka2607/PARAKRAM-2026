import { z } from 'zod'

export const dataset = z.enum(['live', 'demo'])
export const origin = z.enum(['seeded', 'submitted'])
export const dashboardSchema = z.object({
  dataset,
  reports: z.int().nonnegative(),
  pending: z.int().nonnegative(),
  repairs: z.int().nonnegative(),
  roads: z.int().nonnegative(),
  recent: z.array(
    z.object({
      id: z.uuid(),
      origin,
      observedAt: z.iso.datetime(),
      status: z.enum(['PENDING', 'CONFIRMED', 'REJECTED', 'DUPLICATE']),
      site: z.object({ road: z.string(), city: z.string() }),
    }),
  ),
})
export const sitesSchema = z.object({
  dataset,
  sites: z.array(
    z.object({
      id: z.uuid(),
      road: z.string(),
      city: z.string(),
      landmark: z.string().nullable(),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      origin,
    }),
  ),
})
export const healthSchema = z.object({
  database: z.boolean(),
  vision: z.boolean(),
  storage: z.boolean(),
  dataset,
})

export const roles = z.enum(['CITIZEN', 'MUNICIPAL_OFFICER', 'INSPECTOR', 'ADMINISTRATOR'])
export type Role = z.infer<typeof roles>
export const roleNames: Record<Role, string> = {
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
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
})
export const reportSchema = z.strictObject({
  requestId: z.uuid(),
  category: z.enum(categories),
  description: z.string().trim().min(10).max(1000),
  location: z.union([locationSchema, z.strictObject({ siteId: z.uuid() })]),
})
export const decisionSchema = z.strictObject({
  decision: z.enum(['APPROVE', 'REJECT']),
  notes: z.string().trim().min(3).max(1000),
})
export const contractorSchema = z.strictObject({ name: nameSchema, city: nameSchema })
export const workLabels = {
  OPEN: 'Open',
  ASSIGNED: 'Assigned',
  AWAITING_REVIEW: 'Awaiting review',
  REWORK: 'Rework needed',
  REPAIRED: 'Repaired',
}
export type Site = z.infer<typeof sitesSchema>['sites'][number]
export type Contractor = {
  id: string
  name: string
  city: string
  active: boolean
  origin: 'seeded' | 'submitted'
}
export type Staff = Pick<User, 'id' | 'name'>
export type CaseRecord = {
  id: string
  category: string
  status: keyof typeof workLabels
  origin: 'seeded' | 'submitted'
  createdAt: string
  site: Site
  officer: Staff | null
  contractor: Contractor | null
  reports: { id: string; description: string; observedAt: string; images: { id: string }[] }[]
  repairs: {
    id: string
    origin: 'seeded' | 'submitted'
    completedAt: string
    notes: string
    status: 'APPROVED' | 'REJECTED' | 'SUBMITTED'
    contractor: Contractor | null
    images: { id: string }[]
    verifications: {
      role: Role
      decision: 'APPROVE' | 'REJECT'
      notes: string
      createdAt: string
      reviewerId: string
    }[]
  }[]
  inspections: {
    id: string
    scheduledAt: string
    inspectedAt: string | null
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
export type PublicHistory = {
  site: Site
  events: { time: string; title: string; origin: 'seeded' | 'submitted' }[]
}
