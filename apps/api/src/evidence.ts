import { randomUUID } from 'node:crypto'
import { mkdir, writeFile, unlink, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Request, type Response, type Express } from 'express'
import multer from 'multer'
import sharp from 'sharp'
import { z } from 'zod'
import type { PrismaClient } from './generated/client.js'
import { visibleCases, type Protect } from './auth.js'
import type { Config } from './config.js'
import { ensure, Problem } from './http.js'
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, fieldSize: 8192, parts: 3 },
}).single('photo')
export async function receive(req: Request, res: Response) {
  await new Promise<void>((done, fail) => upload(req, res, (e) => (e ? fail(e) : done())))
  ensure(req.file && req.body?.details, 400, 'Include the form and one photo.')
  try {
    return { bytes: req.file.buffer, details: JSON.parse(req.body.details) as unknown }
  } catch {
    throw new Problem(400, 'Invalid report details.')
  }
}
export async function storePhoto<T>(
  bytes: Buffer,
  config: Config,
  uploaderId: string,
  save: (photo: {
    uploaderId: string
    storageKey: string
    mimeType: string
    byteSize: number
    dataset: Config['DATASET']
  }) => Promise<T>,
) {
  let output
  try {
    const photo = sharp(bytes, { limitInputPixels: 24000000, failOn: 'error' })
    const { format, pages } = await photo.metadata()
    if (!['jpeg', 'png', 'webp'].includes(format) || (pages ?? 1) > 1) throw new Error()
    output = await photo
      .rotate()
      .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer()
  } catch {
    throw new Problem(400, 'Choose a valid JPG, PNG or WebP photo up to 24 megapixels.')
  }
  const dir = join(config.UPLOAD_DIR, config.DATASET)
  const storageKey = randomUUID() + '.jpg'
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const path = join(dir, storageKey)
  await writeFile(path, output, { flag: 'wx', mode: 0o600 })
  try {
    return await save({
      uploaderId,
      storageKey,
      byteSize: output.length,
      mimeType: 'image/jpeg',
      dataset: config.DATASET,
    })
  } catch (err) {
    await unlink(path).catch(() => {})
    throw err
  }
}

export function installEvidence(app: Express, db: PrismaClient, config: Config, protect: Protect) {
  app.get(
    '/api/images/:id',
    protect([], async (req, res, user) => {
      const found = await db.image.findFirst({
        where: { id: z.uuid().parse(req.params.id), dataset: config.DATASET },
        select: {
          storageKey: true,
          report: { select: { defectId: true } },
          repair: { select: { defectId: true } },
        },
      })
      const id = found?.report?.defectId ?? found?.repair?.defectId
      ensure(found && id, 404, 'Photo not found.')
      const access = visibleCases(user)
      ensure(
        await db.defect.findFirst({
          where: { id, dataset: config.DATASET, ...access },
          select: { id: true },
        }),
        404,
        'Photo not found.',
      )
      ensure(/^[0-9a-f-]+\.jpg$/.test(found.storageKey), 404, 'Photo unavailable.')
      const photo = await readFile(join(config.UPLOAD_DIR, config.DATASET, found.storageKey)).catch(
        () => null,
      )
      ensure(photo, 404, 'Photo unavailable.')
      res.type('image/jpeg').send(photo)
    }),
  )
}
