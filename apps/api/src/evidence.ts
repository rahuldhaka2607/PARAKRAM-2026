import { randomUUID } from 'node:crypto'
import { mkdir, writeFile, unlink, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Request, type Response, type Express } from 'express'
import multer from 'multer'
import sharp from 'sharp'
import { z } from 'zod'
import {
  comparePhotosSchema,
  reuseReviewSchema,
  type DetectionBox,
  type ImageAnalysisStatus,
  type ImageAnalysisSummary,
  type ReuseReviewStatus,
  type VisionPreviewResponse,
} from '@roadwatch/contracts'
import type { Prisma, PrismaClient } from './generated/client.js'
import { visibleCases, type Protect } from './auth.js'
import type { Config } from './config.js'
import { ensure, Problem } from './http.js'
import {
  callVisionAnalyze,
  callVisionCompare,
  findPotentialReuse,
  sha256Hex,
} from './vision.js'

const uploadWithDetails = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, fieldSize: 8192, parts: 3 },
}).single('photo')

const uploadSinglePhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0, parts: 2 },
}).single('photo')

export async function receive(req: Request, res: Response) {
  await new Promise<void>((done, fail) => uploadWithDetails(req, res, (e) => (e ? fail(e) : done())))
  ensure(req.file && req.body?.details, 400, 'Include the form and one photo.')
  try {
    return { bytes: req.file.buffer, details: JSON.parse(req.body.details) as unknown }
  } catch {
    throw new Problem(400, 'Invalid report details.')
  }
}

async function receivePhotoOnly(req: Request, res: Response) {
  await new Promise<void>((done, fail) => uploadSinglePhoto(req, res, (e) => (e ? fail(e) : done())))
  ensure(req.file, 400, 'Choose one photo to analyze.')
  return req.file.buffer
}

async function normalizePhoto(bytes: Buffer) {
  try {
    const photo = sharp(bytes, { limitInputPixels: 24000000, failOn: 'error' })
    const { format, pages } = await photo.metadata()
    if (!['jpeg', 'png', 'webp'].includes(format) || (pages ?? 1) > 1) throw new Error()
    const output = await photo
      .rotate()
      .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer()
    const normMeta = await sharp(output).metadata()
    return {
      output,
      originalSha256: sha256Hex(bytes),
      sha256: sha256Hex(output),
      width: normMeta.width ?? 0,
      height: normMeta.height ?? 0,
    }
  } catch {
    throw new Problem(400, 'Choose a valid JPG, PNG or WebP photo up to 24 megapixels.')
  }
}

export const imageSelect = {
  id: true,
  width: true,
  height: true,
  blurScore: true,
  brightness: true,
  contrast: true,
  overexposedRatio: true,
  underexposedRatio: true,
  usable: true,
  qualityStatus: true,
  recommendations: true,
  analysisStatus: true,
  analysisError: true,
  analyzedAt: true,
  detectorLoaded: true,
  detectionStatus: true,
  predictedCategory: true,
  confidence: true,
  detections: true,
  modelVersion: true,
  reuseFlagged: true,
  reuseReason: true,
  matchedImageId: true,
  reuseSimilarityScore: true,
  reuseReviewStatus: true,
  reuseReviewedBy: { select: { id: true, name: true } },
  reuseReviewedAt: true,
  reuseReviewNotes: true,
} satisfies Prisma.ImageSelect

export function serializeImageSummary(
  img: Prisma.ImageGetPayload<{ select: typeof imageSelect }>,
): ImageAnalysisSummary {
  return {
    id: img.id,
    width: img.width,
    height: img.height,
    blurScore: img.blurScore,
    brightness: img.brightness,
    contrast: img.contrast,
    overexposedRatio: img.overexposedRatio,
    underexposedRatio: img.underexposedRatio,
    usable: img.usable,
    qualityStatus: img.qualityStatus,
    recommendations: img.recommendations ?? [],
    analysisStatus: img.analysisStatus,
    analysisError: img.analysisError,
    analyzedAt: img.analyzedAt ? img.analyzedAt.toISOString() : null,
    detectorLoaded: img.detectorLoaded,
    detectionStatus: img.detectionStatus,
    predictedCategory: img.predictedCategory,
    confidence: img.confidence,
    detections: Array.isArray(img.detections) ? (img.detections as DetectionBox[]) : null,
    modelVersion: img.modelVersion,
    reuseFlagged: img.reuseFlagged,
    reuseReason: img.reuseReason,
    matchedImageId: img.matchedImageId,
    reuseSimilarityScore: img.reuseSimilarityScore,
    reuseReviewStatus: img.reuseReviewStatus,
    reuseReviewedBy: img.reuseReviewedBy,
    reuseReviewedAt: img.reuseReviewedAt ? img.reuseReviewedAt.toISOString() : null,
    reuseReviewNotes: img.reuseReviewNotes,
  }
}

export type StoredPhotoInput = {
  uploaderId: string
  storageKey: string
  mimeType: string
  byteSize: number
  dataset: Config['DATASET']
  originalSha256: string
  sha256: string
  dhash: string | null
  width: number
  height: number
  blurScore: number | null
  brightness: number | null
  contrast: number | null
  overexposedRatio: number | null
  underexposedRatio: number | null
  usable: boolean | null
  qualityStatus: string | null
  recommendations: string[]
  analysisStatus: ImageAnalysisStatus
  analysisError: string | null
  analyzedAt: Date | null
  detectorLoaded: boolean | null
  detectionStatus: string | null
  predictedCategory: string | null
  confidence: number | null
  detections: Prisma.InputJsonValue | undefined
  modelVersion: string | null
  reuseFlagged: boolean
  reuseReason: string | null
  matchedImageId: string | null
  reuseSimilarityScore: number | null
  reuseReviewStatus: ReuseReviewStatus
}

async function inspectNormalizedPhoto(
  db: PrismaClient,
  config: Config,
  normalized: Awaited<ReturnType<typeof normalizePhoto>>,
  filename: string,
  excludeImageId?: string,
) {
  const vision = await callVisionAnalyze(normalized.output, filename, config)
  const dhash = vision.ok ? vision.data.dhash : null
  const reuse = await findPotentialReuse(db, config.DATASET, {
    originalSha256: normalized.originalSha256,
    sha256: normalized.sha256,
    dhash,
    excludeImageId,
  })
  return { vision, reuse }
}

export async function storePhoto<T>(
  bytes: Buffer,
  config: Config,
  db: PrismaClient,
  uploaderId: string,
  save: (photo: StoredPhotoInput) => Promise<T>,
) {
  const normalized = await normalizePhoto(bytes)
  const storageKey = randomUUID() + '.jpg'
  const { vision, reuse } = await inspectNormalizedPhoto(db, config, normalized, storageKey)

  const dir = join(config.UPLOAD_DIR, config.DATASET)
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const path = join(dir, storageKey)
  await writeFile(path, normalized.output, { flag: 'wx', mode: 0o600 })

  const now = new Date()
  const photoInput: StoredPhotoInput = vision.ok
    ? {
        uploaderId,
        storageKey,
        byteSize: normalized.output.length,
        mimeType: 'image/jpeg',
        dataset: config.DATASET,
        originalSha256: normalized.originalSha256,
        sha256: normalized.sha256,
        dhash: vision.data.dhash,
        width: vision.data.width,
        height: vision.data.height,
        blurScore: vision.data.blurScore,
        brightness: vision.data.brightness,
        contrast: vision.data.contrast,
        overexposedRatio: vision.data.overexposedRatio,
        underexposedRatio: vision.data.underexposedRatio,
        usable: vision.data.usable,
        qualityStatus: vision.data.qualityStatus,
        recommendations: vision.data.recommendations,
        analysisStatus: 'COMPLETED',
        analysisError: null,
        analyzedAt: now,
        detectorLoaded: vision.data.detectorLoaded,
        detectionStatus: vision.data.detectionStatus,
        predictedCategory: vision.data.predictedCategory,
        confidence: vision.data.confidence,
        detections: vision.data.detections.length ? (vision.data.detections as Prisma.InputJsonValue) : [],
        modelVersion: vision.data.modelVersion,
        ...reuse,
      }
    : {
        uploaderId,
        storageKey,
        byteSize: normalized.output.length,
        mimeType: 'image/jpeg',
        dataset: config.DATASET,
        originalSha256: normalized.originalSha256,
        sha256: normalized.sha256,
        dhash: null,
        width: normalized.width,
        height: normalized.height,
        blurScore: null,
        brightness: null,
        contrast: null,
        overexposedRatio: null,
        underexposedRatio: null,
        usable: null,
        qualityStatus: null,
        recommendations: [],
        analysisStatus: vision.status,
        analysisError: vision.error,
        analyzedAt: null,
        detectorLoaded: null,
        detectionStatus: 'UNAVAILABLE',
        predictedCategory: null,
        confidence: null,
        detections: undefined,
        modelVersion: null,
        ...reuse,
      }

  try {
    return await save(photoInput)
  } catch (err) {
    await unlink(path).catch(() => {})
    throw err
  }
}

export function installEvidence(app: Express, db: PrismaClient, config: Config, protect: Protect) {
  app.post(
    '/api/images/preview',
    protect([], async (req, res) => {
      const bytes = await receivePhotoOnly(req, res)
      const normalized = await normalizePhoto(bytes)
      const { vision, reuse } = await inspectNormalizedPhoto(db, config, normalized, 'preview.jpg')

      const payload: VisionPreviewResponse = vision.ok
        ? {
            visionAvailable: true,
            analysisStatus: 'COMPLETED',
            analysisError: null,
            width: vision.data.width,
            height: vision.data.height,
            blurScore: vision.data.blurScore,
            brightness: vision.data.brightness,
            contrast: vision.data.contrast,
            overexposedRatio: vision.data.overexposedRatio,
            underexposedRatio: vision.data.underexposedRatio,
            usable: vision.data.usable,
            qualityStatus: vision.data.qualityStatus,
            recommendations: vision.data.recommendations,
            detectorLoaded: vision.data.detectorLoaded,
            detectionStatus: vision.data.detectionStatus,
            detectionMessage: vision.data.detectionMessage ?? null,
            predictedCategory: vision.data.predictedCategory,
            confidence: vision.data.confidence,
            detections: vision.data.detections,
            modelVersion: vision.data.modelVersion,
            modelInfo: vision.data.modelInfo,
            reuseFlagged: reuse.reuseFlagged,
            reuseReason: reuse.reuseReason,
            matchedImageId: reuse.matchedImageId,
            reuseSimilarityScore: reuse.reuseSimilarityScore,
          }
        : {
            visionAvailable: false,
            analysisStatus: vision.status,
            analysisError: vision.error,
            width: normalized.width,
            height: normalized.height,
            blurScore: null,
            brightness: null,
            contrast: null,
            overexposedRatio: null,
            underexposedRatio: null,
            usable: null,
            qualityStatus: null,
            recommendations: [
              'Vision analysis service is temporarily unavailable. You can retry analysis or continue submitting your report manually.',
            ],
            detectorLoaded: false,
            detectionStatus: 'UNAVAILABLE',
            detectionMessage: 'Detection unavailable while vision service is offline.',
            predictedCategory: null,
            confidence: null,
            detections: [],
            modelVersion: null,
            modelInfo: null,
            reuseFlagged: reuse.reuseFlagged,
            reuseReason: reuse.reuseReason,
            matchedImageId: reuse.matchedImageId,
            reuseSimilarityScore: reuse.reuseSimilarityScore,
          }

      res.json(payload)
    }),
  )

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

  app.post(
    '/api/images/:id/analyze',
    protect([], async (req, res, user) => {
      const imageId = z.uuid().parse(req.params.id)
      const found = await db.image.findFirst({
        where: { id: imageId, dataset: config.DATASET },
        select: {
          id: true,
          storageKey: true,
          originalSha256: true,
          sha256: true,
          report: { select: { defectId: true } },
          repair: { select: { defectId: true } },
        },
      })
      const defectId = found?.report?.defectId ?? found?.repair?.defectId
      ensure(found && defectId, 404, 'Photo not found.')
      const access = visibleCases(user)
      ensure(
        await db.defect.findFirst({
          where: { id: defectId, dataset: config.DATASET, ...access },
          select: { id: true },
        }),
        404,
        'Photo not found.',
      )
      ensure(/^[0-9a-f-]+\.jpg$/.test(found.storageKey), 404, 'Photo unavailable.')
      const bytes = await readFile(join(config.UPLOAD_DIR, config.DATASET, found.storageKey)).catch(
        () => null,
      )
      ensure(bytes, 404, 'Photo file is unavailable on disk.')

      const vision = await callVisionAnalyze(bytes, found.storageKey, config)
      const storedSha = found.sha256 ?? sha256Hex(bytes)
      const dhash = vision.ok ? vision.data.dhash : null
      const reuse = await findPotentialReuse(db, config.DATASET, {
        originalSha256: found.originalSha256,
        sha256: storedSha,
        dhash,
        excludeImageId: found.id,
      })

      const updated = await db.image.update({
        where: { id: found.id },
        data: vision.ok
          ? {
              sha256: storedSha,
              dhash: vision.data.dhash,
              width: vision.data.width,
              height: vision.data.height,
              blurScore: vision.data.blurScore,
              brightness: vision.data.brightness,
              contrast: vision.data.contrast,
              overexposedRatio: vision.data.overexposedRatio,
              underexposedRatio: vision.data.underexposedRatio,
              usable: vision.data.usable,
              qualityStatus: vision.data.qualityStatus,
              recommendations: vision.data.recommendations,
              analysisStatus: 'COMPLETED',
              analysisError: null,
              analyzedAt: new Date(),
              detectorLoaded: vision.data.detectorLoaded,
              detectionStatus: vision.data.detectionStatus,
              predictedCategory: vision.data.predictedCategory,
              confidence: vision.data.confidence,
              detections: vision.data.detections as Prisma.InputJsonValue,
              modelVersion: vision.data.modelVersion,
              ...reuse,
            }
          : {
              sha256: storedSha,
              analysisStatus: vision.status,
              analysisError: vision.error,
              ...reuse,
            },
        select: imageSelect,
      })
      res.json(serializeImageSummary(updated))
    }),
  )

  app.post(
    '/api/images/:id/reuse-review',
    protect(['INSPECTOR', 'MUNICIPAL_OFFICER', 'ADMINISTRATOR'], async (req, res, user) => {
      const imageId = z.uuid().parse(req.params.id)
      const { status, notes } = reuseReviewSchema.parse(req.body)
      const found = await db.image.findFirst({
        where: { id: imageId, dataset: config.DATASET },
        select: {
          id: true,
          reuseFlagged: true,
          report: { select: { defectId: true } },
          repair: { select: { defectId: true } },
        },
      })
      const defectId = found?.report?.defectId ?? found?.repair?.defectId
      ensure(found && defectId, 404, 'Photo not found.')
      const access = visibleCases(user)
      ensure(
        await db.defect.findFirst({
          where: { id: defectId, dataset: config.DATASET, ...access },
          select: { id: true },
        }),
        404,
        'Photo not found.',
      )
      ensure(found.reuseFlagged, 409, 'This photograph is not flagged for reuse review.')

      const updated = await db.$transaction(async (tx) => {
        const img = await tx.image.update({
          where: { id: imageId },
          data: {
            reuseReviewStatus: status,
            reuseReviewedById: user.id,
            reuseReviewedAt: new Date(),
            reuseReviewNotes: notes,
          },
          select: imageSelect,
        })
        await tx.activityLog.create({
          data: {
            dataset: config.DATASET,
            actorId: user.id,
            defectId,
            action: 'REUSE_REVIEW',
            targetId: imageId,
            details: `${status === 'CONFIRMED_REUSE' ? 'Confirmed potential image reuse' : 'Cleared reuse flag'}: ${notes}`,
          },
        })
        return img
      })
      res.json(serializeImageSummary(updated))
    }),
  )

  app.post(
    '/api/cases/:id/compare',
    protect([], async (req, res, user) => {
      const defectId = z.uuid().parse(req.params.id)
      const { beforeImageId, afterImageId } = comparePhotosSchema.parse(req.body)
      ensure(beforeImageId !== afterImageId, 400, 'Select two distinct photographs to compare.')
      const access = visibleCases(user)
      const defect = await db.defect.findFirst({
        where: { id: defectId, dataset: config.DATASET, ...access },
        select: { id: true, siteId: true },
      })
      ensure(defect, 404, 'Complaint not found.')

      const imgs = await db.image.findMany({
        where: {
          id: { in: [beforeImageId, afterImageId] },
          dataset: config.DATASET,
        },
        select: {
          id: true,
          storageKey: true,
          report: { select: { defectId: true, siteId: true } },
          repair: { select: { defectId: true, siteId: true } },
        },
      })
      const beforeImg = imgs.find((i) => i.id === beforeImageId)
      const afterImg = imgs.find((i) => i.id === afterImageId)
      ensure(beforeImg && afterImg, 404, 'Selected photograph was not found.')

      for (const img of [beforeImg, afterImg]) {
        const siteId = img.report?.siteId ?? img.repair?.siteId
        const imgDefectId = img.report?.defectId ?? img.repair?.defectId
        ensure(siteId === defect.siteId && imgDefectId, 403, 'Photographs must belong to this road site.')
        ensure(
          await db.defect.findFirst({
            where: { id: imgDefectId, dataset: config.DATASET, ...access },
            select: { id: true },
          }),
          403,
          'You do not have access to one of the selected photographs.',
        )
        ensure(/^[0-9a-f-]+\.jpg$/.test(img.storageKey), 404, 'Photograph unavailable.')
      }

      const [beforeBuf, afterBuf] = await Promise.all([
        readFile(join(config.UPLOAD_DIR, config.DATASET, beforeImg.storageKey)).catch(() => null),
        readFile(join(config.UPLOAD_DIR, config.DATASET, afterImg.storageKey)).catch(() => null),
      ])
      ensure(beforeBuf && afterBuf, 404, 'Photograph files are unavailable on disk.')

      try {
        const comparison = await callVisionCompare(beforeBuf, afterBuf, config)
        res.json(comparison)
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Automatic alignment service is temporarily unavailable.'
        throw new Problem(503, `${msg} Use manual comparison sliders or side-by-side view.`)
      }
    }),
  )
}
