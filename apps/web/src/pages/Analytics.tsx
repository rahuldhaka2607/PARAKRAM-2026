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
      ? 'No confirmed cycles'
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
        title={recurrence ? 'Recurrence & Road Health Analytics' : 'Contractor Analytics'}
        description={
          recurrence
            ? 'Explainable database-driven repair durability, road health scores, inspection risk, overdue schedules, and location expenditure.'
            : 'Contractor completion workload, observed repeat-damage rates, durability medians (excluding active observation windows), and recorded expenditure.'
        }
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href={exportUrl(recurrence ? 'roads' : 'contractors')} download>
              <Download size={15} />
              Export {recurrence ? 'road health CSV' : 'contractor CSV'}
            </a>
          </Button>
          {recurrence && (
            <>
              <Button variant="outline" size="sm" asChild>
                <a href={exportUrl('risk')} download>
                  <Download size={15} />
                  Export risk CSV
                </a>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href={exportUrl('expenditure')} download>
                  <Download size={15} />
                  Export expenditure CSV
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
          title="No analytics available"
          description="Records will populate metrics as complaints and repairs are saved."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <section className="panel p-4 grid gap-1">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Observed recurrence rate</span>
                <Repeat2 size={15} className="text-red-600" />
              </div>
              <p className="text-2xl font-semibold">
                {ov?.observedRecurrenceRatePct != null
                  ? `${ov.observedRecurrenceRatePct}%`
                  : 'N/A'}
              </p>
              <p className="text-xs text-muted">
                Denominator: {ov?.confirmedRecurrences ?? 0} confirmed / {ov?.eligibleCycles ?? 0}{' '}
                approved cycle(s)
              </p>
            </section>

            <section className="panel p-4 grid gap-1">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Median observed durability</span>
                <Clock size={15} className="text-violet-600" />
              </div>
              <p className="text-2xl font-semibold">{durabilityText}</p>
              <p className="text-xs text-muted">
                Sample size: {ov?.durabilitySampleSize ?? 0} · Excludes{' '}
                {ov?.cyclesUnderObservation ?? 0} cycle(s) under observation
              </p>
            </section>

            <section className="panel p-4 grid gap-1">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Recorded repair expenditure</span>
                <IndianRupee size={15} className="text-teal-600" />
              </div>
              <p className="text-2xl font-semibold">
                {formatInr(ov?.totalRecordedExpenditureInr ?? 0)}
              </p>
              <p className="text-xs text-muted">
                Recorded on {ov?.repairsWithExpenditure ?? 0} of {ov?.totalRepairs ?? 0} repair(s)
              </p>
            </section>

            <section className="panel p-4 grid gap-1">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Scored roads &amp; overdue checks</span>
                <ShieldAlert size={15} className="text-amber-600" />
              </div>
              <p className="text-2xl font-semibold">
                {ov?.scoredRoads ?? 0}/{ov?.totalRoads ?? 0} scored
              </p>
              <p className="text-xs text-muted">
                {ov?.insufficientDataRoads ?? 0} insufficient data · {ov?.overdueInspectionCount ?? 0}{' '}
                overdue inspection(s)
              </p>
            </section>
          </div>

          {!recurrence ? (
            <section className="panel p-4 sm:p-6 grid gap-4 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold text-base flex items-center gap-2">
                    <HardHat size={18} className="text-link" />
                    Contractor accountability scorecard
                  </h3>
                  <p className="text-xs text-muted mt-1">
                    Contractors with fewer than 2 completed approved repair cycles are marked{' '}
                    <b>Insufficient evidence</b> to prevent misleading rankings. Ongoing observation
                    windows are excluded from durability medians.
                  </p>
                </div>
                <span className="text-xs text-muted">
                  {(data.contractorAnalytics ?? []).length} contractor(s)
                </span>
              </div>

              {!(data.contractorAnalytics ?? []).length ? (
                <Empty
                  icon={<HardHat />}
                  title="No matching contractors"
                  description="Clear filters or add contractors in Admin Panel."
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
                          {c.origin === 'seeded' && <span className="tag">Demo seed</span>}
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
                              : 'Insufficient evidence for ranking'}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs">
                          <Link
                            to={withFilters('/my-reports', filters, { contractorId: c.id })}
                            className="text-link font-medium inline-flex items-center gap-1"
                          >
                            View cases
                            <ArrowUpRight size={13} />
                          </Link>
                          <Link
                            to={withFilters('/live-map', filters, { contractorId: c.id })}
                            className="text-link font-medium inline-flex items-center gap-1"
                          >
                            View map
                            <ArrowUpRight size={13} />
                          </Link>
                        </div>
                      </div>

                      <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                        <div className="rounded-lg bg-card border border-line p-2.5">
                          <dt className="text-muted">Assigned / Pending</dt>
                          <dd className="font-semibold text-sm mt-0.5">
                            {c.assignedRepairs} / {c.pendingRepairs}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-card border border-line p-2.5">
                          <dt className="text-muted">Approved / Rejected</dt>
                          <dd className="font-semibold text-sm mt-0.5">
                            {c.approvedRepairs} / {c.rejectedRepairs}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-card border border-line p-2.5">
                          <dt className="text-muted">Confirmed repeat / Eligible</dt>
                          <dd className="font-semibold text-sm mt-0.5">
                            {c.confirmedRepeatDamage} / {c.eligibleCycles}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-card border border-line p-2.5">
                          <dt className="text-muted">Observed recurrence rate</dt>
                          <dd className="font-semibold text-sm mt-0.5">
                            {c.observedRecurrenceRatePct != null
                              ? `${c.observedRecurrenceRatePct}%`
                              : 'N/A'}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-card border border-line p-2.5">
                          <dt className="text-muted">Avg completion ({c.avgCompletionSampleSize})</dt>
                          <dd className="font-semibold text-sm mt-0.5">
                            {c.avgCompletionHours != null ? `${c.avgCompletionHours} hrs` : 'N/A'}
                          </dd>
                        </div>
                        <div className="rounded-lg bg-card border border-line p-2.5">
                          <dt className="text-muted">Median durability ({c.durabilitySampleSize})</dt>
                          <dd className="font-semibold text-sm mt-0.5">
                            {c.medianDurabilityDays != null
                              ? c.medianDurabilityDays < 1 && c.medianDurabilityHours != null
                                ? `${c.medianDurabilityHours} hrs`
                                : `${c.medianDurabilityDays} days`
                              : 'Excluded / None'}
                          </dd>
                        </div>
                      </dl>

                      <p className="text-xs text-muted flex flex-wrap justify-between gap-2">
                        <span>
                          Recorded expenditure:{' '}
                          <b className="text-ink">{formatInr(c.recordedExpenditureInr)}</b> (
                          {c.expenditureRecordedCount} repair(s))
                        </span>
                        <span>{c.evidenceNote}</span>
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
                  Monthly complaints, repairs &amp; recurrences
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
                <p className="text-xs text-muted">No monthly trend observations match filters.</p>
              )}
            </section>

            <section className="panel p-4 sm:p-5 grid gap-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm sm:text-base">Repair completion distribution</h3>
                <span className="text-xs text-muted">
                  Denominator: {ov?.totalRepairs ?? 0} submitted claim(s)
                </span>
              </div>
              {ov?.totalRepairs ? (
                <Suspense fallback={<Loading />}>
                  <RepairCompletionChart data={data.completionDistribution} />
                </Suspense>
              ) : (
                <p className="text-xs text-muted">No repair completion claims in current scope.</p>
              )}
            </section>

            <section className="panel p-4 sm:p-5 grid gap-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm sm:text-base">Damage category distribution</h3>
                <span className="text-xs text-muted">
                  Denominator: {ov?.uniqueDefects ?? 0} unique defect(s) (duplicates excluded)
                </span>
              </div>
              {data.categoryDistribution.length ? (
                <Suspense fallback={<Loading />}>
                  <CategoryDistributionChart data={data.categoryDistribution} />
                </Suspense>
              ) : (
                <p className="text-xs text-muted">No defect categories match filters.</p>
              )}
            </section>

            <section className="panel p-4 sm:p-5 grid gap-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm sm:text-base">Road health score distribution</h3>
                <span className="text-xs text-muted">
                  Prototype report indicator · {ov?.totalRoads ?? 0} road(s)
                </span>
              </div>
              {data.healthDistribution.length ? (
                <Suspense fallback={<Loading />}>
                  <HealthDistributionChart data={data.healthDistribution} />
                </Suspense>
              ) : (
                <p className="text-xs text-muted">No road sites in current filter scope.</p>
              )}
            </section>
          </div>

          <section className="panel p-4 sm:p-5 grid gap-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold text-sm sm:text-base">
                  Location-wise recorded expenditure (₹ INR)
                </h3>
                <span className="text-xs text-muted">
                  Total {formatInr(ov?.totalRecordedExpenditureInr ?? 0)} across{' '}
                  {ov?.repairsWithExpenditure ?? 0} repair(s) · Repeated repairs:{' '}
                  {formatInr(ov?.repeatedRepairExpenditureInr ?? 0)} · Confirmed recurrence
                  associated: {formatInr(ov?.recurrenceAssociatedExpenditureInr ?? 0)}
                </span>
              </div>
              <p className="text-[11px] text-muted">
                Recorded expenditures reflect verified contract/work-bill amounts entered on repair records and do not label expenditure as waste, corruption, or fraud.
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
              <p className="text-xs text-muted">No city expenditure records match filters.</p>
            )}
          </section>

          <div className="grid xl:grid-cols-2 gap-5">
            <section className="panel flex flex-col">
              <div className="panel-head border-b border-line">
                <h3 className="flex items-center gap-2">
                  <Wrench size={16} className="text-link" />
                  Most frequently repaired roads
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
                          {r.healthScore != null ? `${r.healthScore}/100` : 'Insufficient data'}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-5 text-xs text-muted">No repaired roads match the active filters.</p>
              )}
            </section>

            <section className="panel flex flex-col">
              <div className="panel-head border-b border-line">
                <h3 className="flex items-center gap-2">
                  <AlertTriangle size={16} className="text-amber-600" />
                  Most overdue inspections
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
                  No scheduled field inspections are currently overdue in this scope.
                </p>
              )}
            </section>
          </div>

          <section className="panel p-4 sm:p-5 grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-semibold text-base">
                  Road health &amp; inspection risk explainability explorer
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  Expand any road to inspect exact normalized health weights and rule-based inspection risk factors.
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
                          {r.origin === 'seeded' && <span className="tag">Demo seed</span>}
                        </div>
                        <p className="text-xs text-muted mt-0.5">
                          {r.openDefects} open / {r.uniqueDefects} unique defects ·{' '}
                          {r.approvedRepairs} approved repairs · {r.confirmedRecurrences} confirmed
                          recurrence(s) · {formatInr(r.recordedExpenditureInr)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={'tag ' + healthToneClass(r.healthBreakdown.score)}>
                          Health:{' '}
                          {r.healthBreakdown.score != null
                            ? `${r.healthBreakdown.score}/100 (${r.healthBreakdown.label})`
                            : 'Insufficient data'}
                        </span>
                        <span className={'tag ' + riskToneClass(r.inspectionRisk.level)}>
                          Risk: {r.inspectionRisk.score}/100 ({r.inspectionRisk.level})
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
                            Open permanent road history
                          </Link>
                          <Link
                            to={withFilters('/my-reports', filters, { siteId: r.siteId })}
                            className="text-link font-medium inline-flex items-center gap-1"
                          >
                            Open filtered cases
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
