import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import {
  CalendarClock,
  Camera,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  FileDown,
  FileText,
  FileUp,
  History,
  ImageOff,
  MapPinned,
  ShieldAlert,
  SplitSquareHorizontal,
} from 'lucide-react'
import {
  citizenFeedbackOutcomeLabels,
  recurrenceLabels,
  repairDocumentTypes,
  reviewOutcomes,
  roleNames,
  severities,
  severityLabels,
  workLabels,
  type CaseRecord,
  type CaseReportItem,
  type CitizenFeedbackOutcome,
  type ImageAnalysisSummary,
  type RepairDocumentType,
  type ReviewOutcome,
  type Severity,
  type SharedFilters,
  type WorkData,
  type User,
} from '@roadwatch/contracts'
import { api, useSession, useAction } from '@/lib/session'
import { useI18n } from '@/lib/i18n'
import { filterQueryString, filtersToSearchParams, readFilters, withFilters } from '@/lib/filters'
import { dateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Empty, Failure, Heading, Loading } from '@/components/Common'
import { ErrorText, Field, Submit } from '@/components/Forms'
import { FilterBar } from '@/components/FilterBar'
import { RecurrenceAlert } from '@/components/RecurrenceAlert'
import { ImageQualityBadge } from '@/components/ImageQualityBadge'
import { PhotoCompare, type ComparablePhoto } from '@/components/PhotoCompare'
import { formatInr } from '@/components/HealthAndRiskCard'

export const useCases = (id?: string, filters?: SharedFilters) => {
  const qs = filterQueryString(filters)
  return useQuery({
    queryKey: ['cases', id, qs],
    enabled: !!id,
    queryFn: () => api<WorkData>(qs ? '/cases?' + qs : '/cases'),
    refetchInterval: 30000,
  })
}

function Action({
  id,
  label,
  children,
  base,
  upload = false,
}: {
  id: string
  label: string
  children: ReactNode
  base: Record<string, string>
  upload?: boolean
}) {
  const mutation = useAction(async (form: FormData) => {
    if (upload) {
      const evidence = new FormData()
      evidence.append('photo', form.get('photo') as File)
      const rawCost = String(form.get('expenditureInr') ?? '').trim()
      const expenditureInr = rawCost ? Number(rawCost) : undefined
      const contractRef = String(form.get('contractRef') ?? '').trim()
      const rawWarranty = String(form.get('warrantyMonths') ?? '').trim()
      const warrantyMonths = rawWarranty ? Number(rawWarranty) : undefined
      evidence.append(
        'details',
        JSON.stringify({
          notes: form.get('notes'),
          ...(expenditureInr !== undefined && Number.isFinite(expenditureInr)
            ? { expenditureInr }
            : {}),
          ...(contractRef ? { contractRef } : {}),
          ...(warrantyMonths !== undefined && Number.isFinite(warrantyMonths)
            ? { warrantyMonths }
            : {}),
        }),
      )
      return api('/cases/' + id + '/repairs', 'POST', evidence)
    }
    const entries = Object.fromEntries(form) as Record<string, string>
    if (!entries.notes?.trim()) delete entries.notes
    if (entries.presetDays && entries.presetDays !== 'CUSTOM') {
      delete entries.scheduledAt
    } else if (entries.scheduledAt) {
      const instant = new Date(entries.scheduledAt + '+05:30')
      if (!(instant.getTime() > Date.now()))
        throw new Error('Select a future date and time in IST.')
      entries.scheduledAt = instant.toISOString()
    }
    return api('/cases/' + id + '/actions', 'POST', { ...base, ...entries })
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const form = e.currentTarget
        mutation.mutate(new FormData(form), { onSuccess: () => form.reset() })
      }}
      className="grid gap-3 p-4 rounded-xl bg-surface border border-line"
    >
      {children}
      <ErrorText error={mutation.error} />
      <div className="flex flex-wrap items-center gap-3">
        <Submit busy={mutation.isPending}>{label}</Submit>
        {mutation.isSuccess && (
          <span className="text-link text-sm" role="status">
            Saved
          </span>
        )}
      </div>
    </form>
  )
}

function ObservationReview({
  report,
  duplicateOptions,
}: {
  report: CaseReportItem
  duplicateOptions: { id: string; description: string; observedAt: string }[]
}) {
  const [outcome, setOutcome] = useState<ReviewOutcome>(
    report.possibleRecurrence ? 'CONFIRM_RECURRENCE' : 'CONFIRM_DAMAGE',
  )
  const [notes, setNotes] = useState('')
  const [duplicateOfId, setDuplicateOfId] = useState('')
  const review = useAction((body: object) => api('/reports/' + report.id + '/review', 'POST', body))
  const candidates = duplicateOptions.filter((o) => o.id !== report.id)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        review.mutate({
          outcome,
          notes,
          ...(outcome === 'MARK_DUPLICATE' ? { duplicateOfId } : {}),
        })
      }}
      className="grid gap-3 p-3.5 rounded-xl bg-surface border border-line mt-3"
    >
      <h5 className="font-semibold text-sm">Inspector observation review</h5>
      <div className="form-grid">
        <Field label="Classification">
          <select
            value={outcome}
            onChange={(e) => setOutcome(e.target.value as ReviewOutcome)}
          >
            {reviewOutcomes.options
              .filter((o) => report.possibleRecurrence || o !== 'CONFIRM_RECURRENCE')
              .map((o) => (
                <option key={o} value={o}>
                  {o === 'CONFIRM_RECURRENCE'
                    ? 'Confirm recurring damage'
                    : o === 'CONFIRM_DAMAGE'
                      ? 'Confirm damage observation'
                      : o === 'MARK_DUPLICATE'
                        ? 'Mark duplicate observation'
                        : o === 'MARK_UNRELATED'
                          ? 'Mark unrelated defect'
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
      <Field label="Observation review notes">
        <textarea
          required
          minLength={3}
          maxLength={1000}
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Document observation confirmation or duplicate reasoning."
        />
      </Field>
      <ErrorText error={review.error} />
      <div>
        <Submit busy={review.isPending}>Save observation review</Submit>
      </div>
    </form>
  )
}

function Evidence({
  images,
  alt,
  illustration,
  canReviewReuse = false,
}: {
  images: ImageAnalysisSummary[]
  alt: string
  illustration: boolean
  canReviewReuse?: boolean
}) {
  const [failed, setFailed] = useState(false)
  if (!images.length || failed)
    return (
      <span className="text-muted text-xs flex gap-1 items-center">
        <ImageOff size={15} />
        Photo unavailable
      </span>
    )
  const img = images[0]
  return (
    <div className="shrink-0 max-w-xs">
      <a
        href={'/api/images/' + img.id}
        target="_blank"
        rel="noopener noreferrer"
        className="block text-xs text-link font-medium w-fit"
      >
        <img
          alt={alt}
          onError={() => setFailed(true)}
          className="rounded-lg border border-line w-32 h-24 bg-white object-cover mb-1"
          src={'/api/images/' + img.id}
        />
        {illustration ? 'Demo illustration' : 'Open photo ↗'}
      </a>
      {!illustration && <ImageQualityBadge image={img} canReviewReuse={canReviewReuse} />}
    </div>
  )
}

function buildComparablePhotos(item: CaseRecord): ComparablePhoto[] {
  const map = new Map<string, ComparablePhoto>()
  item.reports.forEach((r, idx) => {
    r.images.forEach((img) => {
      map.set(img.id, {
        id: img.id,
        label: r.possibleRecurrence
          ? `Recurrence report (${r.id.slice(-6).toUpperCase()})`
          : idx === 0
            ? `Original evidence (${r.id.slice(-6).toUpperCase()})`
            : `Additional evidence (${r.id.slice(-6).toUpperCase()})`,
        kind: r.possibleRecurrence ? 'RECURRENCE' : idx === 0 ? 'ORIGINAL' : 'EVIDENCE',
        capturedAt: r.observedAt,
      })
    })
  })
  item.repairs.forEach((rep, idx) => {
    rep.images.forEach((img) => {
      map.set(img.id, {
        id: img.id,
        label: `Repair #${idx + 1} (${rep.status.toLowerCase()})`,
        kind: 'REPAIR',
        capturedAt: rep.completedAt,
      })
    })
  })
  item.recurrenceAlerts.forEach((alert) => {
    if (alert.previousEvidenceImageId && !map.has(alert.previousEvidenceImageId)) {
      map.set(alert.previousEvidenceImageId, {
        id: alert.previousEvidenceImageId,
        label: `Prior repair cycle #${alert.cycleNumber}`,
        kind: 'REPAIR',
        capturedAt: alert.previousRepairDate,
      })
    }
    if (alert.currentEvidenceImageId && !map.has(alert.currentEvidenceImageId)) {
      map.set(alert.currentEvidenceImageId, {
        id: alert.currentEvidenceImageId,
        label: `Recurrence observation (${alert.reportId.slice(-6).toUpperCase()})`,
        kind: 'RECURRENCE',
        capturedAt: alert.newObservationDate,
      })
    }
  })
  return [...map.values()]
}

function Detail({ item, user, data }: { item: CaseRecord; user: User; data: WorkData }) {
  const { role } = user
  const { t, lang } = useI18n()
  const officer = role === 'MUNICIPAL_OFFICER'
  const canReviewReuse = ['INSPECTOR', 'MUNICIPAL_OFFICER', 'ADMINISTRATOR'].includes(role)
  const canChange = officer && ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'REWORK'].includes(item.status)
  const seeded = item.origin === 'seeded'
  const [showCompare, setShowCompare] = useState(false)
  const comparablePhotos = buildComparablePhotos(item)
  const trackingCode = `RW-CASE-${item.id.slice(-8).toUpperCase()}`
  const duplicateOptions =
    item.siteReports ??
    data.cases
      .filter((c) => c.site.id === item.site.id)
      .flatMap((c) => c.reports.map((r) => ({ id: r.id, description: r.description, observedAt: r.observedAt })))

  return (
    <div className="border-t border-line p-4 sm:p-6 grid gap-5 text-sm min-w-0">
      <div className="flex items-start justify-between gap-3 flex-wrap min-w-0">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="tag font-mono">{trackingCode}</span>
            <span className="tag font-mono">RW-{item.site.id.slice(-8).toUpperCase()}</span>
          </div>
          <h3 className="font-semibold">
            {item.site.landmark || item.site.road}
            {item.site.direction ? ` · ${item.site.direction}` : ''}
          </h3>
          <p className="text-muted mt-1">
            {item.site.latitude.toFixed(5)}, {item.site.longitude.toFixed(5)}
          </p>
          {item.priority && (
            <div className="mt-1.5 grid gap-0.5">
              <p className="text-xs font-medium text-link">
                Inspection priority: {item.priority.reason}
                {item.priority.riskScore != null ? ` · Risk ${item.priority.riskScore}/100` : ''}
              </p>
              {item.priority.riskFactors && item.priority.riskFactors.length > 0 && (
                <p className="text-[11px] text-muted">
                  {item.priority.riskFactors
                    .filter((f) => f.points > 0)
                    .map((f) => `${f.label}: ${f.points}/${f.maxPoints} pts`)
                    .join(' · ')}
                </p>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 max-w-full min-w-0">
          {comparablePhotos.length >= 2 && (
            <Button
              type="button"
              size="sm"
              variant={showCompare ? 'default' : 'outline'}
              onClick={() => setShowCompare((v) => !v)}
            >
              <SplitSquareHorizontal size={15} />
              {showCompare
                ? lang === 'hi'
                  ? 'फ़ोटो तुलना छिपाएं'
                  : 'Hide photo comparison'
                : lang === 'hi'
                  ? 'फ़ोटो की तुलना करें'
                  : 'Compare photos'}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="max-w-full whitespace-normal h-auto py-1.5"
            asChild
          >
            <a href={`/api/cases/${item.id}/report.pdf`} target="_blank" rel="noopener noreferrer">
              <FileDown size={14} />
              {t('download_case_pdf')}
            </a>
          </Button>
          <Link
            to={'/track?q=' + encodeURIComponent(item.id)}
            className="flex gap-1 items-center text-link font-medium text-xs"
          >
            <ExternalLink size={14} />
            {t('track_publicly')}
          </Link>
          <Link
            to={'/road-history?site=' + item.site.id}
            className="flex gap-1 items-center text-link font-medium"
          >
            <History size={16} />
            {t('nav_road_history')}
          </Link>
        </div>
      </div>

      {showCompare && comparablePhotos.length >= 2 && (
        <PhotoCompare
          caseId={item.id}
          photos={comparablePhotos}
          onClose={() => setShowCompare(false)}
        />
      )}

      {item.recurrenceAlerts.map((alert) => (
        <RecurrenceAlert
          key={alert.reportId}
          alert={alert}
          caseId={item.id}
          siteId={item.site.id}
          canInspect={role === 'INSPECTOR'}
          duplicateOptions={duplicateOptions}
        />
      ))}

      {item.reports.map((r) => {
        const coveredByPendingAlert = item.recurrenceAlerts.some(
          (a) => a.reportId === r.id && a.status === 'PENDING_REVIEW',
        )
        return (
          <div key={r.id} className="flex flex-wrap gap-4 border-t border-line pt-4 first:border-t-0 first:pt-0">
            <Evidence
              images={r.images}
              alt="Reported road condition"
              illustration={seeded}
              canReviewReuse={canReviewReuse}
            />
            <div className="flex-1 min-w-44">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <h4 className="font-semibold">Complaint · {r.id.slice(-8).toUpperCase()}</h4>
                <span className="tag">{r.status}</span>
                {r.recurrenceStatus !== 'NONE' && (
                  <span className="tag">{recurrenceLabels[r.recurrenceStatus]}</span>
                )}
              </div>
              <p>{r.description}</p>
              <p className="text-muted mt-2 text-xs">
                {dateTime(r.observedAt)}
                {r.gpsAccuracy != null ? ` · GPS ±${Math.round(r.gpsAccuracy)} m` : ''}
                {r.direction ? ` · ${r.direction}` : ''}
                {r.supportCount > 0 ? ` · ${r.supportCount} supporter(s)` : ''}
              </p>
              {r.reviewNotes && (
                <p className="text-xs mt-1.5 text-muted">
                  Inspector review{r.reviewedAt ? ` (${dateTime(r.reviewedAt)})` : ''}: {r.reviewNotes}
                </p>
              )}
              {role === 'INSPECTOR' && r.reviewedAt === null && !coveredByPendingAlert && (
                <ObservationReview report={r} duplicateOptions={duplicateOptions} />
              )}
            </div>
          </div>
        )
      })}

      <div className="form-grid">
        <div>
          <p className="text-muted text-xs mb-1">Municipal officer</p>
          {item.officer?.name || 'Awaiting assignment'}
        </div>
        <div>
          <p className="text-muted text-xs mb-1">Contractor</p>
          {item.contractor?.name || 'Not assigned'}
        </div>
      </div>

      {item.inspections.map((ins) => (
        <section className="grid gap-2 border-t border-line pt-4" key={ins.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold">Inspection · {ins.inspector.name}</h4>
            <div className="flex flex-wrap gap-1.5">
              {ins.intervalDays != null && (
                <span className="tag">{ins.intervalDays}-day follow-up</span>
              )}
              <span className="tag">
                {ins.inspectedAt
                  ? 'Completed'
                  : new Date(ins.scheduledAt).getTime() < Date.now()
                    ? 'Overdue'
                    : 'Upcoming'}
              </span>
            </div>
          </div>
          <p className="text-muted">Scheduled for {dateTime(ins.scheduledAt)}</p>
          {ins.notes && <p className="text-xs text-muted">Scope note: {ins.notes}</p>}
          {ins.inspectedAt ? (
            <p>
              {dateTime(ins.inspectedAt)} · {ins.findings}
            </p>
          ) : (
            ins.inspector.id === user.id &&
            role === 'INSPECTOR' && (
              <Action
                id={item.id}
                label="Record inspection"
                base={{ action: 'inspect', inspectionId: ins.id }}
              >
                <Field label="Follow-up findings">
                  <textarea name="findings" required minLength={3} maxLength={1000} />
                </Field>
              </Action>
            )
          )}
        </section>
      ))}

      {item.repairs.map((r) => {
        const citizen = role === 'CITIZEN'
        const hasCitizenFeedback =
          citizen && r.verifications.some((v) => v.reviewerId === user.id)
        const canInspectorReview = role === 'INSPECTOR' && r.status === 'SUBMITTED'
        return (
          <section key={r.id} className="border-t border-line pt-4 grid gap-4">
            <div className="flex gap-4 flex-wrap">
              <Evidence
                images={r.images}
                alt="Repair completion evidence"
                illustration={r.origin === 'seeded'}
                canReviewReuse={canReviewReuse}
              />
              <div className="flex-1 min-w-44">
                <h4 className="font-semibold">Repair · {r.status.toLowerCase()}</h4>
                <p className="text-muted mt-1">
                  {r.contractor?.name} · {dateTime(r.completedAt)}
                  {r.expenditureInr != null ? ` · Expenditure: ${formatInr(r.expenditureInr)}` : ''}
                </p>
                {(r.contractRef || r.warrantyMonths != null) && (
                  <p className="text-xs text-muted mt-1">
                    {r.contractRef ? `Contract ref: ${r.contractRef}` : 'No contract ref'}
                    {r.warrantyMonths != null ? ` · Warranty: ${r.warrantyMonths} months` : ''}
                    {r.warrantyExpiresAt ? ` (expires ${dateTime(r.warrantyExpiresAt)})` : ''}
                  </p>
                )}
                {r.warrantyReviewRequired && (
                  <p className="mt-2 rounded-lg border border-amber-400/70 bg-amber-50/90 dark:bg-amber-950/35 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <ShieldAlert size={14} className="shrink-0" />
                    {r.warrantyNotice ?? 'Potential warranty review required.'}
                  </p>
                )}
                <p className="mt-2">{r.notes}</p>
              </div>
            </div>
            <WarrantyAndDocs
              repair={r}
              canEdit={officer || role === 'ADMINISTRATOR'}
            />
            {r.verifications.map((v) => (
              <div key={v.reviewerId} className="border-l-2 border-blue-400 pl-3 text-sm grid gap-1">
                <p>
                  <b>
                    {roleNames[v.role]} · {v.decision === 'APPROVE' ? 'Approved' : 'Rejected'}
                  </b>{' '}
                  · {dateTime(v.createdAt)}
                  {v.citizenOutcome && (
                    <span className="tag ml-2">
                      {citizenFeedbackOutcomeLabels[v.citizenOutcome]}
                    </span>
                  )}
                  {v.requestedReinspection && (
                    <span className="tag ml-1.5 !bg-amber-100 !text-amber-900 dark:!bg-amber-900/60 dark:!text-amber-200">
                      Reinspection requested
                    </span>
                  )}
                </p>
                <p>{v.notes}</p>
                {v.evidenceImageId && (
                  <a
                    href={'/api/images/' + v.evidenceImageId}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-link font-medium inline-flex items-center gap-1"
                  >
                    <Camera size={12} />
                    View citizen follow-up photo
                  </a>
                )}
              </div>
            ))}
            {canInspectorReview && (
              <Action
                id={item.id}
                base={{ action: 'verify', repairId: r.id }}
                label="Save decision"
              >
                <Field label="Review repair evidence">
                  <select name="decision" required defaultValue="">
                    <option value="">Choose a decision</option>
                    <option value="APPROVE">Approve</option>
                    <option value="REJECT">Reject and request rework</option>
                  </select>
                </Field>
                <Field label="Review notes">
                  <textarea required name="notes" minLength={3} maxLength={1000} />
                </Field>
              </Action>
            )}
            {citizen && r.status === 'APPROVED' && (
              <CitizenVerificationSection
                caseId={item.id}
                repairId={r.id}
                hasExisting={Boolean(hasCitizenFeedback)}
              />
            )}
          </section>
        )
      })}

      {role === 'ADMINISTRATOR' && (
        <Action id={item.id} base={{ action: 'officer' }} label="Assign officer">
          <Field label="Municipal officer">
            <select name="officerId" required defaultValue="">
              <option value="">Select officer</option>
              {data.officers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
        </Action>
      )}
      {officer && item.status !== 'REPAIRED' && (
        <Action id={item.id} base={{ action: 'review' }} label="Record officer review">
          <Field label="Officer review notes">
            <textarea
              name="notes"
              required
              minLength={3}
              maxLength={1000}
              placeholder="Record site assessment or repair scoping notes."
            />
          </Field>
        </Action>
      )}
      {(officer || role === 'INSPECTOR') && (
        <Action id={item.id} base={{ action: 'severity' }} label="Update severity">
          <Field label="Damage severity">
            <select name="severity" defaultValue={item.severity}>
              {severities.options.map((s) => (
                <option key={s} value={s}>
                  {severityLabels[s as Severity]}
                </option>
              ))}
            </select>
          </Field>
        </Action>
      )}
      {officer && ['OPEN', 'ASSIGNED', 'REWORK'].includes(item.status) && (
        <Action id={item.id} label="Assign contractor" base={{ action: 'contractor' }}>
          <Field label="Contractor">
            <select required name="contractorId" defaultValue="">
              <option value="">Choose an active contractor</option>
              {data.contractors.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name} · {c.city}
                </option>
              ))}
            </select>
          </Field>
        </Action>
      )}
      {officer && item.contractor?.active && ['ASSIGNED', 'REWORK'].includes(item.status) && (
        <Action id={item.id} base={{ action: 'start_repair' }} label="Mark repair started">
          <Field label="Work start note (optional)">
            <input name="notes" maxLength={1000} placeholder="Crew mobilized on site" />
          </Field>
        </Action>
      )}
      {(officer || role === 'INSPECTOR' || role === 'ADMINISTRATOR') &&
        data.inspectors.length > 0 && (
          <FollowUpScheduleForm id={item.id} inspectors={data.inspectors} />
        )}
      {canChange && item.contractor?.active && (
        <Action id={item.id} base={{}} label="Submit repair evidence" upload>
          <Field label="Repair completion photo" hint="One JPG, PNG or WebP up to 5 MB.">
            <input required type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
          </Field>
          <Field label="Completion notes">
            <textarea name="notes" required minLength={3} maxLength={1000} />
          </Field>
          <div className="form-grid">
            <Field
              label="Recorded expenditure (₹ INR, optional)"
              hint="Enter whole rupees spent if verified from work bill."
            >
              <input type="number" name="expenditureInr" min={0} max={100000000} step={1} placeholder="e.g. 95000" />
            </Field>
            <Field label="Contract reference (optional)" hint="Work order or contract number">
              <input name="contractRef" maxLength={120} placeholder="e.g. NOD-RR-2026-072" />
            </Field>
            <Field label="Warranty duration (months, optional)" hint="Months from completion">
              <input type="number" name="warrantyMonths" min={0} max={120} step={1} placeholder="e.g. 12" />
            </Field>
          </div>
        </Action>
      )}
    </div>
  )
}

function WarrantyAndDocs({
  repair,
  canEdit,
}: {
  repair: CaseRecord['repairs'][number]
  canEdit: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [contractRef, setContractRef] = useState(repair.contractRef ?? '')
  const [warrantyMonths, setWarrantyMonths] = useState(
    repair.warrantyMonths != null ? String(repair.warrantyMonths) : '',
  )
  const [expenditureInr, setExpenditureInr] = useState(
    repair.expenditureInr != null ? String(repair.expenditureInr) : '',
  )
  const [docType, setDocType] = useState<RepairDocumentType>('WARRANTY_DOC')
  const [file, setFile] = useState<File | null>(null)

  const saveWarranty = useAction(() =>
    api(`/repairs/${repair.id}/warranty`, 'PATCH', {
      contractRef: contractRef.trim() || null,
      warrantyMonths: warrantyMonths.trim() === '' ? null : Number(warrantyMonths),
      expenditureInr: expenditureInr.trim() === '' ? null : Number(expenditureInr),
    }),
  )

  const uploadDoc = useAction(() => {
    if (!file) throw new Error('Choose a PDF or image supporting document first.')
    const body = new FormData()
    body.append('document', file)
    body.append('docType', docType)
    return api(`/repairs/${repair.id}/documents`, 'POST', body)
  })

  const docs = repair.documents ?? []
  if (!docs.length && !canEdit) return null

  return (
    <div className="grid gap-2.5">
      {docs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted font-medium">Supporting documents:</span>
          {docs.map((doc) => (
            <a
              key={doc.id}
              href={`/api/documents/${doc.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="tag !bg-soft hover:underline inline-flex items-center gap-1"
            >
              <FileText size={12} />
              {doc.docType} · {doc.fileName}
            </a>
          ))}
        </div>
      )}
      {canEdit && (
        <div className="min-w-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="max-w-full whitespace-normal h-auto py-2 text-left"
            onClick={() => setEditing((v) => !v)}
          >
            <FileUp size={14} />
            {editing ? 'Hide warranty & document tools' : 'Edit warranty, expenditure & documents'}
          </Button>
          {editing && (
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  saveWarranty.mutate(undefined)
                }}
                className="grid gap-3 p-3.5 rounded-xl bg-surface border border-line"
              >
                <h5 className="font-semibold text-sm">Record repair warranty & cost</h5>
                <Field label="Contract reference">
                  <input
                    value={contractRef}
                    onChange={(e) => setContractRef(e.target.value)}
                    maxLength={120}
                    placeholder="e.g. DEL-PW-2026-041"
                  />
                </Field>
                <div className="form-grid">
                  <Field label="Warranty months">
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={warrantyMonths}
                      onChange={(e) => setWarrantyMonths(e.target.value)}
                      placeholder="12"
                    />
                  </Field>
                  <Field label="Recorded expenditure (₹ INR)">
                    <input
                      type="number"
                      min={0}
                      max={100000000}
                      value={expenditureInr}
                      onChange={(e) => setExpenditureInr(e.target.value)}
                      placeholder="145000"
                    />
                  </Field>
                </div>
                <ErrorText error={saveWarranty.error} />
                <div className="flex items-center gap-2">
                  <Submit busy={saveWarranty.isPending}>Save warranty details</Submit>
                  {saveWarranty.isSuccess && (
                    <span className="text-link text-xs" role="status">
                      Saved
                    </span>
                  )}
                </div>
              </form>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  uploadDoc.mutate(undefined, { onSuccess: () => setFile(null) })
                }}
                className="grid gap-3 p-3.5 rounded-xl bg-surface border border-line"
              >
                <h5 className="font-semibold text-sm">Upload supporting document</h5>
                <Field label="Document type">
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as RepairDocumentType)}
                  >
                    {repairDocumentTypes.options.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Document file" hint="PDF, JPG, PNG, or WebP up to 5 MB.">
                  <input
                    type="file"
                    className="w-full max-w-full min-w-0"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </Field>
                <ErrorText error={uploadDoc.error} />
                <div className="flex items-center gap-2">
                  <Submit busy={uploadDoc.isPending}>Upload document</Submit>
                  {uploadDoc.isSuccess && (
                    <span className="text-link text-xs" role="status">
                      Uploaded
                    </span>
                  )}
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function FollowUpScheduleForm({
  id,
  inspectors,
}: {
  id: string
  inspectors: WorkData['inspectors']
}) {
  const [preset, setPreset] = useState<'CUSTOM' | '7' | '30' | '90'>('CUSTOM')
  return (
    <Action id={id} base={{ action: 'schedule' }} label="Schedule inspection">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <CalendarClock size={15} className="text-link" />
        Schedule follow-up inspection
      </div>
      <div className="form-grid">
        <Field label="Inspector">
          <select required name="inspectorId" defaultValue="">
            <option value="">Choose an inspector</option>
            {inspectors.map((i) => (
              <option value={i.id} key={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Follow-up window">
          <select
            name="presetDays"
            value={preset}
            onChange={(e) => setPreset(e.target.value as typeof preset)}
          >
            <option value="CUSTOM">Custom date</option>
            <option value="7">7 days</option>
            <option value="30">30 days</option>
            <option value="90">90 days</option>
          </select>
        </Field>
        {preset === 'CUSTOM' && (
          <Field label="Inspection time (IST)">
            <input required type="datetime-local" name="scheduledAt" />
          </Field>
        )}
        <Field label="Follow-up note (optional)">
          <input name="notes" maxLength={500} placeholder="Surface & warranty check" />
        </Field>
      </div>
    </Action>
  )
}

function CitizenVerificationSection({
  caseId,
  repairId,
  hasExisting,
}: {
  caseId: string
  repairId: string
  hasExisting: boolean
}) {
  const [open, setOpen] = useState(!hasExisting)
  const [selection, setSelection] = useState(hasExisting ? 'DAMAGE_RETURNED' : '')
  const [notes, setNotes] = useState('')
  const [requestReinspection, setRequestReinspection] = useState(false)
  const [file, setFile] = useState<File | null>(null)

  const submit = useAction(async () => {
    const outcome: CitizenFeedbackOutcome =
      selection === 'APPROVE'
        ? 'VISIBLE_IMPROVEMENT'
        : (selection as CitizenFeedbackOutcome)
    const body = new FormData()
    if (file) body.append('photo', file)
    body.append(
      'details',
      JSON.stringify({
        repairId,
        outcome,
        notes,
        requestReinspection,
      }),
    )
    return api(`/cases/${caseId}/citizen-feedback`, 'POST', body)
  })

  if (!open) {
    return (
      <div className="min-w-0">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="max-w-full whitespace-normal h-auto py-2 text-left"
          onClick={() => setOpen(true)}
        >
          Update feedback or report returning damage
        </Button>
      </div>
    )
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit.mutate(undefined, {
          onSuccess: () => {
            setNotes('')
            setFile(null)
            setRequestReinspection(false)
            setOpen(false)
          },
        })
      }}
      className="grid gap-3 p-4 rounded-xl bg-surface border border-line"
    >
      <p className="text-xs text-muted">
        Citizen verification is recorded separately from official inspector repair approval.
      </p>
      <Field label="Does the repair match what you see?">
        <select
          name="decision"
          required
          value={selection}
          onChange={(e) => setSelection(e.target.value)}
        >
          <option value="">Choose a decision</option>
          <option value="APPROVE">Yes, repair confirmed (Visible improvement)</option>
          <option value="DAMAGE_REMAINS">No, damage remains</option>
          <option value="DAMAGE_RETURNED">Damage returned after repair</option>
        </select>
      </Field>
      <Field label="Review notes">
        <textarea
          required
          name="notes"
          minLength={3}
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </Field>
      <div className="form-grid">
        <Field label="Additional evidence photo (optional)" hint="JPG, PNG or WebP up to 5 MB.">
          <input
            type="file"
            className="w-full max-w-full min-w-0"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </Field>
        <label className="flex items-center gap-2 text-sm pt-5 cursor-pointer">
          <input
            type="checkbox"
            checked={requestReinspection}
            onChange={(e) => setRequestReinspection(e.target.checked)}
          />
          Request reinspection
        </label>
      </div>
      <ErrorText error={submit.error} />
      <div className="flex flex-wrap items-center gap-3">
        <Submit busy={submit.isPending}>Send verification</Submit>
        {hasExisting && (
          <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        )}
        {submit.isSuccess && (
          <span className="text-link text-sm" role="status">
            Saved
          </span>
        )}
      </div>
    </form>
  )
}

export default function Cases({ verification = false }: { verification?: boolean }) {
  const user = useSession().data!
  const { t, lang, workTitleLabel, statusLabel, severityLabel, categoryLabel } = useI18n()
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)
  const { data, isPending, isError, refetch } = useCases(user.id, verification ? undefined : filters)
  const [open, setOpen] = useState<string>()
  const verifyCitizen = user.role === 'CITIZEN'
  const isStaff = ['MUNICIPAL_OFFICER', 'INSPECTOR', 'ADMINISTRATOR'].includes(user.role)
  const items = (data?.cases ?? []).filter(
    (item) =>
      !verification ||
      item.repairs.some((r) =>
        verifyCitizen ? r.status === 'APPROVED' : r.status === 'SUBMITTED',
      ),
  )
  const cities = [...new Set((data?.cases ?? []).map((c) => c.site.city))].sort()
  const filtered = items
  return (
    <div className="grid gap-4 min-w-0">
      <Heading
        title={verification ? t('nav_repair_verification') : workTitleLabel(user.role)}
        description={
          verification
            ? verifyCitizen
              ? lang === 'hi'
                ? 'अपनी शिकायतों पर स्वीकृत मरम्मत की जांच करें। आपकी प्रतिक्रिया अलग से दर्ज होती है।'
                : 'Check approved repairs on your complaints. Your feedback is recorded separately.'
              : lang === 'hi'
                ? 'दावे को स्वीकृत करने या पुनः कार्य का अनुरोध करने से पहले फ़ोटो की तुलना करें।'
                : 'Compare photos before approving a claim or requesting rework.'
            : user.role === 'INSPECTOR'
              ? lang === 'hi'
                ? 'शीघ्र पुनरावृत्ति विंडो, पूर्व पुष्ट पुनरावृत्तियों और प्रतीक्षा समय के अनुसार क्रमबद्ध।'
                : 'Prioritised by early recurrence window, prior confirmed recurrences and waiting time.'
              : lang === 'hi'
                ? 'साक्ष्य, आवंटन और प्रगति देखने के लिए शिकायत खोलें।'
                : 'Open a complaint to see its evidence, assignments and progress.'
        }
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to={withFilters('/live-map', filters)}>
              <MapPinned />
              {t('live_map')}
            </Link>
          </Button>
          {verifyCitizen && (
            <Button asChild>
              <Link to="/report-damage">
                <Camera />
                {t('report_damage')}
              </Link>
            </Button>
          )}
        </div>
      </Heading>
      {!verification && (
        <FilterBar
          filters={filters}
          onChange={(next) => setParams(filtersToSearchParams(next))}
          onReset={() => setParams({})}
          cities={cities}
          contractors={isStaff ? data?.contractors : undefined}
          advancedSearch
        />
      )}
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : (
        <section className="panel min-w-0">
          <div className="panel-head flex-wrap">
            <h3>
              {filtered.length} {filtered.length === 1 ? 'complaint' : 'complaints'}
            </h3>
            {!verification && (
              <select
                className="control !w-auto"
                value={filters.status ?? ''}
                aria-label="Filter complaints"
                onChange={(e) => {
                  const val = e.target.value
                  const next = { ...filters }
                  if (!val) delete next.status
                  else next.status = val as SharedFilters['status']
                  setParams(filtersToSearchParams(next))
                }}
              >
                <option value="">All statuses</option>
                <option value="ACTIVE">Open / Unresolved complaints</option>
                {Object.entries(workLabels).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value}
                  </option>
                ))}
              </select>
            )}
          </div>
          {!filtered.length ? (
            <Empty
              icon={<ClipboardList size={32} />}
              title={verification ? 'No repairs to verify' : 'No matching complaints'}
              description={
                verification
                  ? 'Eligible repairs will appear here after submission or review.'
                  : 'Your list will update as new reports are received.'
              }
            />
          ) : (
            filtered.map((item) => (
              <article key={item.id} className="border-t border-line min-w-0">
                <button
                  className="w-full text-left p-4 sm:p-5 flex gap-3 items-center hover:bg-soft min-w-0"
                  onClick={() => setOpen(open === item.id ? undefined : item.id)}
                  aria-expanded={open === item.id}
                >
                  <div className="flex-1 min-w-0 flex items-center gap-3 justify-between flex-wrap">
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-semibold">
                        {item.site.road}, {item.site.city}
                      </h3>
                      <p className="text-muted mt-1.5 text-[13px]">
                        {categoryLabel(item.category)} · {dateTime(item.createdAt)} ·{' '}
                        <span className="font-mono">RW-CASE-{item.id.slice(-8).toUpperCase()}</span>
                        {item.origin === 'seeded'
                          ? lang === 'hi'
                            ? ' · डेमो नमूना'
                            : ' · Demo seed'
                          : ''}
                      </p>
                      {item.priority && (
                        <p className="text-xs font-medium text-amber-800 dark:text-amber-300 mt-1">
                          {item.priority.reason}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 items-center">
                      <span className="tag">{severityLabel(item.severity)}</span>
                      {item.recurrenceAlerts.some((a) => a.status === 'PENDING_REVIEW') && (
                        <span className="tag !bg-amber-100 !text-amber-900 dark:!bg-amber-900/60 dark:!text-amber-200">
                          {lang === 'hi' ? 'संभावित पुनरावृत्ति' : 'Possible recurrence'}
                        </span>
                      )}
                      {item.recurrenceAlerts.some((a) => a.status === 'CONFIRMED') && (
                        <span className="tag !bg-red-100 !text-red-800 dark:!bg-red-900/60 dark:!text-red-200">
                          {lang === 'hi' ? 'पुष्ट पुनरावृत्ति' : 'Confirmed recurrence'}
                        </span>
                      )}
                      <span
                        className={
                          'tag ' +
                          (item.status === 'REPAIRED'
                            ? '!bg-green-50 !text-green-800 dark:!bg-green-950/60 dark:!text-green-200'
                            : item.status === 'REWORK'
                              ? '!bg-orange-50 !text-orange-800 dark:!bg-orange-950/60 dark:!text-orange-200'
                              : '')
                        }
                      >
                        {statusLabel(item.status)}
                      </span>
                    </div>
                  </div>
                  <ChevronDown
                    size={18}
                    className={
                      'shrink-0 text-muted transition ' + (item.id === open ? 'rotate-180' : '')
                    }
                  />
                </button>
                {item.id === open && <Detail item={item} user={user} data={data} />}
              </article>
            ))
          )}
        </section>
      )}
    </div>
  )
}
