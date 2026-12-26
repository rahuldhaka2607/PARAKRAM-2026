import { access, constants, mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Config } from './config.js'
import type { PrismaClient } from './generated/client.js'

type Kind = 'photo' | 'document'

function directory(config: Config, kind: Kind) {
  return join(config.UPLOAD_DIR, config.DATASET, kind === 'document' ? 'docs' : '')
}

export async function prepareMedia(config: Config, kind: Kind, key: string, bytes: Buffer) {
  if (config.MEDIA_STORE === 'postgres') {
    // The nested create runs in the parent record's transaction, including rollback.
    return { content: { create: { bytes: new Uint8Array(bytes) } }, rollback: async () => {} }
  }

  const dir = directory(config, kind)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const file = join(dir, key)
  await writeFile(file, bytes, { flag: 'wx', mode: 0o600 })
  return { content: undefined, rollback: () => unlink(file).catch(() => {}) }
}

// The caller must authorize the parent case before requesting its payload.
export async function readMedia(db: PrismaClient, config: Config, kind: Kind, key: string) {
  if (!/^[a-f0-9-]+\.(jpg|pdf)$/.test(key)) return null
  if (config.MEDIA_STORE === 'filesystem') {
    return readFile(join(directory(config, kind), key)).catch(() => null)
  }
  const where = { storageKey: key, owner: { dataset: config.DATASET } }
  const record =
    kind === 'photo'
      ? await db.imageContent.findFirst({ where })
      : await db.repairDocumentContent.findFirst({ where })
  return record ? Buffer.from(record.bytes) : null
}

export async function mediaReady(db: PrismaClient, config: Config) {
  try {
    if (config.MEDIA_STORE === 'filesystem') {
      await access(config.UPLOAD_DIR, constants.W_OK)
      return true
    }
    const [status] = await db.$queryRaw<{ ready: boolean }[]>`
      SELECT bool_and(has_table_privilege(name, 'SELECT')
        AND has_table_privilege(name, 'INSERT')) AND NOT pg_is_in_recovery()
        AND current_setting('transaction_read_only') = 'off' AS ready
      FROM (VALUES ('"ImageContent"'), ('"RepairDocumentContent"')) AS media(name)
    `
    return status.ready
  } catch {
    return false
  }
}
