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
