import { z } from 'zod'
import { dataset } from '@roadwatch/contracts'

export const configSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATASET: dataset.default('live'),
  API_PORT: z.coerce.number().int().min(1024).max(65535),
  VISION_PORT: z.coerce.number().int().min(1024).max(65535),
  UPLOAD_DIR: z.string().min(1),
})
export type Config = z.infer<typeof configSchema>
