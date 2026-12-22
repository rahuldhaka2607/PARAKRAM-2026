import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { ChevronDown, ClipboardList, History, Camera, ImageOff, MapPinned, SplitSquareHorizontal } from 'lucide-react'
import {
  recurrenceLabels,
  reviewOutcomes,
  roleNames,
  severities,
  severityLabels,
  workLabels,
  type CaseRecord,
  type CaseReportItem,
  type ImageAnalysisSummary,
  type ReviewOutcome,
  type Severity,
  type SharedFilters,
  type WorkData,
  type User,
} from '@roadwatch/contracts'
import { api, useSession, useAction } from '@/lib/session'
import { workTitle } from '@/lib/navigation'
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
      evidence.append(
        'details',
        JSON.stringify({
          notes: form.get('notes'),
          ...(expenditureInr !== undefined && Number.isFinite(expenditureInr)
            ? { expenditureInr }
            : {}),
        }),
      )
      return api('/cases/' + id + '/repairs', 'POST', evidence)
    }
    if (form.has('scheduledAt')) {
      const instant = new Date(form.get('scheduledAt') + '+05:30')
      if (!(instant.getTime() > Date.now()))
        throw new Error('Select a future date and time in IST.')
      form.set('scheduledAt', instant.toISOString())
    }
    return api('/cases/' + id + '/actions', 'POST', { ...base, ...Object.fromEntries(form) })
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
  const officer = role === 'MUNICIPAL_OFFICER'
  const canReviewReuse = ['INSPECTOR', 'MUNICIPAL_OFFICER', 'ADMINISTRATOR'].includes(role)
  const canChange = officer && ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'REWORK'].includes(item.status)
  const seeded = item.origin === 'seeded'
  const [showCompare, setShowCompare] = useState(false)
  const comparablePhotos = buildComparablePhotos(item)
  const duplicateOptions =
    item.siteReports ??
    data.cases
      .filter((c) => c.site.id === item.site.id)
      .flatMap((c) => c.reports.map((r) => ({ id: r.id, description: r.description, observedAt: r.observedAt })))

  return (
    <div className="border-t border-line p-4 sm:p-6 grid gap-5 text-sm">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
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
        <div className="flex flex-wrap items-center gap-2">
          {comparablePhotos.length >= 2 && (
            <Button
              type="button"
              size="sm"
              variant={showCompare ? 'default' : 'outline'}
              onClick={() => setShowCompare((v) => !v)}
            >
              <SplitSquareHorizontal size={15} />
              {showCompare ? 'Hide photo comparison' : 'Compare photos'}
            </Button>
          )}
          <Link
            to={'/road-history?site=' + item.site.id}
            className="flex gap-1 items-center text-link font-medium"
          >
            <History size={16} />
            Road history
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
          <h4 className="font-semibold">Inspection · {ins.inspector.name}</h4>
          <p className="text-muted">Scheduled for {dateTime(ins.scheduledAt)}</p>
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
        const canReview =
          (role === 'INSPECTOR' && r.status === 'SUBMITTED') ||
          (citizen &&
            r.status === 'APPROVED' &&
            !r.verifications.some((v) => v.reviewerId === user.id))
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
                <p className="mt-2">{r.notes}</p>
              </div>
            </div>
            {r.verifications.map((v) => (
              <p key={v.reviewerId} className="border-l-2 border-blue-400 pl-3">
                <b>
                  {roleNames[v.role]} · {v.decision === 'APPROVE' ? 'Approved' : 'Rejected'}
                </b>{' '}
                · {dateTime(v.createdAt)}
                <br />
                {v.notes}
              </p>
            ))}
            {canReview && (
              <Action
                id={item.id}
                base={{ action: 'verify', repairId: r.id }}
                label={citizen ? 'Send verification' : 'Save decision'}
              >
                <Field
                  label={citizen ? 'Does the repair match what you see?' : 'Review repair evidence'}
                >
                  <select name="decision" required defaultValue="">
                    <option value="">Choose a decision</option>
                    <option value="APPROVE">{citizen ? 'Yes, repair confirmed' : 'Approve'}</option>
                    <option value="REJECT">
                      {citizen ? 'No, damage remains' : 'Reject and request rework'}
                    </option>
                  </select>
                </Field>
                <Field label="Review notes">
                  <textarea required name="notes" minLength={3} maxLength={1000} />
                </Field>
              </Action>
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
      {officer && (
        <Action id={item.id} base={{ action: 'schedule' }} label="Schedule inspection">
          <div className="form-grid">
            <Field label="Inspector">
              <select required name="inspectorId" defaultValue="">
                <option value="">Choose an inspector</option>
                {data.inspectors.map((i) => (
                  <option value={i.id} key={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Inspection time (IST)">
              <input required type="datetime-local" name="scheduledAt" />
            </Field>
          </div>
        </Action>
      )}
      {canChange && item.contractor?.active && (
        <Action id={item.id} base={{}} label="Submit repair evidence" upload>
          <Field label="Repair completion photo" hint="One JPG, PNG or WebP up to 5 MB.">
            <input required type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
          </Field>
          <Field label="Completion notes">
            <textarea name="notes" required minLength={3} maxLength={1000} />
          </Field>
          <Field
            label="Recorded expenditure (₹ INR, optional)"
            hint="Enter whole rupees spent if verified from work bill."
          >
            <input type="number" name="expenditureInr" min={0} max={100000000} step={1} placeholder="e.g. 95000" />
          </Field>
        </Action>
      )}
    </div>
  )
}

export default function Cases({ verification = false }: { verification?: boolean }) {
  const user = useSession().data!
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
    <div className="grid gap-4">
      <Heading
        title={verification ? 'Repair Verification' : workTitle(user.role)}
        description={
          verification
            ? verifyCitizen
              ? 'Check approved repairs on your complaints. Your feedback is recorded separately.'
              : 'Compare photos before approving a claim or requesting rework.'
            : user.role === 'INSPECTOR'
              ? 'Prioritised by early recurrence window, prior confirmed recurrences and waiting time.'
              : 'Open a complaint to see its evidence, assignments and progress.'
        }
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to={withFilters('/live-map', filters)}>
              <MapPinned />
              Live Map
            </Link>
          </Button>
          {verifyCitizen && (
            <Button asChild>
              <Link to="/report-damage">
                <Camera />
                Report Damage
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
        />
      )}
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : (
        <section className="panel">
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
              <article key={item.id} className="border-t border-line">
                <button
                  className="w-full text-left p-4 sm:p-5 flex gap-3 items-center hover:bg-soft"
                  onClick={() => setOpen(open === item.id ? undefined : item.id)}
                  aria-expanded={open === item.id}
                >
                  <div className="flex-1 flex items-center gap-3 justify-between flex-wrap">
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-semibold">
                        {item.site.road}, {item.site.city}
                      </h3>
                      <p className="text-muted mt-1.5 text-[13px]">
                        {item.category} · {dateTime(item.createdAt)}
                        {item.origin === 'seeded' ? ' · Demo seed' : ''}
                      </p>
                      {item.priority && (
                        <p className="text-xs font-medium text-amber-800 dark:text-amber-300 mt-1">
                          {item.priority.reason}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 items-center">
                      <span className="tag">{severityLabels[item.severity]}</span>
                      {item.recurrenceAlerts.some((a) => a.status === 'PENDING_REVIEW') && (
                        <span className="tag !bg-amber-100 !text-amber-900 dark:!bg-amber-900/60 dark:!text-amber-200">
                          Possible recurrence
                        </span>
                      )}
                      {item.recurrenceAlerts.some((a) => a.status === 'CONFIRMED') && (
                        <span className="tag !bg-red-100 !text-red-800 dark:!bg-red-900/60 dark:!text-red-200">
                          Confirmed recurrence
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
                        {workLabels[item.status]}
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
