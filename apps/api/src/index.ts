import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/client.js'
import { configSchema } from './config.js'
import { createApp } from './app.js'

const settings = configSchema.safeParse(process.env)
if (!settings.success) {
  console.error(
    'Invalid API configuration for',
    settings.error.issues.map((i) => i.path.join('.')).join(', '),
  )
  process.exit(1)
}
const config = settings.data
const adapter = new PrismaPg({
  connectionString: config.DATABASE_URL,
  connectionTimeoutMillis: 4000,
})
const db = new PrismaClient({ adapter })
const server = createApp(db, config).listen(config.API_PORT, '127.0.0.1', () =>
  console.log('RoadWatch API ready on port', config.API_PORT),
)
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => void db.$disconnect()))
}
