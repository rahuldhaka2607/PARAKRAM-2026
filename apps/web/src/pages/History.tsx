import { useI18n } from '@/lib/i18n'
import { useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileDown,
  History as HistoryIcon,
  ImageOff,
  IndianRupee,
  MapPinned,
  ShieldAlert,
  ShieldCheck,
  SplitSquareHorizontal,
  Wrench,
} from 'lucide-react'
import type { PublicHistory, TimelineEvent, TimelineEventKind } from '@roadwatch/contracts'
import { Heading, HistorySkeleton, Failure, Empty } from '@/components/Common'
import { useSites } from '@/lib/queries'
import { api } from '@/lib/session'
import { dateTime } from '@/lib/utils'
import { Field } from '@/components/Forms'
import { Button } from '@/components/ui/button'
import { RecurrenceAlert } from '@/components/RecurrenceAlert'
import { QrCodeBox } from '@/components/QrCodeBox'
import { PhotoCompare, type ComparablePhoto } from '@/components/PhotoCompare'
import {
  InspectionRiskExplainCard,
  RoadHealthExplainCard,
  formatInr,
} from '@/components/HealthAndRiskCard'

type TimelineFilter = 'ALL' | 'COMPLAINTS' | 'REPAIRS' | 'INSPECTIONS'

const filterGroups: Record<TimelineFilter, TimelineEventKind[] | null> = {
  ALL: null,
  COMPLAINTS: ['INITIAL_COMPLAINT', 'LINKED_COMPLAINT', 'CITIZEN_FEEDBACK'],
  REPAIRS: [
    'OFFICER_REVIEW',
    'CONTRACTOR_ASSIGNMENT',
    'REPAIR_STARTED',
    'COMPLETION_EVIDENCE',
    'SUBSEQUENT_REPAIR',
  ],
  INSPECTIONS: ['INSPECTION_RESULT', 'RECURRENCE_OBSERVATION', 'RECURRENCE_CONFIRMATION'],
}

type StageMeta = {
  stageLabel: 'Original damage' | 'Repair completion' | 'Verification' | 'New damage' | 'Confirmed recurrence'
  icon: typeof Camera
  dotClass: string
  badgeClass: string
  cardAccent: string
}

function stageForEvent(kind: TimelineEventKind): StageMeta {
  switch (kind) {
    case 'INITIAL_COMPLAINT':
    case 'LINKED_COMPLAINT':
      return {
        stageLabel: 'Original damage',
        icon: Camera,
        dotClass: 'bg-primary text-white ring-4 ring-blue-100 dark:ring-blue-950',
        badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-200',
        cardAccent: 'border-l-4 border-l-primary',
      }
    case 'CONTRACTOR_ASSIGNMENT':
    case 'REPAIR_STARTED':
    case 'COMPLETION_EVIDENCE':
    case 'SUBSEQUENT_REPAIR':
      return {
        stageLabel: 'Repair completion',
        icon: Wrench,
        dotClass: 'bg-sky-600 text-white ring-4 ring-sky-100 dark:ring-sky-950',
        badgeClass: 'bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-200',
        cardAccent: 'border-l-4 border-l-sky-600',
      }
    case 'OFFICER_REVIEW':
    case 'INSPECTION_RESULT':
    case 'CITIZEN_FEEDBACK':
      return {
        stageLabel: 'Verification',
        icon: CheckCircle2,
        dotClass: 'bg-success text-white ring-4 ring-green-100 dark:ring-green-950',
        badgeClass: 'bg-green-100 text-green-900 dark:bg-green-950/70 dark:text-green-200',
        cardAccent: 'border-l-4 border-l-success',
      }
    case 'RECURRENCE_OBSERVATION':
      return {
        stageLabel: 'New damage',
        icon: AlertTriangle,
        dotClass: 'bg-warning text-slate-950 ring-4 ring-amber-100 dark:ring-amber-950',
        badgeClass: 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-200',
        cardAccent: 'border-l-4 border-l-warning',
      }
    case 'RECURRENCE_CONFIRMATION':
      return {
        stageLabel: 'Confirmed recurrence',
        icon: ShieldAlert,
        dotClass: 'bg-critical text-white ring-4 ring-red-100 dark:ring-red-950',
        badgeClass: 'bg-red-100 text-red-900 dark:bg-red-950/70 dark:text-red-200',
        cardAccent: 'border-l-4 border-l-critical',
      }
  }
}

const legendStages: { label: StageMeta['stageLabel']; dot: string }[] = [
  { label: 'Original damage', dot: 'bg-primary' },
  { label: 'Repair completion', dot: 'bg-sky-600' },
  { label: 'Verification', dot: 'bg-success' },
  { label: 'New damage', dot: 'bg-warning' },
  { label: 'Confirmed recurrence', dot: 'bg-critical' },
]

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
          className="rounded-lg border border-line w-32 h-24 object-cover bg-white mb-1"
        />
        Open photo ↗
      </a>
    )
  }
  return (
    <p className="text-xs text-muted mt-2 flex items-center gap-1.5">
      <ImageOff size={14} />
      Photo evidence on file (access restricted to case participants and staff)
    </p>
  )
}

function buildCompareSet(timeline: TimelineEvent[]): {
  caseId: string
  photos: ComparablePhoto[]
  beforeId?: string
  afterId?: string
} | null {
  const byDefect = new Map<string, { event: TimelineEvent; photo: ComparablePhoto }[]>()
  for (const ev of timeline) {
    if (!ev.evidenceImageId || !ev.defectId) continue
    const kind: ComparablePhoto['kind'] =
      ev.kind === 'COMPLETION_EVIDENCE' || ev.kind === 'SUBSEQUENT_REPAIR'
        ? 'REPAIR'
        : ev.kind === 'RECURRENCE_OBSERVATION' || ev.kind === 'RECURRENCE_CONFIRMATION'
          ? 'RECURRENCE'
          : ev.kind === 'INITIAL_COMPLAINT'
            ? 'ORIGINAL'
            : 'EVIDENCE'
    const entry = {
      event: ev,
      photo: {
        id: ev.evidenceImageId,
        label: `${ev.title} (${stageForEvent(ev.kind).stageLabel})`,
        kind,
        capturedAt: ev.time,
      },
    }
    const list = byDefect.get(ev.defectId) ?? []
    if (!list.some((x) => x.photo.id === entry.photo.id)) list.push(entry)
    byDefect.set(ev.defectId, list)
  }

  for (const [defectId, entries] of byDefect.entries()) {
    if (entries.length >= 2) {
      const sorted = [...entries].sort(
        (a, b) => new Date(a.photo.capturedAt).getTime() - new Date(b.photo.capturedAt).getTime(),
      )
      const original = sorted.find((x) => x.photo.kind === 'ORIGINAL') ?? sorted[0]
      const repair =
        sorted.find((x) => x.photo.kind === 'REPAIR') ??
        sorted.find((x) => x.photo.kind === 'RECURRENCE') ??
        sorted[sorted.length - 1]
      return {
        caseId: defectId,
        photos: sorted.map((x) => x.photo),
        beforeId: original.photo.id,
        afterId: repair.photo.id,
      }
    }
  }
  return null
}

function EvidenceComparisonStage({ data }: { data: PublicHistory }) {
  const { lang, roadLabel, categoryLabel } = useI18n()
  const hi = lang === 'hi'
  const compareSet = buildCompareSet(data.timeline)
  const latestCycle = data.cycles[data.cycles.length - 1]
  const latestAlert = data.recurrenceAlerts[0]
  const alertCaseId = latestAlert?.defectId ?? null
  const alertPrevId = latestAlert?.previousEvidenceImageId ?? null
  const alertCurrId = latestAlert?.currentEvidenceImageId ?? null
  const hasAnyAlertImg = Boolean(alertCaseId && alertPrevId && alertCurrId)

  return (
    <section className="panel p-5 sm:p-6 grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold flex items-center gap-2">
            <SplitSquareHorizontal size={18} className="text-primary" />
            {hi ? 'साक्ष्य की तुलना और मरम्मत का सत्यापन' : 'Evidence comparison & repair verification state'}
          </h3>
          <p className="text-xs text-muted mt-0.5">
            {hi ? 'क्षति, मरम्मत और उसके बाद के अवलोकनों की तुलना करें।' : 'Compare before-damage, completion, and post-repair observations across verified cycles.'}
          </p>
        </div>
        {latestCycle && (
          <span className="tag">
            {hi ? 'चक्र #' : 'Cycle #'}{latestCycle.cycleNumber} · {latestCycle.contractor?.name ?? 'Recorded cycle'}
          </span>
        )}
      </div>

      {compareSet ? (
        <PhotoCompare
          caseId={compareSet.caseId}
          photos={compareSet.photos}
          initialBeforeId={compareSet.beforeId}
          initialAfterId={compareSet.afterId}
        />
      ) : hasAnyAlertImg && latestAlert && alertCaseId && alertPrevId && alertCurrId ? (
        <PhotoCompare
          caseId={alertCaseId}
          photos={[
            {
              id: alertPrevId,
              label: 'Previous repair evidence',
              kind: 'REPAIR',
              capturedAt: latestAlert.previousRepairDate,
            },
            {
              id: alertCurrId,
              label: 'New observation evidence',
              kind: 'RECURRENCE',
              capturedAt: latestAlert.newObservationDate,
            },
          ]}
          initialBeforeId={alertPrevId}
          initialAfterId={alertCurrId}
        />
      ) : (
        <div className="grid gap-3">
          <div className="grid md:grid-cols-3 gap-3 text-xs sm:text-sm">
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-surface p-4 grid gap-1.5 border-l-4 border-l-primary">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                {hi ? '1 · मूल क्षति का रिकॉर्ड' : '1 · Original defect record'}
              </span>
              <p className="font-semibold text-ink">
                {data.summary.firstReportedIssue
                  ? categoryLabel(data.summary.firstReportedIssue.category)
                  : (hi ? 'प्रारंभिक क्षति दर्ज है' : 'Initial defect on file')}
              </p>
              <p className="text-xs text-muted">
                {data.summary.firstReportedAt
                  ? `${hi ? 'अवलोकन' : 'Observed'} ${dateTime(data.summary.firstReportedAt)}`
                  : (hi ? 'पहले दिनांकित अवलोकन की प्रतीक्षा है' : 'Awaiting first dated observation')}
              </p>
              {data.summary.firstReportedIssue?.summary && (
                <p className="text-xs text-muted">{data.summary.firstReportedIssue.summary}</p>
              )}
            </div>

            <div className="rounded-xl border border-sky-200 dark:border-sky-900 bg-surface p-4 grid gap-1.5 border-l-4 border-l-sky-600">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
                {hi ? '2 · मरम्मत पूर्ण' : '2 · Repair completion'}
              </span>
              <p className="font-semibold text-ink">
                {latestCycle
                  ? `${hi ? 'चक्र #' : 'Cycle #'}${latestCycle.cycleNumber} · ${latestCycle.contractor?.name ?? 'Municipal work'}`
                  : (hi ? 'मरम्मत अभी पूरी नहीं हुई है' : 'No completed repair yet')}
              </p>
              <p className="text-xs text-muted">
                {latestCycle
                  ? `${hi ? 'पूर्ण' : 'Completed'} ${dateTime(latestCycle.completedAt)}${
                      latestCycle.expenditureInr != null
                        ? ` · ${formatInr(latestCycle.expenditureInr)}`
                        : ''
                    }`
                  : (hi ? 'मरम्मत का प्रमाण जमा होने पर यहाँ दिखाई देगा।' : 'Assigned repair completion evidence will appear here once submitted.')}
              </p>
              {latestCycle?.notes && <p className="text-xs text-muted">{latestCycle.notes}</p>}
            </div>

            <div
              className={
                'rounded-xl border bg-surface p-4 grid gap-1.5 border-l-4 ' +
                (latestCycle?.firstObservedAt
                  ? 'border-red-200 dark:border-red-900 border-l-critical'
                  : 'border-green-200 dark:border-green-900 border-l-success')
              }
            >
              <span
                className={
                  'text-[11px] font-semibold uppercase tracking-wide ' +
                  (latestCycle?.firstObservedAt ? 'text-critical' : 'text-success')
                }
              >
                {hi ? '3 · मरम्मत के बाद की स्थिति' : '3 · Post-repair status'}
              </span>
              <p className="font-semibold text-ink">
                {latestCycle?.firstObservedAt
                  ? `${hi ? 'पुष्ट पुनरावृत्ति' : 'Confirmed recurrence'} (${latestCycle.durationLabel})`
                  : latestCycle
                    ? (hi ? 'निगरानी जारी है' : 'Under observation')
                    : roadLabel(data.summary.currentCondition)}
              </p>
              <p className="text-xs text-muted">
                {latestCycle?.firstObservedAt
                  ? `${hi ? 'क्षति फिर दिखी' : 'Follow-up damage observed'} ${dateTime(latestCycle.firstObservedAt)} (${latestCycle.priorityLabel}).`
                  : (hi ? 'फ़ोटो देखने की अनुमति मिलने पर स्लाइडर और ORB तुलना उपलब्ध होगी।' : 'Interactive slider & ORB alignment activate when authorized case photos are accessible.')}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-dashed border-line bg-surface/60 px-3.5 py-2.5 text-xs text-muted flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <ImageOff size={14} className="shrink-0" />
              {hi ? 'निरीक्षण की मूल फ़ोटो केवल संबंधित नागरिक और अधिकृत कर्मचारी देख सकते हैं।' : 'Raw inspection photographs are visible only to case participants and authorised staff.'}
            </span>
            <Link to="/my-reports" className="text-link font-medium hover:underline">
              {hi ? 'शिकायत के साक्ष्य देखें →' : 'Inspect case evidence queue →'}
            </Link>
          </div>
        </div>
      )}
    </section>
  )
}

export default function History() {
  const { lang, roadLabel } = useI18n()
  const hi = lang === 'hi'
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
        title={lang === 'hi' ? 'सड़क का इतिहास' : 'Road History'}
        description={lang === 'hi' ? 'पहली शिकायत से हर मरम्मत और निरीक्षण तक का स्थायी रिकॉर्ड।' : 'Permanent road repair memory from the first report across every repair cycle and inspection.'}
      />
      {list.isPending ? (
        <HistorySkeleton />
      ) : list.isError ? (
        <Failure retry={list.refetch} />
      ) : !sites.length ? (
        <section className="panel">
          <Empty
            icon={<HistoryIcon />}
            title={hi ? 'अभी सड़क का कोई इतिहास नहीं है' : 'No road history yet'}
            description={hi ? 'पहली शिकायत से इस स्थान का घटनाक्रम शुरू होगा।' : 'The first complaint will open a timeline for its location.'}
          />
        </section>
      ) : (
        <div className="grid gap-5 min-w-0">
          <div className="grid gap-5 xl:grid-cols-[minmax(320px,420px)_1fr] items-start min-w-0">
            <div className="grid gap-5 min-w-0">
              <section className="panel p-5 grid gap-5 min-w-0">
                <Field label={lang === 'hi' ? 'सड़क खंड' : 'Road segment'}>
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
                      {selected.origin === 'seeded' && <span className="tag">{roadLabel('Demo seed')}</span>}
                    </div>
                    <p className="text-muted">
                      {selected.landmark || 'No landmark recorded'}
                      {selected.direction ? ` · ${selected.direction}` : ''}
                    </p>
                    <p className="text-xs text-muted font-mono break-all">
                      {lang === 'hi' ? 'सड़क आईडी' : 'Segment ID:'} {selected.id}
                    </p>
                    <p className="text-muted text-xs">
                      {lang === 'hi' ? 'निर्देशांक' : 'Coordinates:'} {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)}
                    </p>
                    <Link
                      to={'/live-map?site=' + selected.id}
                      className="inline-block text-link font-medium mt-1"
                    >
                      {lang === 'hi' ? 'नक्शे पर देखें' : 'View on map →'}
                    </Link>
                  </div>
                </div>

                {summary && (
                  <div className="border-t border-line pt-4 grid gap-4 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-muted">{roadLabel('Current condition')}</span>
                      <span className="tag">{roadLabel(summary.currentCondition)}</span>
                    </div>
                    {summary.priority && (
                      <p className="text-xs rounded-lg bg-soft p-2.5 text-ink">
                        {lang === 'hi' ? 'निरीक्षण प्राथमिकता' : 'Inspection priority:'} <b>{summary.priority.label}</b> — {summary.priority.reason}
                      </p>
                    )}
                    <dl className="grid grid-cols-2 gap-3 text-sm">
                      <div className="rounded-lg bg-surface border border-line p-3">
                        <dt className="text-xs text-muted">{roadLabel('Total complaints')}</dt>
                        <dd className="text-lg font-semibold mt-0.5">
                          {summary.totalComplaints.toLocaleString('en-IN')}
                        </dd>
                      </div>
                      <div className="rounded-lg bg-surface border border-line p-3">
                        <dt className="text-xs text-muted">{roadLabel('Unique defects')}</dt>
                        <dd className="text-lg font-semibold mt-0.5">
                          {summary.uniqueDefectCount.toLocaleString('en-IN')}
                        </dd>
                      </div>
                      <div className="rounded-lg bg-surface border border-line p-3">
                        <dt className="text-xs text-muted">{roadLabel('Confirmed recurring damage')}</dt>
                        <dd className="text-lg font-semibold mt-0.5">
                          {summary.confirmedRecurringCount.toLocaleString('en-IN')}
                        </dd>
                      </div>
                      <div className="rounded-lg bg-surface border border-line p-3">
                        <dt className="text-xs text-muted">{roadLabel('Approved repairs')}</dt>
                        <dd className="text-lg font-semibold mt-0.5">
                          {summary.approvedRepairCount.toLocaleString('en-IN')}
                        </dd>
                      </div>
                    </dl>
                    <div className="grid gap-4 min-w-0">
                      <div className="text-xs text-muted grid gap-1.5 min-w-0">
                        <p>
                          <b className="text-ink">{lang === 'hi' ? 'पहली शिकायत' : 'First reported:'}</b>{' '}
                          {summary.firstReportedAt ? dateTime(summary.firstReportedAt) : 'No complaints yet'}
                        </p>
                        {summary.lastUpdatedAt && (
                          <p>
                            <b className="text-ink">{lang === 'hi' ? 'अंतिम अपडेट' : 'Last updated:'}</b> {dateTime(summary.lastUpdatedAt)}
                          </p>
                        )}
                        <p>
                          <b className="text-ink">{lang === 'hi' ? 'नियुक्त ठेकेदार' : 'Assigned contractors:'}</b>{' '}
                          {summary.contractors.length
                            ? summary.contractors.map((c) => c.name).join(', ')
                            : (hi ? 'अभी कोई नियुक्ति नहीं' : 'None assigned yet')}
                        </p>
                        <p>
                          <b className="text-ink">{lang === 'hi' ? 'दर्ज अवधि' : 'Observed durability:'}</b>{' '}
                          {summary.medianDurabilityDays == null
                            ? summary.cyclesUnderObservation && summary.cyclesUnderObservation > 0
                              ? hi
                                ? `निगरानी जारी है (${summary.cyclesUnderObservation} सक्रिय चक्र)`
                                : `Under observation (${summary.cyclesUnderObservation} active cycle)`
                              : (hi ? 'पुष्ट पुनरावृत्ति की कोई अवधि दर्ज नहीं है' : 'No confirmed recurrence interval recorded')
                            : summary.medianDurabilityDays < 1 && summary.medianDurabilityHours != null
                              ? hi
                                ? `${summary.medianDurabilityHours} घंटे (${summary.durabilitySampleSize ?? 0} चक्रों की माध्यिका)`
                                : `${summary.medianDurabilityHours} hrs (median across ${summary.durabilitySampleSize ?? 0} cycle(s))`
                              : hi
                                ? `${summary.medianDurabilityDays} दिन (${summary.durabilitySampleSize ?? 0} चक्रों की माध्यिका)`
                                : `${summary.medianDurabilityDays} days (median across ${summary.durabilitySampleSize ?? 0} cycle(s))`}
                        </p>
                        {summary.warrantyReviewCount != null && summary.warrantyReviewCount > 0 && (
                          <p className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                            <ShieldAlert size={13} />
                            {summary.warrantyReviewCount} {hi ? 'चक्रों की वारंटी समीक्षा आवश्यक हो सकती है।' : 'cycle(s): Potential warranty review required.'}
                          </p>
                        )}
                        {summary.recordedExpenditureInr != null && summary.recordedExpenditureInr > 0 && (
                          <div className="mt-1 rounded-lg border border-line bg-surface p-3 grid gap-1">
                            <p className="font-semibold text-ink flex items-center gap-1.5">
                              <IndianRupee size={13} className="text-link" />
                              {hi ? 'दर्ज मरम्मत खर्च का विवरण' : 'Recorded repair expenditure breakdown'}
                            </p>
                            <p>
                              {hi ? 'कुल दर्ज राशि' : 'Total recorded:'} <b className="text-ink">{formatInr(summary.recordedExpenditureInr)}</b>
                              {' · '}{hi ? 'दोबारा मरम्मत का खर्च' : 'Repeated repair expenditure:'}{' '}
                              <b className="text-ink">{formatInr(summary.repeatedRepairExpenditureInr ?? 0)}</b>
                              {' · '}{hi ? 'पुनरावृत्ति से जुड़ा खर्च' : 'Recurrence-associated expenditure:'}{' '}
                              <b className="text-ink">{formatInr(summary.recurrenceAssociatedExpenditureInr ?? 0)}</b>
                            </p>
                            <p className="text-[11px] text-muted">
                              {hi ? 'ये राशि दर्ज मरम्मत दावों से ली गई हैं। इनसे भुगतान की पुष्टि नहीं होती।' : 'Amounts come from recorded repair claims. Payment has not been verified.'}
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
                              {hi ? 'सार्वजनिक सड़क पासपोर्ट देखें' : 'Open public road passport'}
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
                              {hi ? 'सार्वजनिक PDF रिपोर्ट डाउनलोड करें' : 'Download Public PDF Report'}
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
                  </div>
                )}
              </section>

              {summary?.healthBreakdown && (
                <RoadHealthExplainCard breakdown={summary.healthBreakdown} />
              )}
            </div>

            <div className="grid gap-5 min-w-0">
              <section className="panel min-w-0 p-3.5 sm:p-6 grid gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-base sm:text-lg">{lang === 'hi' ? 'स्थल का घटनाक्रम' : 'Location timeline'}</h3>
                    <p className="text-xs text-muted mt-0.5">
                      {lang === 'hi' ? 'क्षति, मरम्मत, निरीक्षण और पुनरावृत्ति का क्रम।' : 'Original damage, repairs, inspections and recurring damage in date order.'}
                    </p>
                  </div>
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
                        {roadLabel(label)}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs">
                  {legendStages.map((s) => (
                    <span key={roadLabel(s.label)} className="inline-flex items-center gap-1.5 font-medium text-muted">
                      <span className={`size-2.5 rounded-full ${s.dot}`} />
                      {roadLabel(s.label)}
                    </span>
                  ))}
                </div>

                {isPending ? (
                  <HistorySkeleton />
                ) : isError ? (
                  <Failure retry={refetch} />
                ) : !timeline.length ? (
                  <p className="text-sm text-muted">{lang === 'hi' ? 'इस सड़क के लिए कोई मिलती घटना नहीं है।' : 'No matching events recorded for this road segment.'}</p>
                ) : (
                  <ol className="relative pl-3.5 sm:pl-5 grid gap-3 sm:gap-4">
                    {timeline.map((event) => {
                      const expanded = expandedId === event.id
                      const stage = stageForEvent(event.kind)
                      const Icon = stage.icon
                      const showBody =
                        expanded ||
                        event.kind === 'RECURRENCE_CONFIRMATION' ||
                        event.kind === 'RECURRENCE_OBSERVATION'
                      return (
                        <li
                          className="relative min-w-0 pl-5 sm:pl-6 pb-2 border-l-2 border-line last:border-l-transparent"
                          key={event.id}
                        >
                          <span
                            aria-hidden="true"
                            className={`absolute -left-[15px] top-1 size-7 rounded-full grid place-items-center ${stage.dotClass}`}
                          >
                            <Icon size={14} />
                          </span>
                          <div
                            className={`rounded-xl border border-line bg-surface/80 p-3.5 sm:p-4 transition hover:border-blue-300 ${stage.cardAccent}`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2 mb-1">
                                  <span className={`tag text-[11px] ${stage.badgeClass}`}>
                                    {roadLabel(stage.stageLabel)}
                                  </span>
                                  {event.cycleNumber != null && (
                                    <span className="tag text-[11px]">Cycle #{event.cycleNumber}</span>
                                  )}
                                  {event.origin === 'seeded' && (
                                    <span className="tag text-[11px]">{roadLabel('Demo seed')}</span>
                                  )}
                                </div>
                                <h4 className="text-[15px] font-semibold leading-snug">
                                  {roadLabel(event.title)}
                                </h4>
                                <p className="text-muted text-xs mt-1">
                                  {dateTime(event.time)} · {lang === 'hi' ? 'जिम्मेदार भूमिका' : 'Responsible role:'}{' '}
                                  <b className="text-ink">{roadLabel(event.role)}</b>
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="tag">{roadLabel(event.status)}</span>
                                {(event.details || event.hasEvidence) && (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedId(expanded ? null : event.id)}
                                    className="text-xs text-link font-semibold hover:underline"
                                  >
                                    {lang === 'hi' ? (expanded ? 'विवरण छिपाएँ' : 'विवरण') : expanded ? 'Hide details' : 'Details'}
                                  </button>
                                )}
                              </div>
                            </div>
                            {showBody && (
                              <div className="mt-3 pt-2.5 border-t border-line/70 text-xs sm:text-sm grid gap-1.5">
                                {event.details && <p className="leading-relaxed">{event.details}</p>}
                                <TimelineImage
                                  imageId={event.evidenceImageId}
                                  hasEvidence={event.hasEvidence}
                                />
                              </div>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                )}
              </section>

              {data && <EvidenceComparisonStage data={data} />}

              {data && data.recurrenceAlerts.length > 0 && (
                <section className="grid gap-4">
                  <h3 className="font-semibold text-lg">{lang === 'hi' ? 'इस सड़क पर पुनरावृत्ति के अलर्ट' : 'Recurrence alerts for this road segment'}</h3>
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
                      {hi ? 'मरम्मत का इतिहास और अवधि' : 'Repair history & durability cycles'}
                    </h3>
                    {!data.cycles.length ? (
                      <p className="text-sm text-muted">
                        {hi ? 'इस सड़क खंड पर कोई स्वीकृत मरम्मत पूरी नहीं हुई है।' : 'No approved repairs completed on this road segment yet.'}
                      </p>
                    ) : (
                      <div className="grid gap-3">
                        {data.cycles.map((cycle) => (
                          <div
                            key={cycle.repairId}
                            className="rounded-xl border border-line bg-surface p-4 text-sm grid gap-1.5"
                          >
                            <div className="flex flex-wrap justify-between gap-2 items-center">
                              <span className="font-semibold">
                                {hi ? 'मरम्मत चक्र #' : 'Repair Cycle #'}{cycle.cycleNumber} ·{' '}
                                {cycle.contractor?.name ?? 'Unrecorded contractor'}
                              </span>
                              <span className="tag">
                                {cycle.status === 'RECURRENCE_CONFIRMED'
                                  ? `${hi ? 'पुनरावृत्ति' : 'Recurrence'} · ${cycle.durationLabel}`
                                  : cycle.status === 'PENDING_OBSERVATION'
                                    ? (hi ? 'संभावित पुनरावृत्ति की समीक्षा लंबित' : 'Possible recurrence pending review')
                                    : (hi ? 'कोई पुष्ट पुनरावृत्ति दर्ज नहीं' : 'No confirmed recurrence recorded')}
                              </span>
                            </div>
                            <p className="text-xs text-muted">
                              {hi ? 'पूर्ण' : 'Completed'} {dateTime(cycle.completedAt)}
                              {cycle.observationWindowEnd
                                ? ` · ${hi ? 'अवलोकन समाप्त' : 'Window closed'} ${dateTime(cycle.observationWindowEnd)}`
                                : (hi ? ' · निगरानी जारी है' : ' · Under ongoing observation')}
                              {cycle.expenditureInr != null
                                ? ` · ${hi ? 'लागत' : 'Cost:'} ${formatInr(cycle.expenditureInr)}`
                                : ''}
                              {cycle.contractRef ? ` · ${hi ? 'अनुबंध' : 'Contract:'} ${cycle.contractRef}` : ''}
                              {cycle.warrantyMonths != null
                                ? ` · ${hi ? 'वारंटी' : 'Warranty:'} ${cycle.warrantyMonths} ${hi ? 'महीने' : 'months'}`
                                : ''}
                            </p>
                            <p className="text-xs">{cycle.notes}</p>
                            {cycle.warrantyReviewRequired && (
                              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                                <ShieldAlert size={13} />
                                {hi ? 'वारंटी समीक्षा आवश्यक हो सकती है।' : cycle.warrantyNotice ?? 'Potential warranty review required.'}
                              </p>
                            )}
                            {cycle.firstObservedAt && (
                              <p className="text-xs font-medium text-red-700 dark:text-red-300 flex items-center gap-1.5 mt-1">
                                <Clock size={13} />
                                {hi ? 'पहली पुष्ट क्षति का अवलोकन' : 'Earliest confirmed damage observed'} {dateTime(cycle.firstObservedAt)}{' '}
                                ({cycle.durationLabel} · {cycle.priorityLabel})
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
                      {hi ? 'निरीक्षण का इतिहास' : 'Inspection history'}
                    </h3>
                    {!summary?.inspections.length ? (
                      <p className="text-sm text-muted">
                        {hi ? 'अभी कोई निरीक्षण निर्धारित या पूरा नहीं हुआ है।' : 'No scheduled or completed site inspections recorded yet.'}
                      </p>
                    ) : (
                      <div className="grid gap-3">
                        {summary.inspections.map((ins) => (
                          <div
                            key={ins.id}
                            className="rounded-xl border border-line bg-surface p-4 text-sm grid gap-1"
                          >
                            <div className="flex flex-wrap justify-between gap-2 items-center">
                              <span className="font-medium flex items-center gap-1.5">
                                <ShieldCheck size={15} className="text-link" />
                                {hi ? 'निर्धारित' : 'Scheduled'} {dateTime(ins.scheduledAt)}
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {ins.intervalDays != null && (
                                  <span className="tag">{ins.intervalDays}{hi ? ' दिन बाद निरीक्षण' : '-day follow-up'}</span>
                                )}
                                <span className="tag">
                                  {hi ? (ins.inspectedAt ? 'पूर्ण' : 'निर्धारित') : ins.inspectedAt ? 'Completed' : 'Scheduled'}
                                </span>
                              </div>
                            </div>
                            {ins.inspectedAt ? (
                              <p className="text-xs text-muted">
                                {hi ? 'निरीक्षण हुआ' : 'Visited'} {dateTime(ins.inspectedAt)}{ins.findings && ' · ' + ins.findings}
                              </p>
                            ) : (
                              <p className="text-xs text-muted">{hi ? 'निरीक्षण के परिणाम की प्रतीक्षा है।' : 'Awaiting inspector visit findings.'}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {summary?.inspectionRisk && (
                <InspectionRiskExplainCard risk={summary.inspectionRisk} />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
