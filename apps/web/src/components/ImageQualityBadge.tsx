import { useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ScanEye,
  ShieldAlert,
} from 'lucide-react'
import type { ImageAnalysisSummary } from '@roadwatch/contracts'
import { api, useAction } from '@/lib/session'
import { dateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ErrorText, Field, Submit } from '@/components/Forms'

const statusLabel: Record<ImageAnalysisSummary['analysisStatus'], string> = {
  PENDING: 'Analysis pending',
  COMPLETED: 'OpenCV checked',
  UNAVAILABLE: 'Vision offline',
  TIMEOUT: 'Analysis timed out',
  FAILED: 'Analysis error',
}

export function ImageQualityBadge({
  image,
  canReviewReuse = false,
}: {
  image: ImageAnalysisSummary
  canReviewReuse?: boolean
}) {
  const [notes, setNotes] = useState('')
  const [decision, setDecision] = useState<'CONFIRMED_REUSE' | 'DISMISSED'>('CONFIRMED_REUSE')
  const retry = useAction(() =>
    api<ImageAnalysisSummary>('/images/' + image.id + '/analyze', 'POST', {}),
  )
  const reuseReview = useAction((body: { status: 'CONFIRMED_REUSE' | 'DISMISSED'; notes: string }) =>
    api<ImageAnalysisSummary>('/images/' + image.id + '/reuse-review', 'POST', body),
  )

  const qualityTagClass =
    image.qualityStatus === 'USABLE'
      ? '!bg-green-50 !text-green-800 dark:!bg-green-950/60 dark:!text-green-200'
      : image.qualityStatus === 'POOR'
        ? '!bg-amber-100 !text-amber-900 dark:!bg-amber-900/60 dark:!text-amber-200'
        : ''

  function submitReuseReview(e: FormEvent) {
    e.preventDefault()
    reuseReview.mutate(
      { status: decision, notes },
      { onSuccess: () => setNotes('') },
    )
  }

  return (
    <div className="mt-2 rounded-lg border border-line bg-surface p-3 grid gap-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 font-medium text-ink">
            <ScanEye size={13} />
            {statusLabel[image.analysisStatus]}
          </span>
          {image.qualityStatus && (
            <span className={'tag ' + qualityTagClass}>
              Quality: {image.qualityStatus.toLowerCase()}
            </span>
          )}
          {image.reuseFlagged && (
            <span
              className={
                'tag ' +
                (image.reuseReviewStatus === 'DISMISSED'
                  ? ''
                  : '!bg-orange-100 !text-orange-900 dark:!bg-orange-950/60 dark:!text-orange-200')
              }
            >
              {image.reuseReviewStatus === 'CONFIRMED_REUSE'
                ? 'Reuse confirmed by staff'
                : image.reuseReviewStatus === 'DISMISSED'
                  ? 'Reuse flag dismissed'
                  : 'Reuse flagged · Review needed'}
            </span>
          )}
        </div>
        {image.analysisStatus !== 'COMPLETED' && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={retry.isPending}
            onClick={() => retry.mutate(undefined)}
          >
            <RefreshCw size={12} className={retry.isPending ? 'animate-spin' : ''} />
            {retry.isPending ? 'Retrying…' : 'Retry analysis'}
          </Button>
        )}
      </div>

      {image.analysisStatus === 'COMPLETED' && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
          {image.width && image.height && (
            <span>
              Resolution: {image.width}×{image.height}
            </span>
          )}
          {image.blurScore != null && <span>Blur variance: {image.blurScore.toFixed(1)}</span>}
          {image.brightness != null && <span>Brightness: {image.brightness.toFixed(0)}/255</span>}
          {image.contrast != null && <span>Contrast: {image.contrast.toFixed(1)}</span>}
        </div>
      )}

      {image.recommendations.length > 0 && (
        <ul className="grid gap-0.5 text-muted list-disc list-inside">
          {image.recommendations.map((rec, i) => (
            <li key={i}>{rec}</li>
          ))}
        </ul>
      )}

      {image.detectorLoaded ? (
        <p className="text-muted">
          Model detection ({image.modelVersion ?? 'ONNX'}):{' '}
          {image.predictedCategory
            ? `${image.predictedCategory} (${Math.round((image.confidence ?? 0) * 100)}% confidence)`
            : 'No road damage detected above confidence threshold'}
        </p>
      ) : (
        <p className="text-muted">Detection unavailable (manual classification recorded).</p>
      )}

      {image.analysisError && image.analysisStatus !== 'COMPLETED' && (
        <p className="text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
          <AlertTriangle size={13} className="shrink-0" />
          {image.analysisError}
        </p>
      )}
      <ErrorText error={retry.error} />

      {image.reuseFlagged && (
        <div className="mt-1 rounded-md border border-orange-300 dark:border-orange-800 bg-orange-50/70 dark:bg-orange-950/30 p-2.5 grid gap-2">
          <div className="flex items-start gap-2">
            <ShieldAlert size={15} className="text-orange-700 dark:text-orange-300 shrink-0 mt-0.5" />
            <div className="grid gap-1">
              <p className="font-medium text-ink">
                Potential photograph reuse flagged
                {image.reuseSimilarityScore != null
                  ? image.reuseSimilarityScore === 0
                    ? ' (exact file match)'
                    : ` (dHash distance ${image.reuseSimilarityScore}/64)`
                  : ''}
              </p>
              {image.reuseReason && <p className="text-muted">{image.reuseReason}</p>}
              {image.matchedImageId && (
                <a
                  href={'/api/images/' + image.matchedImageId}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-link font-medium w-fit"
                >
                  Open earlier matching photo (if permitted) ↗
                </a>
              )}
              {image.reuseReviewStatus !== 'PENDING_REVIEW' && image.reuseReviewStatus !== 'NONE' && (
                <p className="flex items-center gap-1 text-ink">
                  <CheckCircle2 size={13} className="shrink-0" />
                  Reviewed by {image.reuseReviewedBy?.name ?? 'Staff'}
                  {image.reuseReviewedAt ? ` · ${dateTime(image.reuseReviewedAt)}` : ''}
                  {image.reuseReviewNotes ? ` — ${image.reuseReviewNotes}` : ''}
                </p>
              )}
            </div>
          </div>

          {canReviewReuse && image.reuseReviewStatus === 'PENDING_REVIEW' && (
            <form onSubmit={submitReuseReview} className="grid gap-2 border-t border-line pt-2">
              <div className="form-grid">
                <Field label="Human reuse determination">
                  <select
                    value={decision}
                    onChange={(e) =>
                      setDecision(e.target.value as 'CONFIRMED_REUSE' | 'DISMISSED')
                    }
                  >
                    <option value="CONFIRMED_REUSE">Confirm reused photograph</option>
                    <option value="DISMISSED">Dismiss flag (distinct evidence)</option>
                  </select>
                </Field>
                <Field label="Reuse review notes">
                  <input
                    required
                    minLength={3}
                    maxLength={500}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Record visual verification notes."
                  />
                </Field>
              </div>
              <ErrorText error={reuseReview.error} />
              <div>
                <Submit busy={reuseReview.isPending}>Record reuse review</Submit>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
