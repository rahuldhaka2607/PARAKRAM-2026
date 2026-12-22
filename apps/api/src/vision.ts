import { createHash } from 'node:crypto'
import type { DetectionBox, ImageAnalysisStatus, PhotoComparisonResult } from '@roadwatch/contracts'
import type { Config } from './config.js'
import type { Dataset, PrismaClient, ReuseReviewStatus } from './generated/client.js'

export type VisionHealthDetails = {
  ready: boolean
  opencv: string | null
  detectorLoaded: boolean
  features: {
    quality: boolean
    comparison: boolean
    reuseHash: boolean
  }
  model: {
    name: string
    source: string
    licence: string
    classes: string[]
    version: string
    inferenceRequirements: string
    inputSize: number
  } | null
}

export type VisionAnalyzePayload = {
  width: number
  height: number
  megapixels: number
  blurScore: number
  brightness: number
  contrast: number
  overexposedRatio: number
  underexposedRatio: number
  isBlurry: boolean
  isOverexposed: boolean
  isUnderexposed: boolean
  isLowContrast: boolean
  tooLowResolution: boolean
  usable: boolean
  qualityStatus: string
  recommendations: string[]
  sha256: string
  dhash: string
  detectorLoaded: boolean
  detectionStatus: string
  detectionMessage?: string | null
  predictedCategory: string | null
  confidence: number | null
  detections: DetectionBox[]
  modelVersion: string | null
  modelInfo: VisionHealthDetails['model']
}

export type VisionCallResult =
  | { ok: true; status: 'COMPLETED'; data: VisionAnalyzePayload }
  | { ok: false; status: Exclude<ImageAnalysisStatus, 'PENDING' | 'COMPLETED'>; error: string }

export function sha256Hex(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}

export function dhashHammingDistance(a: string | null | undefined, b: string | null | undefined): number {
  if (!a || !b || !/^[0-9a-f]{16}$/i.test(a) || !/^[0-9a-f]{16}$/i.test(b)) return 64
  let xor = BigInt('0x' + a) ^ BigInt('0x' + b)
  let bits = 0
  while (xor > 0n) {
    bits += Number(xor & 1n)
    xor >>= 1n
  }
  return bits
}

export async function callVisionHealth(config: Config): Promise<VisionHealthDetails> {
  try {
    const res = await fetch(`http://127.0.0.1:${config.VISION_PORT}/health`, {
      signal: AbortSignal.timeout(Math.min(config.VISION_TIMEOUT_MS, 2000)),
    })
    if (!res.ok) {
      return {
        ready: false,
        opencv: null,
        detectorLoaded: false,
        features: { quality: false, comparison: false, reuseHash: false },
        model: null,
      }
    }
    const body = (await res.json()) as {
      ready?: boolean
      opencv?: string
      detector_loaded?: boolean
      features?: { quality?: boolean; comparison?: boolean; reuse_hash?: boolean }
      model?: VisionHealthDetails['model']
    }
    return {
      ready: body.ready === true,
      opencv: typeof body.opencv === 'string' ? body.opencv : null,
      detectorLoaded: body.detector_loaded === true,
      features: {
        quality: body.features?.quality ?? body.ready === true,
        comparison: body.features?.comparison ?? body.ready === true,
        reuseHash: body.features?.reuse_hash ?? body.ready === true,
      },
      model: body.model ?? null,
    }
  } catch {
    return {
      ready: false,
      opencv: null,
      detectorLoaded: false,
      features: { quality: false, comparison: false, reuseHash: false },
      model: null,
    }
  }
}

export async function callVisionAnalyze(
  bytes: Buffer,
  filename: string,
  config: Config,
): Promise<VisionCallResult> {
  const form = new FormData()
  form.append('photo', new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }), filename)
  try {
    const res = await fetch(`http://127.0.0.1:${config.VISION_PORT}/analyze`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(config.VISION_TIMEOUT_MS),
    })
    if (!res.ok) {
      const errBody = await res.json().catch(() => null)
      const detail =
        typeof errBody?.detail === 'string'
          ? errBody.detail
          : `Vision service returned HTTP ${res.status}.`
      return { ok: false, status: 'FAILED', error: detail }
    }
    const data = (await res.json()) as VisionAnalyzePayload
    return { ok: true, status: 'COMPLETED', data }
  } catch (err) {
    if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      return {
        ok: false,
        status: 'TIMEOUT',
        error: `Vision analysis timed out after ${config.VISION_TIMEOUT_MS} ms.`,
      }
    }
    return {
      ok: false,
      status: 'UNAVAILABLE',
      error: 'Vision service is unavailable.',
    }
  }
}

export async function callVisionCompare(
  beforeBytes: Buffer,
  afterBytes: Buffer,
  config: Config,
): Promise<PhotoComparisonResult> {
  const form = new FormData()
  form.append('before', new Blob([new Uint8Array(beforeBytes)], { type: 'image/jpeg' }), 'before.jpg')
  form.append('after', new Blob([new Uint8Array(afterBytes)], { type: 'image/jpeg' }), 'after.jpg')
  const timeoutMs = Math.max(config.VISION_TIMEOUT_MS, 8000)
  const res = await fetch(`http://127.0.0.1:${config.VISION_PORT}/compare`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) {
    const errBody = await res.json().catch(() => null)
    const msg = typeof errBody?.detail === 'string' ? errBody.detail : 'Unable to compare images.'
    throw new Error(msg)
  }
  return (await res.json()) as PhotoComparisonResult
}

export type ReuseMatchResult = {
  reuseFlagged: boolean
  reuseReason: string | null
  matchedImageId: string | null
  reuseSimilarityScore: number | null
  reuseReviewStatus: ReuseReviewStatus
}

export async function findPotentialReuse(
  db: PrismaClient,
  dataset: Dataset,
  input: {
    originalSha256: string | null
    sha256: string | null
    dhash: string | null
    excludeImageId?: string
  },
): Promise<ReuseMatchResult> {
  const candidates = await db.image.findMany({
    where: {
      dataset,
      ...(input.excludeImageId ? { id: { not: input.excludeImageId } } : {}),
      OR: [
        ...(input.originalSha256 ? [{ originalSha256: { not: null } }] : []),
        ...(input.sha256 ? [{ sha256: { not: null } }] : []),
        ...(input.dhash ? [{ dhash: { not: null } }] : []),
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 400,
    select: {
      id: true,
      originalSha256: true,
      sha256: true,
      dhash: true,
      createdAt: true,
    },
  })

  for (const row of candidates) {
    if (
      (input.originalSha256 && row.originalSha256 === input.originalSha256) ||
      (input.sha256 && row.sha256 === input.sha256)
    ) {
      return {
        reuseFlagged: true,
        matchedImageId: row.id,
        reuseSimilarityScore: 0,
        reuseReviewStatus: 'PENDING_REVIEW',
        reuseReason:
          'Exact cryptographic file hash matches a previously submitted photograph. Requires human review before drawing conclusions.',
      }
    }
  }

  if (input.dhash) {
    let best: { id: string; dist: number } | null = null
    for (const row of candidates) {
      if (!row.dhash) continue
      const dist = dhashHammingDistance(input.dhash, row.dhash)
      if (dist <= 5 && (!best || dist < best.dist)) {
        best = { id: row.id, dist }
      }
    }
    if (best) {
      return {
        reuseFlagged: true,
        matchedImageId: best.id,
        reuseSimilarityScore: best.dist,
        reuseReviewStatus: 'PENDING_REVIEW',
        reuseReason: `Perceptually similar to an earlier submitted photograph (dHash distance ${best.dist}/64 bits). Requires human review before drawing conclusions.`,
      }
    }
  }

  return {
    reuseFlagged: false,
    matchedImageId: null,
    reuseSimilarityScore: null,
    reuseReviewStatus: 'NONE',
    reuseReason: null,
  }
}
