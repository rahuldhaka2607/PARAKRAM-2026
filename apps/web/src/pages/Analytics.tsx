import { useI18n } from '@/lib/i18n'
import { lazy, Suspense, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowUpRight,
  ChartNoAxesCombined,
  ChevronDown,
  Clock,
  Download,
  HardHat,
  History,
  IndianRupee,
  Repeat2,
  ShieldAlert,
  Wrench,
} from 'lucide-react'
import {
  severityLabels,
  type AnalyticsOverviewData,
  type Severity,
} from '@roadwatch/contracts'
import { api, useSession } from '@/lib/session'
import { filterQueryString, filtersToSearchParams, readFilters, withFilters } from '@/lib/filters'
import { dateTime } from '@/lib/utils'
import { Heading, Empty, Failure, Loading } from '@/components/Common'
import { FilterBar } from '@/components/FilterBar'
import { Button } from '@/components/ui/button'
import {
  InspectionRiskExplainCard,
  RoadHealthExplainCard,
  formatInr,
  healthToneClass,
  riskToneClass,
} from '@/components/HealthAndRiskCard'

const MonthlyComplaintRepairChart = lazy(() =>
  import('./StatusChart').then((m) => ({ default: m.MonthlyComplaintRepairChart })),
)
const RepairCompletionChart = lazy(() =>
  import('./StatusChart').then((m) => ({ default: m.RepairCompletionChart })),
)
const CategoryDistributionChart = lazy(() =>
  import('./StatusChart').then((m) => ({ default: m.CategoryDistributionChart })),
)
const HealthDistributionChart = lazy(() =>
  import('./StatusChart').then((m) => ({ default: m.HealthDistributionChart })),
)
const ExpenditureChart = lazy(() =>
  import('./StatusChart').then((m) => ({ default: m.ExpenditureChart })),
)

export default function Analytics({ recurrence = false }: { recurrence?: boolean }) {
  const { lang, healthBandLabel, roadLabel } = useI18n()
  const hi = lang === 'hi'
  const { data: user } = useSession()
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)
  const qs = filterQueryString(filters)
  const [expandedRoad, setExpandedRoad] = useState<string | null>(null)

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['analytics', user?.id, qs],
    queryFn: () =>
      api<AnalyticsOverviewData>(qs ? '/admin/analytics?' + qs : '/admin/analytics'),
  })

  const ov = data?.overview
  const durabilityText =
    ov?.medianDurabilityDays == null
      ? hi
        ? 'कोई पुष्ट चक्र नहीं'
        : 'No confirmed cycles'
      : ov.medianDurabilityDays < 1 && ov.medianDurabilityHours != null
        ? `${ov.medianDurabilityHours} hrs`
        : `${ov.medianDurabilityDays} days`

  const exportUrl = (scope: 'roads' | 'risk' | 'expenditure' | 'contractors') => {
    const query = new URLSearchParams(qs)
    query.set('scope', scope)
    return '/api/analytics/export.csv?' + query.toString()
  }

  return (
    <div className="grid gap-5 min-w-0">
      <Heading
        title={hi ? (recurrence ? 'पुनरावृत्ति और सड़क स्वास्थ्य विश्लेषण' : 'ठेकेदार विश्लेषण') : recurrence ? 'Recurrence & Road Health Analytics' : 'Contractor Analytics'}
        description={
          hi ? (recurrence ? 'मरम्मत की अवधि, सड़क स्वास्थ्य, निरीक्षण और क्षेत्रवार खर्च देखें।' : 'ठेकेदार के कार्य, दोबारा क्षति, दर्ज अवधि और खर्च की तुलना करें।')
          : recurrence
            ? 'Explainable database-driven repair durability, road health scores, inspection risk, overdue schedules, and location expenditure.'
            : 'Contractor completion workload, observed repeat-damage rates, durability medians (excluding active observation windows), and recorded expenditure.'
        }
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href={exportUrl(recurrence ? 'roads' : 'contractors')} download>
              <Download size={15} />
              {hi ? (recurrence ? 'सड़क स्वास्थ्य CSV' : 'ठेकेदार CSV') : 'Export ' + (recurrence ? 'road health CSV' : 'contractor CSV')}
            </a>
          </Button>
          {recurrence && (
            <>
              <Button variant="outline" size="sm" asChild>
                <a href={exportUrl('risk')} download>
                  <Download size={15} />
                  {hi ? 'जोखिम CSV' : 'Export risk CSV'}
                </a>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href={exportUrl('expenditure')} download>
                  <Download size={15} />
                  {hi ? 'व्यय CSV' : 'Export expenditure CSV'}
                </a>
              </Button>
            </>
          )}
        </div>
      </Heading>

      <FilterBar
        filters={filters}
        onChange={(next) => setParams(filtersToSearchParams(next))}
        onReset={() => setParams({})}
        cities={data?.cityOptions ?? []}
        roads={data?.roads ?? []}
        contractors={data?.contractors}
      />

      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : !data ? (
        <Empty
          icon={<ChartNoAxesCombined />}
          title={hi ? 'विश्लेषण उपलब्ध नहीं है' : 'No analytics available'}
          description={hi ? 'शिकायतें और मरम्मत दर्ज होने पर आँकड़े दिखेंगे।' : 'Records will populate metrics as complaints and repairs are saved.'}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <section className="panel min-w-0 p-3 sm:p-4 grid content-start gap-2">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{hi ? 'दर्ज पुनरावृत्ति दर' : 'Observed recurrence rate'}</span>
                <Repeat2 size={15} className="text-red-600" />
              </div>
              <p className="text-lg sm:text-2xl font-semibold tabular-nums wrap-anywhere">
                {ov?.observedRecurrenceRatePct != null
                  ? `${ov.observedRecurrenceRatePct}%`
                  : 'N/A'}
              </p>
              <p className="text-xs text-muted">
                {hi ? 'पुष्ट / स्वीकृत चक्र' : 'Confirmed / approved cycles'} · {ov?.confirmedRecurrences ?? 0} / {ov?.eligibleCycles ?? 0}
              </p>
            </section>

            <section className="panel min-w-0 p-3 sm:p-4 grid content-start gap-2">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{hi ? 'दर्ज अवधि की माध्यिका' : 'Median observed durability'}</span>
                <Clock size={15} className="text-violet-600" />
              </div>
              <p className={ov?.medianDurabilityDays == null ? 'text-sm font-semibold' : 'text-lg sm:text-2xl font-semibold'}>{durabilityText}</p>
              <p className="text-xs text-muted">
                {hi ? 'नमूना' : 'Sample size:'} {ov?.durabilitySampleSize ?? 0} ·{' '}
                {hi
                  ? `निगरानी में चल रहे ${ov?.cyclesUnderObservation ?? 0} चक्र शामिल नहीं हैं`
                  : `Excludes ${ov?.cyclesUnderObservation ?? 0} cycle(s) under observation`}
              </p>
            </section>

            <section className="panel min-w-0 p-3 sm:p-4 grid content-start gap-2">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{hi ? 'दर्ज मरम्मत व्यय' : 'Recorded repair expenditure'}</span>
                <IndianRupee size={15} className="text-teal-600" />
              </div>
              <p className="text-lg sm:text-2xl font-semibold tabular-nums wrap-anywhere">
                {formatInr(ov?.totalRecordedExpenditureInr ?? 0)}
              </p>
              <p className="text-xs text-muted">
                {hi ? 'दर्ज दावे' : 'Recorded claims'} · {ov?.repairsWithExpenditure ?? 0} / {ov?.totalRepairs ?? 0}
              </p>
            </section>

            <section className="panel min-w-0 p-3 sm:p-4 grid content-start gap-2">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>{hi ? 'अंकित सड़कें व विलंबित निरीक्षण' : 'Scored roads & overdue checks'}</span>
                <ShieldAlert size={15} className="text-amber-600" />
              </div>
              <p className="text-lg sm:text-2xl font-semibold tabular-nums wrap-anywhere">
                {ov?.scoredRoads ?? 0}/{ov?.totalRoads ?? 0} {hi ? 'अंकित' : 'scored'}
              </p>
              <p className="text-xs text-muted">
                {ov?.insufficientDataRoads ?? 0} {hi ? 'अपर्याप्त डेटा' : 'insufficient data'} · {ov?.overdueInspectionCount ?? 0} {hi ? 'विलंबित निरीक्षण' : 'overdue inspection(s)'}
              </p>
            </section>
          </div>

          {!recurrence ? (
            <section className="panel p-4 sm:p-6 grid gap-4 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-base flex items-center gap-2">
                    <HardHat size={18} className="text-link" />
                    {hi ? 'ठेकेदार का प्रदर्शन' : 'Contractor accountability scorecard'}
                  </h3>
                  <p className="text-xs text-muted mt-1">
                    {hi ? 'तुलना के लिए कम से कम दो स्वीकृत चक्र आवश्यक हैं। निगरानी में चल रहे चक्र माध्यिका से बाहर हैं।' :
                    <>Contractors with fewer than 2 completed approved repair cycles are marked <b>Insufficient evidence</b> to prevent misleading rankings. Ongoing observation windows are excluded from durability medians.</>}
                  </p>
                </div>
                <span className="text-xs text-muted">
                  {(data.contractorAnalytics ?? []).length} {hi ? 'ठेकेदार' : 'contractor(s)'}
                </span>
              </div>

              {!(data.contractorAnalytics ?? []).length ? (
                <Empty
                  icon={<HardHat />}
                  title={hi ? 'कोई मिलते ठेकेदार नहीं हैं' : 'No matching contractors'}
                  description={hi ? 'फ़िल्टर हटाएँ या व्यवस्थापक पैनल में ठेकेदार जोड़ें।' : 'Clear filters or add contractors in Admin Panel.'}
                />
              ) : (
                <div className="grid gap-3">
                  {(data.contractorAnalytics ?? []).map((c) => (
                    <article
                      key={c.id}
                      className="rounded-xl border border-line bg-surface p-4 grid gap-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-semibold">
                            {c.name} · {c.city}
                          </h4>
                          {c.origin === 'seeded' && <span className="tag">{hi ? 'डेमो डेटा' : 'Demo seed'}</span>}
                          <span
                            className={
                              'tag ' +
                              (c.sufficientEvidence
                                ? '!bg-blue-50 !text-blue-800 dark:!bg-blue-950/60 dark:!text-blue-200'
                                : '!bg-amber-100 !text-amber-900 dark:!bg-amber-950/60 dark:!text-amber-200')
                            }
                          >
                            {c.sufficientEvidence
                              ? `Evaluated (${c.eligibleCycles} cycles)`
                              : hi ? 'तुलना के लिए प्रमाण अपर्याप्त हैं' : 'Insufficient evidence for ranking'}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs">
                          <Link
                            to={withFilters('/my-reports', filters, { contractorId: c.id })}
                            className="text-link font-medium inline-flex items-center gap-1"
                          >
                            {hi ? 'मामले देखें' : 'View cases'}
                            <ArrowUpRight size={13} />
                          </Link>
                          <Link
                            to={withFilters('/live-map', filters, { contractorId: c.id })}
                            className="text-link font-medium inline-flex items-center gap-1"
                          >
                            {hi ? 'नक्शा देखें' : 'View map'}
                            <ArrowUpRight size={13} />
                          </Link>
                        </div>
                      </div>

                      <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                        <div className="rounded-lg bg-card border border-line p-2.5">
                          <dt className="text-muted">{hi ? 'आवंटित / लंबित' : 'Assigned / Pending'}</dt>
                          <dd className="font-semibold text-sm mt-0.5">
                            {c.assignedRepairs} / {c.pendingRepairs}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-card border border-line p-2.5">
                          <dt className="text-muted">{hi ? 'स्वीकृत / अस्वीकृत' : 'Approved / Rejected'}</dt>
                          <dd className="font-semibold text-sm mt-0.5">
                            {c.approvedRepairs} / {c.rejectedRepairs}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-card border border-line p-2.5">
                          <dt className="text-muted">{hi ? 'पुष्ट पुनरावृत्ति / पात्र' : 'Confirmed repeat / Eligible'}</dt>
                          <dd className="font-semibold text-sm mt-0.5">
                            {c.confirmedRepeatDamage} / {c.eligibleCycles}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-card border border-line p-2.5">
                          <dt className="text-muted">{hi ? 'दर्ज पुनरावृत्ति दर' : 'Observed recurrence rate'}</dt>
                          <dd className="font-semibold text-sm mt-0.5">
                            {c.observedRecurrenceRatePct != null
                              ? `${c.observedRecurrenceRatePct}%`
                              : 'N/A'}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-card border border-line p-2.5">
                          <dt className="text-muted">{hi ? 'औसत समय' : 'Avg completion'} ({c.avgCompletionSampleSize})</dt>
                          <dd className="font-semibold text-sm mt-0.5">
                            {c.avgCompletionHours != null ? `${c.avgCompletionHours} hrs` : 'N/A'}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-card border border-line p-2.5">
                          <dt className="text-muted">{hi ? 'अवधि की माध्यिका' : 'Median durability'} ({c.durabilitySampleSize})</dt>
                          <dd className="font-semibold text-sm mt-0.5">
                            {c.medianDurabilityDays != null
                              ? c.medianDurabilityDays < 1 && c.medianDurabilityHours != null
                                ? `${c.medianDurabilityHours} hrs`
                                : `${c.medianDurabilityDays} days`
                              : hi ? 'उपलब्ध नहीं' : 'Excluded / None'}
                          </dd>
                        </div>
                      </dl>

                      <p className="text-xs text-muted flex flex-wrap justify-between gap-2">
                        <span>
                          {hi ? 'दर्ज खर्च' : 'Recorded expenditure:'}{' '}
                          <b className="text-ink">{formatInr(c.recordedExpenditureInr)}</b> (
                          {c.expenditureRecordedCount} repair(s))
                        </span>
                        <span>{hi ? (c.sufficientEvidence ? 'तुलना के लिए पर्याप्त चक्र' : 'दो स्वीकृत चक्र आवश्यक हैं') : c.evidenceNote}</span>
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : null}

          <div className="grid xl:grid-cols-2 gap-5 min-w-0">
            <section className="panel p-4 sm:p-5 grid gap-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm sm:text-base">
                  {hi ? 'मासिक शिकायतें, मरम्मत और पुनरावृत्ति' : 'Monthly complaints, repairs & recurrences'}
                </h3>
                <span className="text-xs text-muted">
                  IST buckets · {ov?.totalComplaints ?? 0} complaint(s)
                </span>
              </div>
              {data.monthlyTrends.length ? (
                <Suspense fallback={<Loading />}>
                  <MonthlyComplaintRepairChart data={data.monthlyTrends} />
                </Suspense>
              ) : (
                <p className="text-xs text-muted">{hi ? 'कोई मासिक रिकॉर्ड नहीं है।' : 'No monthly trend observations match filters.'}</p>
              )}
            </section>

            <section className="panel p-4 sm:p-5 grid gap-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm sm:text-base">{hi ? 'मरम्मत की स्थिति' : 'Repair completion distribution'}</h3>
                <span className="text-xs text-muted">
                  {hi ? 'कुल' : 'Denominator:'} {ov?.totalRepairs ?? 0} {hi ? 'दर्ज दावे' : 'submitted claim(s)'}
                </span>
              </div>
              {ov?.totalRepairs ? (
                <Suspense fallback={<Loading />}>
                  <RepairCompletionChart data={data.completionDistribution} />
                </Suspense>
              ) : (
                <p className="text-xs text-muted">{hi ? 'कोई मरम्मत दावा नहीं है।' : 'No repair completion claims in current scope.'}</p>
              )}
            </section>

            <section className="panel p-4 sm:p-5 grid gap-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm sm:text-base">{hi ? 'क्षति की श्रेणियाँ' : 'Damage category distribution'}</h3>
                <span className="text-xs text-muted">
                  {hi ? 'कुल' : 'Denominator:'} {ov?.uniqueDefects ?? 0} {hi ? 'अलग क्षतियाँ' : 'unique defect(s) (duplicates excluded)'}
                </span>
              </div>
              {data.categoryDistribution.length ? (
                <Suspense fallback={<Loading />}>
                  <CategoryDistributionChart data={data.categoryDistribution} />
                </Suspense>
              ) : (
                <p className="text-xs text-muted">{hi ? 'कोई मिलती हुई श्रेणी नहीं है।' : 'No defect categories match filters.'}</p>
              )}
            </section>

            <section className="panel p-4 sm:p-5 grid gap-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm sm:text-base">{hi ? 'सड़क स्वास्थ्य अंक वितरण' : 'Road health score distribution'}</h3>
                <span className="text-xs text-muted">
                  {hi ? 'प्रारंभिक संकेतक · सड़कें' : 'Prototype report indicator · roads'} {ov?.totalRoads ?? 0}
                </span>
              </div>
              {data.healthDistribution.length ? (
                <Suspense fallback={<Loading />}>
                  <HealthDistributionChart data={data.healthDistribution} />
                </Suspense>
              ) : (
                <p className="text-xs text-muted">{hi ? 'कोई सड़क नहीं मिली।' : 'No road sites in current filter scope.'}</p>
              )}
            </section>
          </div>

          <section className="panel p-4 sm:p-5 grid gap-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm sm:text-base">
                  {hi ? 'क्षेत्रवार दर्ज खर्च (₹)' : 'Location-wise recorded expenditure (₹ INR)'}
                </h3>
                <span className="text-xs text-muted">
                  Total {formatInr(ov?.totalRecordedExpenditureInr ?? 0)} across{' '}
                  {ov?.repairsWithExpenditure ?? 0} repair(s) · Repeated repairs:{' '}
                  {formatInr(ov?.repeatedRepairExpenditureInr ?? 0)} · Confirmed recurrence
                  associated: {formatInr(ov?.recurrenceAssociatedExpenditureInr ?? 0)}
                </span>
              </div>
              <p className="text-[11px] text-muted">
                {hi ? 'दर्ज व्यय में लंबित और अस्वीकृत दावे शामिल हैं। यह भुगतान की पुष्टि नहीं है।' : 'Recorded amounts include pending and rejected claims. Payment has not been verified.'}
              </p>
            {data.cityExpenditure.length ? (
              <div className="grid lg:grid-cols-[1.2fr_1fr] gap-4 items-center min-w-0">
                <Suspense fallback={<Loading />}>
                  <ExpenditureChart data={data.cityExpenditure} />
                </Suspense>
                <div className="divide-y divide-line text-xs sm:text-sm">
                  {data.cityExpenditure.map((row) => (
                    <Link
                      key={row.city}
                      to={withFilters('/live-map', filters, { city: row.city })}
                      className="py-2.5 flex flex-wrap justify-between items-center gap-2 hover:bg-soft/60 px-2 rounded"
                    >
                      <div>
                        <b>{row.city}</b>
                        <p className="text-xs text-muted">
                          {row.repairsWithCost}/{row.totalRepairs} repair(s) priced ·{' '}
                          {row.approvedRepairs} approved · {row.reports} reports
                        </p>
                      </div>
                      <span className="font-semibold">{formatInr(row.expenditureInr)}</span>
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted">{hi ? 'शहर का व्यय उपलब्ध नहीं है।' : 'No city expenditure records match filters.'}</p>
            )}
          </section>

          <div className="grid xl:grid-cols-2 gap-5">
            <section className="panel flex flex-col">
              <div className="panel-head border-b border-line">
                <h3 className="flex items-center gap-2">
                  <Wrench size={16} className="text-link" />
                  {hi ? 'सबसे अधिक मरम्मत वाली सड़कें' : 'Most frequently repaired roads'}
                </h3>
                <span className="text-xs text-muted">Top {data.frequentRoads.length}</span>
              </div>
              {data.frequentRoads.length ? (
                <ul className="divide-y divide-line text-sm">
                  {data.frequentRoads.map((r) => (
                    <li key={r.siteId}>
                      <Link
                        to={'/road-history?site=' + r.siteId}
                        className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-soft/60 transition"
                      >
                        <div>
                          <b>
                            {r.road}, {r.city}
                          </b>
                          <p className="text-xs text-muted mt-0.5">
                            {r.totalRepairs} repair claim(s) ({r.approvedRepairs} approved) ·{' '}
                            {r.confirmedRecurrences} confirmed recurrence(s) ·{' '}
                            {formatInr(r.recordedExpenditureInr)}
                          </p>
                        </div>
                        <span className={'tag ' + healthToneClass(r.healthScore)}>
                          {r.healthScore != null ? `${r.healthScore}/100` : hi ? 'अपर्याप्त डेटा' : 'Insufficient data'}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-5 text-xs text-muted">{hi ? 'मरम्मत वाली सड़कें नहीं मिलीं।' : 'No repaired roads match the active filters.'}</p>
              )}
            </section>

            <section className="panel flex flex-col">
              <div className="panel-head border-b border-line">
                <h3 className="flex items-center gap-2">
                  <AlertTriangle size={16} className="text-amber-600" />
                  {hi ? 'सबसे अधिक विलंबित निरीक्षण' : 'Most overdue inspections'}
                </h3>
                <span className="text-xs text-muted">{data.overdueInspections.length} overdue</span>
              </div>
              {data.overdueInspections.length ? (
                <ul className="divide-y divide-line text-sm">
                  {data.overdueInspections.map((ins) => (
                    <li key={ins.inspectionId}>
                      <Link
                        to={withFilters('/my-reports', filters, { siteId: ins.siteId })}
                        className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-soft/60 transition"
                      >
                        <div>
                          <b>
                            {ins.road}, {ins.city}
                          </b>{' '}
                          <span className="tag ml-1">
                            {severityLabels[ins.severity as Severity]}
                          </span>
                          <p className="text-xs text-muted mt-0.5">
                            Inspector: {ins.inspectorName} · Scheduled {dateTime(ins.scheduledAt)} ·{' '}
                            <span className="text-red-700 dark:text-red-300 font-medium">
                              {ins.overdueLabel}
                            </span>
                          </p>
                        </div>
                        <span className={'tag ' + riskToneClass(ins.riskLevel)}>
                          Risk {ins.riskScore}/100
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-5 text-xs text-muted">
                  {hi ? 'कोई निरीक्षण विलंबित नहीं है।' : 'No scheduled field inspections are currently overdue in this scope.'}
                </p>
              )}
            </section>
          </div>

          <section className="panel p-4 sm:p-5 grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-base">
                  {hi ? 'सड़क स्वास्थ्य और निरीक्षण जोखिम का विवरण' : 'Road health & inspection risk explainability explorer'}
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  {hi ? 'स्वास्थ्य के भार और निरीक्षण जोखिम के कारक देखने के लिए सड़क चुनें।' : 'Expand any road to inspect exact normalized health weights and rule-based inspection risk factors.'}
                </p>
              </div>
              <span className="text-xs text-muted">{data.roadScores.length} road(s)</span>
            </div>

            <div className="divide-y divide-line">
              {data.roadScores.map((r) => {
                const open = expandedRoad === r.siteId
                return (
                  <div key={r.siteId} className="py-2.5">
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setExpandedRoad(open ? null : r.siteId)}
                      className="w-full text-left py-2 px-2 rounded-lg hover:bg-soft flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm">
                            {r.road}, {r.city}
                          </span>
                          {r.origin === 'seeded' && (
                            <span className="tag">{hi ? 'डेमो डेटा' : 'Demo seed'}</span>
                          )}
                        </div>
                        <p className="text-xs text-muted mt-0.5">
                          {r.openDefects} {hi ? 'लंबित' : 'open'} / {r.uniqueDefects}{' '}
                          {hi ? 'अलग क्षतियाँ' : 'unique defects'} · {r.approvedRepairs}{' '}
                          {hi ? 'स्वीकृत मरम्मत' : 'approved repairs'} · {r.confirmedRecurrences}{' '}
                          {hi ? 'पुष्ट पुनरावृत्तियाँ' : 'confirmed recurrence(s)'} ·{' '}
                          {formatInr(r.recordedExpenditureInr)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={'tag ' + healthToneClass(r.healthBreakdown.score)}>
                          {hi ? 'स्वास्थ्य' : 'Health:'}{' '}
                          {r.healthBreakdown.score != null
                            ? `${r.healthBreakdown.score}/100 (${healthBandLabel(r.healthBreakdown.label)})`
                            : hi
                              ? 'अपर्याप्त डेटा'
                              : 'Insufficient data'}
                        </span>
                        <span className={'tag ' + riskToneClass(r.inspectionRisk.level)}>
                          {hi ? 'जोखिम' : 'Risk:'} {r.inspectionRisk.score}/100 (
                          {roadLabel(r.inspectionRisk.level)})
                        </span>
                        <ChevronDown
                          size={16}
                          className={'text-muted transition ' + (open ? 'rotate-180' : '')}
                        />
                      </div>
                    </button>
                    {open && (
                      <div className="mt-3 px-2 grid gap-3">
                        <div className="grid lg:grid-cols-2 gap-3">
                          <RoadHealthExplainCard breakdown={r.healthBreakdown} />
                          <InspectionRiskExplainCard risk={r.inspectionRisk} />
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs">
                          <Link
                            to={'/road-history?site=' + r.siteId}
                            className="text-link font-medium inline-flex items-center gap-1"
                          >
                            <History size={14} />
                            {hi ? 'सड़क का इतिहास देखें' : 'Open permanent road history'}
                          </Link>
                          <Link
                            to={withFilters('/my-reports', filters, { siteId: r.siteId })}
                            className="text-link font-medium inline-flex items-center gap-1"
                          >
                            {hi ? 'चुने गए मामले खोलें' : 'Open filtered cases'}
                            <ArrowUpRight size={14} />
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
