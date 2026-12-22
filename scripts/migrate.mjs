// Use Prisma's matching WASM migration engine so setup works without a native engine download.
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { SchemaEngine } from '@prisma/schema-engine-wasm'
import { bindMigrationAwareSqlAdapterFactory } from '@prisma/driver-adapter-utils'
import { PrismaPg } from '@prisma/adapter-pg'

export async function migrate(url) {
  const baseDir = resolve(import.meta.dirname, '../apps/api/prisma/migrations')
  const path = resolve(import.meta.dirname, '../apps/api/prisma/schema.prisma')
  const content = readFileSync(path, 'utf8')
  const filters = { externalTables: [], externalEnums: [] }
  const adapter = bindMigrationAwareSqlAdapterFactory(
    new PrismaPg({ connectionString: url, connectionTimeoutMillis: 5000, allowExitOnIdle: true }),
  )
  const engine = await SchemaEngine.new({ datamodels: [[path, content]] }, () => {}, adapter)
  try {
    const lock = 'migration_lock.toml'
    const migrationDirectories = readdirSync(baseDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort()
      .map((path) => ({
        path,
        migrationFile: {
          path: 'migration.sql',
          content: {
            tag: 'ok',
            value: readFileSync(resolve(baseDir, path, 'migration.sql'), 'utf8'),
          },
        },
      }))
    return await engine.applyMigrations({
      migrationsList: {
        baseDir,
        lockfile: { path: lock, content: readFileSync(resolve(baseDir, lock), 'utf8') },
        shadowDbInitScript: '',
        migrationDirectories,
      },
      filters,
    })
  } finally {
    engine.free()
  }
}
