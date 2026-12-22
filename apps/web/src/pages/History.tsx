import { useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  History as HistoryIcon,
  MapPinned,
  Clock,
  Wrench,
  ClipboardCheck,
  ShieldCheck,
  ShieldAlert,
  ExternalLink,
  FileDown,
  IndianRupee,
  ImageOff,
} from 'lucide-react'
import type { PublicHistory, TimelineEventKind } from '@roadwatch/contracts'
import { Heading, Loading, Failure, Empty } from '@/components/Common'
import { useSites } from '@/lib/queries'
import { api } from '@/lib/session'
import { dateTime } from '@/lib/utils'
import { Field } from '@/components/Forms'
import { Button } from '@/components/ui/button'
import { RecurrenceAlert } from '@/components/RecurrenceAlert'
import { QrCodeBox } from '@/components/QrCodeBox'
import {
  InspectionRiskExplainCard,
  RoadHealthExplainCard,
  formatInr,
} from '@/components/HealthAndRiskCard'

type TimelineFilter = 'ALL' | 'COMPLAINTS' | 'REPAIRS' | 'INSPECTIONS'

const filterGroups: Record<TimelineFilter, TimelineEventKind[] | null> = {
  ALL: null,
  COMPLAINTS: ['INITIAL_COMPLAINT', 'LINKED_COMPLAINT', 'CITIZEN_FEEDBACK'],
  REPAIRS: ['OFFICER_REVIEW', 'CONTRACTOR_ASSIGNMENT', 'REPAIR_STARTED', 'COMPLETION_EVIDENCE', 'SUBSEQUENT_REPAIR'],
  INSPECTIONS: ['INSPECTION_RESULT', 'RECURRENCE_OBSERVATION', 'RECURRENCE_CONFIRMATION'],
}

function TimelineImage({ imageId, hasEvidence }: { imageId: string | null; hasEvidence: boolean }) {
  const [failed, setFailed] = useState(false)
  if (!hasEvidence) return null
  if (imageId && !failed) {
    return (
      <a
        href={'/api/images/' + imageId}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block mt-2 text-xs text-link font-medium"
      >
        <img
          src={'/api/images/' + imageId}
          alt="Timeline event evidence"
          onError={() => setFailed(true)}
          className="rounded-lg border border-line w-28 h-20 object-cover bg-white mb-1"
        />
        Open photo ↗
      </a>
    )
  }
  return (
    <p className="text-xs text-muted mt-2 flex items-center gap-1">
      <ImageOff size={14} />
      Photo evidence on file (access restricted to case participants and staff)
    </p>
  )
}

export default function History() {
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<TimelineFilter>('ALL')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const list = useSites()
  const sites = list.data?.sites || []
  const selected = sites.find((s) => s.id === params.get('site')) ?? sites[0]
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['history', selected?.id],
    enabled: !!selected,
    queryFn: () => api<PublicHistory>('/sites/' + selected.id + '/history'),
  })

  const summary = data?.summary
  const timeline = (data?.timeline ?? []).filter((e) => {
    const allowed = filterGroups[filter]
    return !allowed || allowed.includes(e.kind)
  })

  return (
    <>
      <Heading
        title="Road History"
        description="Permanent road repair memory from the first report across every repair cycle and inspection."
      />
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <Failure retry={list.refetch} />
      ) : !sites.length ? (
        <section className="panel">
          <Empty
            icon={<HistoryIcon />}
            title="No road history yet"
            description="The first complaint will open a timeline for its location."
          />
        </section>
      ) : (
        <div className="grid gap-5 min-w-0">
          <div className="grid gap-5 xl:grid-cols-[minmax(310px,2fr)_3fr] items-start min-w-0">
            <section className="panel p-5 grid gap-5 min-w-0">
              <Field label="Road segment">
                <select value={selected.id} onChange={(e) => setParams({ site: e.target.value })}>
                  {sites.map((s) => (
                    <option value={s.id} key={s.id}>
                      {s.road}, {s.city}
                      {s.landmark ? ' · ' + s.landmark : ''}
                      {s.direction ? ' (' + s.direction + ')' : ''}
                    </option>
                  ))}
                </select>
              </Field>

              <div className="flex gap-3 text-sm">
                <MapPinned className="text-link shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 grid gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-base">
                      {selected.road}, {selected.city}
                    </h3>
                    {selected.origin === 'seeded' && <span className="tag">Demo seed</span>}
                  </div>
                  <p className="text-muted">
                    {selected.landmark || 'No landmark recorded'}
                    {selected.direction ? ` · ${selected.direction}` : ''}
                  </p>
                  <p className="text-xs text-muted font-mono break-all">
                    Segment ID: {selected.id}
                  </p>
                  <p className="text-muted text-xs">
                    Coordinates: {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)}
                  </p>
                  <Link
                    to={'/live-map?site=' + selected.id}
                    className="inline-block text-link font-medium mt-1"
                  >
                    View on map →
                  </Link>
                </div>
              </div>

              {summary && (
                <div className="border-t border-line pt-4 grid gap-4 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted">Current condition</span>
                    <span className="tag">{summary.currentCondition}</span>
                  </div>
                  {summary.priority && (
                    <p className="text-xs rounded-lg bg-soft p-2.5 text-ink">
                      Inspection priority: <b>{summary.priority.label}</b> — {summary.priority.reason}
                    </p>
                  )}
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-lg bg-surface border border-line p-3">
                      <dt className="text-xs text-muted">Total complaints</dt>
                      <dd className="text-lg font-semibold mt-0.5">
                        {summary.totalComplaints.toLocaleString('en-IN')}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-surface border border-line p-3">
                      <dt className="text-xs text-muted">Unique defects</dt>
                      <dd className="text-lg font-semibold mt-0.5">
                        {summary.uniqueDefectCount.toLocaleString('en-IN')}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-surface border border-line p-3">
                      <dt className="text-xs text-muted">Confirmed recurring damage</dt>
                      <dd className="text-lg font-semibold mt-0.5">
                        {summary.confirmedRecurringCount.toLocaleString('en-IN')}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-surface border border-line p-3">
                      <dt className="text-xs text-muted">Approved repairs</dt>
                      <dd className="text-lg font-semibold mt-0.5">
                        {summary.approvedRepairCount.toLocaleString('en-IN')}
                      </dd>
                    </div>
                  </dl>
                  <div className="grid gap-4 min-w-0">
                    <div className="text-xs text-muted grid gap-1.5 min-w-0">
                      <p>
                        <b className="text-ink">First reported:</b>{' '}
                        {summary.firstReportedAt ? dateTime(summary.firstReportedAt) : 'No complaints yet'}
                      </p>
                      {summary.lastUpdatedAt && (
                        <p>
                          <b className="text-ink">Last updated:</b> {dateTime(summary.lastUpdatedAt)}
                        </p>
                      )}
                      <p>
                        <b className="text-ink">Assigned contractors:</b>{' '}
                        {summary.contractors.length
                          ? summary.contractors.map((c) => c.name).join(', ')
                          : 'None assigned yet'}
                      </p>
                      <p>
                        <b className="text-ink">Observed durability:</b>{' '}
                        {summary.medianDurabilityDays == null
                          ? summary.cyclesUnderObservation && summary.cyclesUnderObservation > 0
                            ? `Under observation (${summary.cyclesUnderObservation} active cycle)`
                            : 'No confirmed recurrence interval recorded'
                          : summary.medianDurabilityDays < 1 && summary.medianDurabilityHours != null
                            ? `${summary.medianDurabilityHours} hrs (median across ${summary.durabilitySampleSize ?? 0} cycle(s))`
                            : `${summary.medianDurabilityDays} days (median across ${summary.durabilitySampleSize ?? 0} cycle(s))`}
                      </p>
                      {summary.warrantyReviewCount != null && summary.warrantyReviewCount > 0 && (
                        <p className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                          <ShieldAlert size={13} />
                          {summary.warrantyReviewCount} cycle(s): Potential warranty review required.
                        </p>
                      )}
                      {summary.recordedExpenditureInr != null && summary.recordedExpenditureInr > 0 && (
                        <div className="mt-1 rounded-lg border border-line bg-surface p-3 grid gap-1">
                          <p className="font-semibold text-ink flex items-center gap-1.5">
                            <IndianRupee size={13} className="text-link" />
                            Recorded repair expenditure breakdown
                          </p>
                          <p>
                            Total recorded: <b className="text-ink">{formatInr(summary.recordedExpenditureInr)}</b>
                            {' · '}Repeated repair expenditure:{' '}
                            <b className="text-ink">{formatInr(summary.repeatedRepairExpenditureInr ?? 0)}</b>
                            {' · '}Recurrence-associated expenditure:{' '}
                            <b className="text-ink">{formatInr(summary.recurrenceAssociatedExpenditureInr ?? 0)}</b>
                          </p>
                          <p className="text-[11px] text-muted">
                            Recorded figures summarize verified municipal bills for accountability transparency without automated attribution.
                          </p>
                        </div>
                      )}
                      <div className="pt-1 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="max-w-full whitespace-normal h-auto py-1.5"
                          asChild
                        >
                          <Link to={`/roads/${summary.id}`}>
                            <ExternalLink size={14} />
                            Open public road passport
                          </Link>
                        </Button>
                        <Button
                          size="sm"
                          className="max-w-full whitespace-normal h-auto py-1.5"
                          asChild
                        >
                          <a
                            href={`/api/sites/${summary.id}/report.pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <FileDown size={14} />
                            Download Public PDF Report
                          </a>
                        </Button>
                      </div>
                    </div>
                    <QrCodeBox
                      url={
                        typeof window !== 'undefined'
                          ? `${window.location.origin}/roads/${summary.id}`
                          : `/roads/${summary.id}`
                      }
                      label={`RoadWatch Passport · ${summary.road}`}
                    />
                  </div>
                  {summary.healthBreakdown && (
                    <RoadHealthExplainCard breakdown={summary.healthBreakdown} />
                  )}
                  {summary.inspectionRisk && (
                    <InspectionRiskExplainCard risk={summary.inspectionRisk} />
                  )}
                </div>
              )}
            </section>

            <section className="panel p-5 sm:p-6 grid gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold">Location timeline</h3>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['ALL', 'All events'],
                      ['COMPLAINTS', 'Complaints'],
                      ['REPAIRS', 'Repairs'],
                      ['INSPECTIONS', 'Inspections & Recurrence'],
                    ] as const
                  ).map(([key, label]) => (
                    <Button
                      key={key}
                      type="button"
                      size="sm"
                      variant={filter === key ? 'default' : 'outline'}
                      onClick={() => setFilter(key)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>

              {isPending ? (
                <Loading />
              ) : isError ? (
                <Failure retry={refetch} />
              ) : !timeline.length ? (
                <p className="text-sm text-muted">No matching events recorded for this road segment.</p>
              ) : (
                <ol>
                  {timeline.map((event) => {
                    const expanded = expandedId === event.id
                    return (
                      <li
                        className="ml-2 pl-6 relative border-l border-line pb-6 last:pb-1 last:border-transparent"
                        key={event.id}
                      >
                        <span className="absolute -left-1.5 top-1.5 size-3 rounded-full bg-primary ring-4 ring-soft" />
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h4 className="text-[15px] font-semibold">{event.title}</h4>
                            <p className="text-muted text-xs mt-1">
                              {dateTime(event.time)} · Responsible role: <b className="text-ink">{event.role}</b>
                              {event.origin === 'seeded' ? ' · Demo seed' : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="tag">{event.status}</span>
                            {(event.details || event.hasEvidence) && (
                              <button
                                type="button"
                                onClick={() => setExpandedId(expanded ? null : event.id)}
                                className="text-xs text-link font-medium"
                              >
                                {expanded ? 'Hide details' : 'Details'}
                              </button>
                            )}
                          </div>
                        </div>
                        {(expanded || event.kind === 'RECURRENCE_CONFIRMATION' || event.kind === 'RECURRENCE_OBSERVATION') && (
                          <div className="mt-2.5 rounded-lg bg-surface border border-line p-3 text-xs sm:text-sm grid gap-1">
                            {event.details && <p>{event.details}</p>}
                            <TimelineImage
                              imageId={event.evidenceImageId}
                              hasEvidence={event.hasEvidence}
                            />
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ol>
              )}
            </section>
          </div>

          {data && data.recurrenceAlerts.length > 0 && (
            <section className="grid gap-4">
              <h3 className="font-semibold text-lg">Recurrence alerts for this road segment</h3>
              {data.recurrenceAlerts.map((alert) => (
                <RecurrenceAlert key={alert.reportId} alert={alert} siteId={selected.id} />
              ))}
            </section>
          )}

          {data && (
            <div className="grid gap-5 lg:grid-cols-2">
              <section className="panel p-5 grid gap-4">
                <h3 className="font-semibold flex items-center gap-2">
                  <Wrench size={18} className="text-link" />
                  Repair history & durability cycles
                </h3>
                {!data.cycles.length ? (
                  <p className="text-sm text-muted">No approved repairs completed on this road segment yet.</p>
                ) : (
                  <div className="grid gap-3">
                    {data.cycles.map((cycle) => (
                      <div key={cycle.repairId} className="rounded-xl border border-line bg-surface p-4 text-sm grid gap-1.5">
                        <div className="flex flex-wrap justify-between gap-2 items-center">
                          <span className="font-semibold">
                            Repair Cycle #{cycle.cycleNumber} · {cycle.contractor?.name ?? 'Unrecorded contractor'}
                          </span>
                          <span className="tag">
                            {cycle.status === 'RECURRENCE_CONFIRMED'
                              ? `Recurrence · ${cycle.durationLabel}`
                              : cycle.status === 'PENDING_OBSERVATION'
                                ? 'Possible recurrence pending review'
                                : 'No confirmed recurrence recorded'}
                          </span>
                        </div>
                        <p className="text-xs text-muted">
                          Completed {dateTime(cycle.completedAt)}
                          {cycle.observationWindowEnd
                            ? ` · Window closed ${dateTime(cycle.observationWindowEnd)}`
                            : ' · Under ongoing observation'}
                          {cycle.expenditureInr != null ? ` · Cost: ${formatInr(cycle.expenditureInr)}` : ''}
                          {cycle.contractRef ? ` · Contract: ${cycle.contractRef}` : ''}
                          {cycle.warrantyMonths != null ? ` · Warranty: ${cycle.warrantyMonths} months` : ''}
                        </p>
                        <p className="text-xs">{cycle.notes}</p>
                        {cycle.warrantyReviewRequired && (
                          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                            <ShieldAlert size={13} />
                            {cycle.warrantyNotice ?? 'Potential warranty review required.'}
                          </p>
                        )}
                        {cycle.firstObservedAt && (
                          <p className="text-xs font-medium text-red-700 dark:text-red-300 flex items-center gap-1.5 mt-1">
                            <Clock size={13} />
                            Earliest confirmed damage observed {dateTime(cycle.firstObservedAt)} ({cycle.durationLabel} · {cycle.priorityLabel})
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="panel p-5 grid gap-4">
                <h3 className="font-semibold flex items-center gap-2">
                  <ClipboardCheck size={18} className="text-link" />
                  Inspection history
                </h3>
                {!summary?.inspections.length ? (
                  <p className="text-sm text-muted">No scheduled or completed site inspections recorded yet.</p>
                ) : (
                  <div className="grid gap-3">
                    {summary.inspections.map((ins) => (
                      <div key={ins.id} className="rounded-xl border border-line bg-surface p-4 text-sm grid gap-1">
                        <div className="flex flex-wrap justify-between gap-2 items-center">
                          <span className="font-medium flex items-center gap-1.5">
                            <ShieldCheck size={15} className="text-link" />
                            Scheduled {dateTime(ins.scheduledAt)}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {ins.intervalDays != null && (
                              <span className="tag">{ins.intervalDays}-day follow-up</span>
                            )}
                            <span className="tag">{ins.inspectedAt ? 'Completed' : 'Scheduled'}</span>
                          </div>
                        </div>
                        {ins.inspectedAt ? (
                          <p className="text-xs text-muted">
                            Visited {dateTime(ins.inspectedAt)} · {ins.findings}
                          </p>
                        ) : (
                          <p className="text-xs text-muted">Awaiting inspector visit findings.</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </>
  )
}
