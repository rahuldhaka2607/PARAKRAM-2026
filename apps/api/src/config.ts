import { z } from 'zod'
import { dataset } from '@roadwatch/contracts'
export const configSchema = z
  .object({
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    HACKATHON: z.literal('isolated').optional(),
    DATASET: dataset.default('live'),
    API_PORT: z.coerce.number().int().min(1024).max(65535),
    VISION_PORT: z.coerce.number().int().min(1024).max(65535),
    VISION_TIMEOUT_MS: z.coerce.number().int().min(200).max(30000).default(5000),
    MEDIA_STORE: z.enum(['filesystem', 'postgres']).default('filesystem'),
    UPLOAD_DIR: z.string().min(1),
    JWT_SECRET: z.string().trim().min(32),
    NODE_ENV: z.enum(['production', 'development', 'test']).default('development'),
    APP_ORIGIN: z.string().optional(),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(8).default(0),
    NEARBY_RADIUS_M: z.coerce.number().min(5).max(500).default(25),
    VERY_EARLY_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    EARLY_DAYS: z.coerce.number().int().min(2).max(730).default(90),
    MODERATE_DAYS: z.coerce.number().int().min(3).max(1825).default(180),
    HEALTH_WEIGHT_SEVERITY: z.coerce.number().int().min(0).max(100).default(30),
    HEALTH_WEIGHT_RECURRENCE: z.coerce.number().int().min(0).max(100).default(25),
    HEALTH_WEIGHT_DELAY: z.coerce.number().int().min(0).max(100).default(20),
    HEALTH_WEIGHT_DENSITY: z.coerce.number().int().min(0).max(100).default(15),
    HEALTH_WEIGHT_INSPECTION: z.coerce.number().int().min(0).max(100).default(10),
  })
  .superRefine((value, ctx) => {
    const healthSum =
      value.HEALTH_WEIGHT_SEVERITY +
      value.HEALTH_WEIGHT_RECURRENCE +
      value.HEALTH_WEIGHT_DELAY +
      value.HEALTH_WEIGHT_DENSITY +
      value.HEALTH_WEIGHT_INSPECTION
    if (healthSum !== 100) {
      ctx.addIssue({
        code: 'custom',
        message: 'Road health weights must sum to 100.',
        path: ['HEALTH_WEIGHT_SEVERITY'],
      })
    }
    if (!(value.VERY_EARLY_DAYS < value.EARLY_DAYS && value.EARLY_DAYS < value.MODERATE_DAYS)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Recurrence priority thresholds must be strictly increasing.',
        path: ['VERY_EARLY_DAYS'],
      })
    }
    const production = value.NODE_ENV === 'production'
    if (value.HACKATHON) {
      const url = URL.canParse(value.DATABASE_URL) ? new URL(value.DATABASE_URL) : null
      if (!production || value.DATASET !== 'demo' || value.MEDIA_STORE !== 'postgres' ||
          url?.pathname !== '/roadwatch_hackathon' || !/^rw_demo_[a-f0-9]{16}$/.test(url.username)) {
        ctx.addIssue({ code: 'custom', message: 'Isolated demo database required', path: ['DATABASE_URL'] })
      }
    }
    if (!value.HACKATHON && value.MEDIA_STORE === 'postgres' && value.DATASET !== 'live')
      ctx.addIssue({ code: 'custom', message: 'Postgres media requires live data', path: ['MEDIA_STORE'] })
    if (production && !value.HACKATHON && value.DATASET !== 'live')
      ctx.addIssue({ code: 'custom', message: 'Demo access disabled', path: ['DATASET'] })
    const origin = value.APP_ORIGIN
    if (
      (production && !origin) ||
      (origin &&
        (!URL.canParse(origin) ||
          new URL(origin).origin !== origin ||
          !/^https?:/.test(origin) ||
          (production && !origin.startsWith('https:'))))
    )
      ctx.addIssue({ code: 'custom', message: 'Invalid web origin', path: ['APP_ORIGIN'] })
  })
export type Config = z.infer<typeof configSchema>
