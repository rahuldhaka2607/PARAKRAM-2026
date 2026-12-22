import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

export async function openDatabase(env, dir = '.local') {
  if (env.DATABASE_URL) return { url: env.DATABASE_URL, stop: async () => {} }
  process.umask(0o077)
  const { default: EmbeddedPostgres } = await import('embedded-postgres')
  const databaseDir = resolve(dir, 'pg17')
  const port = Number(env.DATABASE_PORT || 55432)
  const key = resolve(dir, 'db-password')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  if (!existsSync(key))
    writeFileSync(key, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 })
  const password = readFileSync(key, 'utf8').trim()
  const user = 'roadwatch'
  const cluster = new EmbeddedPostgres({
    databaseDir,
    port,
    user,
    password,
    authMethod: 'scram-sha-256',
    persistent: true,
    autoRehydrateSymlinks: true,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    postgresFlags: ['-h', '127.0.0.1', '-k', databaseDir],
    onLog: () => {},
  })
  if (!existsSync(resolve(databaseDir, 'PG_VERSION'))) await cluster.initialise()
  await cluster.start()
  return {
    url: `postgresql://${user}:${password}@127.0.0.1:${port}/postgres`,
    stop: () => cluster.stop(),
  }
}
