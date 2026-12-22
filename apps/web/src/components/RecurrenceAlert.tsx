import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Clock, ImageOff, ShieldAlert, SplitSquareHorizontal, Wrench } from 'lucide-react'
import { reviewOutcomes, type RecurrenceAlertItem, type ReviewOutcome } from '@roadwatch/contracts'
import { api, useAction } from '@/lib/session'
import { dateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ErrorText, Field, Submit } from '@/components/Forms'
import { PhotoCompare } from '@/components/PhotoCompare'

function EvidencePreview({
  imageId,
  hasEvidence,
  label,
}: {
  imageId: string | null
  hasEvidence: boolean
  label: string
}) {
  const [failed, setFailed] = useState(false)
  if (imageId && !failed) {
    return (
      <a
        href={'/api/images/' + imageId}
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-lg border border-line bg-card p-2 text-xs text-link font-medium"
      >
        <img
          src={'/api/images/' + imageId}
          alt={label}
          onError={() => setFailed(true)}
          className="w-full h-24 object-cover rounded bg-white mb-1.5"
        />
        <span>{label} ↗</span>
      </a>
    )
  }
  return (
    <div className="rounded-lg border border-dashed border-line bg-card/70 p-3 text-xs text-muted flex items-center gap-2">
      <ImageOff size={15} className="shrink-0" />
      <span>
        {hasEvidence
          ? `${label} attached (sign in with case access to view)`
          : `${label} not available`}
      </span>
    </div>
  )
}

export function RecurrenceAlert({
  alert,
  caseId,
  siteId,
  canInspect = false,
  duplicateOptions = [],
}: {
  alert: RecurrenceAlertItem
  caseId?: string
  siteId?: string
  canInspect?: boolean
  duplicateOptions?: { id: string; description: string; observedAt: string }[]
}) {
  const confirmed = alert.status === 'CONFIRMED'
  const [outcome, setOutcome] = useState<ReviewOutcome>('CONFIRM_RECURRENCE')
  const [notes, setNotes] = useState('')
  const [duplicateOfId, setDuplicateOfId] = useState('')
  const [showCompare, setShowCompare] = useState(false)
  const review = useAction((body: object) =>
    api('/reports/' + alert.reportId + '/review', 'POST', body),
  )

  const candidates = duplicateOptions.filter((o) => o.id !== alert.reportId)

  function submit(e: FormEvent) {
    e.preventDefault()
    review.mutate({
      outcome,
      notes,
      ...(outcome === 'MARK_DUPLICATE' ? { duplicateOfId } : {}),
    })
  }

  return (
    <section
      aria-label={confirmed ? 'Confirmed recurrence alert' : 'Possible recurrence alert'}
      className={
        'rounded-xl border p-4 sm:p-5 grid gap-4 ' +
        (confirmed
          ? 'border-red-300 bg-red-50/75 dark:border-red-800 dark:bg-red-950/35'
          : 'border-amber-300 bg-amber-50/80 dark:border-amber-700 dark:bg-amber-950/35')
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {confirmed ? (
            <ShieldAlert className="text-red-700 dark:text-red-300 shrink-0 mt-0.5" size={20} />
          ) : (
            <AlertTriangle className="text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" size={20} />
          )}
          <div>
            <h4 className="font-semibold text-sm sm:text-base">
              {confirmed ? 'Confirmed recurring road damage' : 'Possible recurrence detected'} · Cycle #
              {alert.cycleNumber}
            </h4>
            <p className="text-xs sm:text-sm text-muted mt-0.5">{alert.priorityReason}</p>
          </div>
        </div>
        <span
          className={
            'tag ' +
            (confirmed
              ? '!bg-red-100 !text-red-800 dark:!bg-red-900/60 dark:!text-red-200'
              : '!bg-amber-100 !text-amber-900 dark:!bg-amber-900/60 dark:!text-amber-200')
          }
        >
          {alert.priorityLabel}
        </span>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs sm:text-sm bg-card/85 rounded-lg border border-line p-3.5">
        <div>
          <dt className="text-muted">Previous repair date</dt>
          <dd className="font-medium mt-0.5">{dateTime(alert.previousRepairDate)}</dd>
        </div>
        <div>
          <dt className="text-muted">New observation date</dt>
          <dd className="font-medium mt-0.5">{dateTime(alert.newObservationDate)}</dd>
        </div>
        <div>
          <dt className="text-muted flex items-center gap-1">
            <Clock size={13} /> Observed duration
          </dt>
          <dd className="font-semibold mt-0.5">{alert.durationLabel}</dd>
        </div>
        <div>
          <dt className="text-muted flex items-center gap-1">
            <Wrench size={13} /> Previous contractor
          </dt>
          <dd className="font-medium mt-0.5">
            {alert.previousContractor?.name ?? 'Unrecorded contractor'}
          </dd>
        </div>
      </dl>

      {alert.warrantyReviewRequired && (
        <div className="rounded-lg border border-amber-400 bg-amber-100/80 dark:border-amber-700 dark:bg-amber-950/50 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold text-amber-950 dark:text-amber-100">
              {alert.warrantyNotice ?? 'Potential warranty review required.'}
            </p>
            <p className="text-amber-900 dark:text-amber-200 mt-0.5">
              {alert.contractRef ? `Contract ${alert.contractRef} · ` : ''}
              {alert.warrantyExpiresAt
                ? `Recorded warranty expires ${dateTime(alert.warrantyExpiresAt)}.`
                : 'Confirmed during recorded warranty window.'}{' '}
              Advisory prompt only; legal responsibility is not determined automatically.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <EvidencePreview
          imageId={alert.previousEvidenceImageId}
          hasEvidence={alert.hasPreviousEvidence}
          label="Previous repair evidence"
        />
        <EvidencePreview
          imageId={alert.currentEvidenceImageId}
          hasEvidence={alert.hasCurrentEvidence}
          label="Current damage evidence"
        />
      </div>

      {caseId && alert.previousEvidenceImageId && alert.currentEvidenceImageId && (
        <div className="grid gap-3">
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant={showCompare ? 'default' : 'outline'}
              onClick={() => setShowCompare((v) => !v)}
            >
              <SplitSquareHorizontal size={14} />
              {showCompare ? 'Hide repair comparison' : 'Compare repair vs recurrence'}
            </Button>
          </div>
          {showCompare && (
            <PhotoCompare
              caseId={caseId}
              initialBeforeId={alert.previousEvidenceImageId}
              initialAfterId={alert.currentEvidenceImageId}
              onClose={() => setShowCompare(false)}
              photos={[
                {
                  id: alert.previousEvidenceImageId,
                  label: `Previous repair (Cycle #${alert.cycleNumber})`,
                  kind: 'REPAIR',
                  capturedAt: alert.previousRepairDate,
                },
                {
                  id: alert.currentEvidenceImageId,
                  label: 'New recurrence evidence',
                  kind: 'RECURRENCE',
                  capturedAt: alert.newObservationDate,
                },
              ]}
            />
          )}
        </div>
      )}

      {confirmed ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm border-t border-line pt-3">
          <p className="flex items-center gap-1.5 font-medium">
            <CheckCircle2 size={16} className="text-red-700 dark:text-red-300 shrink-0" />
            <span>
              Confirmed by Inspector{alert.reviewedAt ? ` · ${dateTime(alert.reviewedAt)}` : ''}
              {alert.reviewNotes ? ` — ${alert.reviewNotes}` : ''}
            </span>
          </p>
          {siteId && (
            <Link to={'/road-history?site=' + siteId} className="text-link font-semibold">
              View cycle timeline →
            </Link>
          )}
        </div>
      ) : canInspect ? (
        <form onSubmit={submit} className="grid gap-3 bg-card rounded-lg border border-line p-3.5">
          <h5 className="font-semibold text-sm">Inspector recurrence determination</h5>
          <div className="form-grid">
            <Field label="Inspection action">
              <select
                value={outcome}
                onChange={(e) => setOutcome(e.target.value as ReviewOutcome)}
              >
                {reviewOutcomes.options
                  .filter((o) => o !== 'CONFIRM_DAMAGE')
                  .map((o) => (
                    <option key={o} value={o}>
                      {o === 'CONFIRM_RECURRENCE'
                        ? 'Confirm recurring damage'
                        : o === 'MARK_DUPLICATE'
                          ? 'Mark as duplicate observation'
                          : o === 'MARK_UNRELATED'
                            ? 'Mark as unrelated nearby defect'
                            : 'Reject observation'}
                    </option>
                  ))}
              </select>
            </Field>
            {outcome === 'MARK_DUPLICATE' && (
              <Field label="Original report on this site">
                <select
                  required
                  value={duplicateOfId}
                  onChange={(e) => setDuplicateOfId(e.target.value)}
                >
                  <option value="">Choose original report</option>
                  {candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.id.slice(-8).toUpperCase()} · {c.description.slice(0, 48)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>
          <Field label="Inspection review notes">
            <textarea
              required
              minLength={3}
              maxLength={1000}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Explain whether the damage matches the previously repaired section."
            />
          </Field>
          <ErrorText error={review.error} />
          <div className="flex flex-wrap items-center gap-3">
            <Submit busy={review.isPending}>Submit inspection decision</Submit>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm border-t border-line pt-3">
          <span className="text-muted">
            Inspection action: Awaiting authorized inspector verification before counting toward durability history.
          </span>
          {siteId && (
            <Button size="sm" variant="outline" asChild>
              <Link to={'/road-history?site=' + siteId}>Road timeline</Link>
            </Button>
          )}
        </div>
      )}
    </section>
  )
}
