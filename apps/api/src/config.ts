import { z } from 'zod'
import { dataset } from '@roadwatch/contracts'
export const configSchema = z
  .object({
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    DATASET: dataset.default('live'),
    API_PORT: z.coerce.number().int().min(1024).max(65535),
    VISION_PORT: z.coerce.number().int().min(1024).max(65535),
    UPLOAD_DIR: z.string().min(1),
    JWT_SECRET: z.string().trim().min(32),
    NODE_ENV: z.enum(['production', 'development', 'test']).default('development'),
    APP_ORIGIN: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    const production = value.NODE_ENV === 'production'
    if (production && value.DATASET !== 'live')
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
