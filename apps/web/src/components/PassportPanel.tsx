import { useI18n } from '@/lib/i18n'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ClipboardCheck,
  Clock,
  ExternalLink,
  FileDown,
  History as HistoryIcon,
  IndianRupee,
  MapPinned,
  ShieldAlert,
} from 'lucide-react'
import type { PublicHistory } from '@roadwatch/contracts'
import { dateTime } from '@/lib/utils'
import { QrCodeBox } from '@/components/QrCodeBox'
import {
  InspectionRiskExplainCard,
  RoadHealthExplainCard,
  formatInr,
} from '@/components/HealthAndRiskCard'

export function RoadPassportPanel({
  data,
  standalone = false,
}: {
  data: PublicHistory
  standalone?: boolean
}) {
  const { lang, roadLabel, categoryLabel } = useI18n()
  const { summary, cycles } = data
  const passportPath = `/roads/${summary.id}`
  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${passportPath}` : passportPath
  const shortRoadCode = `RW-${summary.id.slice(-8).toUpperCase()}`

  const durabilityLabel =
    summary.medianDurabilityDays == null
      ? summary.cyclesUnderObservation && summary.cyclesUnderObservation > 0
        ? `Under observation (${summary.cyclesUnderObservation} active cycle)`
        : 'No confirmed recurrence interval recorded'
      : summary.medianDurabilityDays < 1 && summary.medianDurabilityHours != null
        ? `${summary.medianDurabilityHours} hrs (median across ${summary.durabilitySampleSize ?? 0} cycle(s))`
        : `${summary.medianDurabilityDays} days (median across ${summary.durabilitySampleSize ?? 0} cycle(s))`

  return (
    <div className="grid gap-5">
      <section className="panel min-w-0 border-t-4 border-t-blue-500 p-4 sm:p-6 grid gap-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex gap-3 text-sm min-w-0">
            <MapPinned className="text-link shrink-0 mt-0.5" />
            <div className="min-w-0 grid gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="tag font-mono">{shortRoadCode}</span>
                <h3 className="font-semibold text-base sm:text-lg">
                  {summary.road}, {summary.city}
                </h3>
                {summary.origin === 'seeded' && <span className="tag">{roadLabel('Demo seed')}</span>}
              </div>
              <p className="text-muted">
                {summary.landmark || 'No landmark recorded'}
                {summary.direction ? ` · ${summary.direction}` : ''}
              </p>
              <p className="text-xs text-muted font-mono break-all select-all">{lang === 'hi' ? 'सड़क आईडी' : 'Segment ID:'} {summary.id}</p>
              <p className="text-xs text-muted">
                {lang === 'hi' ? 'निर्देशांक' : 'Coordinates:'} {summary.latitude.toFixed(5)}, {summary.longitude.toFixed(5)}
                {summary.lastUpdatedAt ? ` · ${lang === 'hi' ? 'अंतिम अपडेट' : 'Last updated:'} ${dateTime(summary.lastUpdatedAt)}` : ''}
              </p>
              {!standalone && <div className="flex flex-wrap gap-3 pt-1 text-xs font-medium">
                <Link to={'/live-map?site=' + summary.id} className="text-link">
                  {lang === 'hi' ? 'नक्शे पर देखें →' : 'View on Live Map →'}
                </Link>
                <a
                  href={`/api/sites/${summary.id}/report.pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-link inline-flex items-center gap-1"
                >
                  <FileDown size={12} />
                  {lang === 'hi' ? 'सार्वजनिक PDF डाउनलोड करें' : 'Download Public PDF Report'}
                </a>
                  <Link
                    to={passportPath}
                    className="text-link inline-flex items-center gap-1"
                  >
                    {lang === 'hi' ? 'सड़क पासपोर्ट देखें' : 'Open public road passport'}
                    <ExternalLink size={12} />
                  </Link>
              </div>}
            </div>
          </div>

          <div className="w-full lg:w-auto lg:min-w-[300px]">
            <QrCodeBox url={shareUrl} label={`${summary.road}, ${summary.city}`} />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3 tabular-nums text-xs sm:text-sm">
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
            <dt className="text-xs text-muted">{roadLabel('Verified repairs')}</dt>
            <dd className="text-lg font-semibold mt-0.5">
              {summary.approvedRepairCount.toLocaleString('en-IN')}
            </dd>
          </div>
          <div className="rounded-lg bg-surface border border-line p-3">
            <dt className="text-xs text-muted">{roadLabel('Confirmed recurrences')}</dt>
            <dd className="text-lg font-semibold mt-0.5">
              {summary.confirmedRecurringCount.toLocaleString('en-IN')}
            </dd>
          </div>
          <div className="rounded-lg bg-surface border border-line p-3 col-span-2">
            <dt className="text-xs text-muted flex items-center gap-1">
              <Clock size={12} /> {lang === 'hi' ? 'दर्ज अवधि' : 'Observed durability'}
            </dt>
            <dd className="text-sm font-semibold mt-1">{durabilityLabel}</dd>
          </div>
        </div>

        {summary.firstReportedIssue && (
          <div className="rounded-xl border border-line bg-surface p-3.5 text-xs sm:text-sm grid gap-1">
            <span className="font-semibold flex items-center gap-1.5">
              <HistoryIcon size={15} className="text-link" />
              {lang === 'hi' ? 'पहली शिकायत' : 'First reported issue'} ({categoryLabel(summary.firstReportedIssue.category)}) ·{' '}
              {dateTime(summary.firstReportedIssue.observedAt)}
            </span>

          </div>
        )}

        <div className="rounded-xl border border-line bg-surface p-4 grid gap-2 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold flex items-center gap-1.5">
              <IndianRupee size={15} className="text-teal-600" />
              {lang === 'hi' ? 'इस सड़क की मरम्मत पर दर्ज व्यय' : 'Recorded repair expenditure on this road'}
            </span>
            <span className="text-xs text-muted">
              {lang === 'hi' ? 'सार्वजनिक पासपोर्ट पर निजी जानकारी और प्रमाण छिपाए गए हैं।' : 'Personal reporter details and private evidence remain redacted on public passports.'}
            </span>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-1">
            <div className="rounded-lg bg-card border border-line p-3">
              <dt className="text-xs text-muted">{lang === 'hi' ? 'कुल दर्ज व्यय' : 'Total recorded expenditure'}</dt>
              <dd className="font-semibold text-base mt-0.5">
                {formatInr(summary.recordedExpenditureInr ?? 0)}
              </dd>
            </div>
            <div className="rounded-lg bg-card border border-line p-3">
              <dt className="text-xs text-muted">{lang === 'hi' ? 'बार-बार मरम्मत पर व्यय' : 'Repeated repair expenditure'}</dt>
              <dd className="font-semibold text-base mt-0.5">
                {formatInr(summary.repeatedRepairExpenditureInr ?? 0)}
              </dd>
            </div>
            <div className="rounded-lg bg-card border border-line p-3">
              <dt className="text-xs text-muted">Confirmed-recurrence associated cost</dt>
              <dd className="font-semibold text-base mt-0.5">
                {formatInr(summary.recurrenceAssociatedExpenditureInr ?? 0)}
              </dd>
            </div>
          </dl>
          <p className="text-[11px] text-muted">
            {lang === 'hi' ? 'कुल में लंबित और अस्वीकृत दावे शामिल हैं। ये भुगतान के प्रमाण नहीं हैं।' : 'Totals include pending and rejected repair claims. Recorded amounts do not confirm payment.'}
          </p>
        </div>

        {(summary.healthBreakdown || summary.inspectionRisk) && (
          <div className="grid lg:grid-cols-2 gap-4">
            {summary.healthBreakdown && (
              <RoadHealthExplainCard breakdown={summary.healthBreakdown} />
            )}
            {summary.inspectionRisk && (
              <InspectionRiskExplainCard risk={summary.inspectionRisk} />
            )}
          </div>
        )}
      </section>

      {cycles.length > 0 && (
        <section className="panel p-5 sm:p-6 grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-base">{lang === 'hi' ? 'मरम्मत चक्र, वारंटी और लागत' : 'Repair cycles, warranty windows & cycle costs'}</h3>
            <span className="text-xs text-muted">{cycles.length} approved cycle(s)</span>
          </div>
          <div className="grid gap-3">
            {cycles.map((c) => (
              <article
                key={c.repairId}
                className={
                  'rounded-xl border p-4 grid gap-2 text-xs sm:text-sm ' +
                  (c.warrantyReviewRequired
                    ? 'border-amber-400 bg-amber-50/75 dark:border-amber-700 dark:bg-amber-950/30'
                    : 'border-line bg-surface')
                }
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      Cycle #{c.cycleNumber} · {c.contractor?.name ?? 'Recorded contractor'}
                    </span>
                    {c.contractRef && <span className="tag font-mono">Contract: {c.contractRef}</span>}
                    {c.warrantyReviewRequired && (
                      <span className="tag !bg-amber-200 !text-amber-950 dark:!bg-amber-900 dark:!text-amber-100">
                        <ShieldAlert size={12} className="mr-1" />
                        {c.warrantyNotice ?? 'Potential warranty review required.'}
                      </span>
                    )}
                  </div>
                  <span className="font-semibold">
                    {c.expenditureInr != null ? formatInr(c.expenditureInr) : 'Cost not recorded'}
                  </span>
                </div>
                <p className="text-muted">
                  Completed: {dateTime(c.completedAt)}
                  {c.warrantyMonths ? ` · Warranty: ${c.warrantyMonths} month(s)` : ''}
                  {c.warrantyExpiresAt ? ` (expires ${dateTime(c.warrantyExpiresAt)})` : ''}
                </p>
                <p>
                  {c.status === 'RECURRENCE_CONFIRMED'
                    ? `Confirmed recurring damage observed after ${c.durationLabel} (${dateTime(c.firstObservedAt!)}).`
                    : c.status === 'UNDER_OBSERVATION'
                      ? 'Currently under post-repair observation (excluded from recurrence interval medians).'
                      : c.status === 'PENDING_OBSERVATION'
                        ? 'Post-repair observation pending inspector verification.'
                        : 'No confirmed recurrence recorded within cycle window.'}
                </p>
                {c.warrantyReviewRequired && (
                  <p className="text-xs text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <AlertTriangle size={13} className="shrink-0" />
                    Recurring damage was confirmed within the recorded warranty expiry window. Contract review is advisory only and does not establish legal liability automatically.
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="panel p-5 sm:p-6 grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-base flex items-center gap-2">
            <ClipboardCheck size={17} className="text-link" />
            {lang === 'hi' ? 'सार्वजनिक निरीक्षण सारांश' : 'Public inspection summaries'}
          </h3>
          <span className="text-xs text-muted">{summary.inspections.length} inspection record(s)</span>
        </div>
        {summary.inspections.length ? (
          <ul className="divide-y divide-line text-xs sm:text-sm">
            {summary.inspections.map((ins) => (
              <li key={ins.id} className="py-3 grid gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">
                    {(ins.inspectionKind || 'Inspection').replace(/_/g, ' ')}
                    {ins.intervalDays ? ` (${ins.intervalDays}-day check)` : ''}
                  </span>
                  <span className="tag">
                    {ins.inspectedAt ? 'Completed' : 'Scheduled / Pending'}
                  </span>
                </div>
                <p className="text-muted text-xs">
                  Scheduled: {dateTime(ins.scheduledAt)}
                  {ins.inspectedAt ? ` · Completed: ${dateTime(ins.inspectedAt)}` : ''}
                </p>
                {ins.findings && <p className="text-ink mt-0.5">Findings: {ins.findings}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted">{lang === 'hi' ? 'इस सड़क पर अभी निरीक्षण दर्ज नहीं है।' : 'No field inspection records filed on this road yet.'}</p>
        )}
      </section>
    </div>
  )
}
