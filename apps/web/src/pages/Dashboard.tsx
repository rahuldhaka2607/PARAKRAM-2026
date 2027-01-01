import { hackathon } from '@/lib/hackathon'
import { lazy, Suspense } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Camera,
  ChartNoAxesCombined,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  Download,
  Files,
  History,
  MapPinned,
  Repeat2,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Wrench,
} from 'lucide-react'
import { type Severity } from '@roadwatch/contracts'
import { useSession } from '@/lib/session'
import { navigationFor } from '@/lib/navigation'
import { useAnalyticsOverview, useDashboard, useHealth, useSites } from '@/lib/queries'
import { filterQueryString, filtersToSearchParams, readFilters, withFilters } from '@/lib/filters'
import { dateTime, indianDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { DashboardSkeleton, Empty, Failure, Heading, Loading } from '@/components/Common'
import { FilterBar } from '@/components/FilterBar'
import { DashboardMap } from '@/components/DashboardMap'
import { Scene } from '@/components/Brand'
import { formatInr, healthToneClass, riskToneClass } from '@/components/HealthAndRiskCard'

const HackathonBrief = lazy(() => import('@/components/HackathonBrief'))
const StatusChart = lazy(() => import('./StatusChart'))
const RecurrenceTrendsChart = lazy(() =>
  import('./StatusChart').then((m) => ({ default: m.RecurrenceTrendsChart })),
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

const quick = [
  { icon: MapPinned, title: 'Live Road Map', to: '/live-map' },
  { icon: History, title: 'Road History', to: '/road-history' },
  { icon: ShieldCheck, title: 'Repair Verification', to: '/repair-verification' },
  { icon: ChartNoAxesCombined, title: 'Recurrence Analytics', to: '/recurrence-analytics' },
]

export default function Dashboard() {
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)
  const { data: user } = useSession()
  const { data: health } = useHealth()
  const { t, lang, severityLabel, workTitleLabel } = useI18n()
  const isStaff = Boolean(
    user && ['MUNICIPAL_OFFICER', 'INSPECTOR', 'ADMINISTRATOR'].includes(user.role),
  )
  const userScope = isStaff ? user?.id ?? 'staff' : 'public'
  const links = navigationFor(user?.role, !hackathon && health?.dataset === 'demo').flatMap((g) => g.pages)
  const { data, isPending, isError, refetch } = useDashboard(filters, userScope)
  const sitesQuery = useSites(filters, userScope)
  const analytics = useAnalyticsOverview(filters, userScope)
  const qs = filterQueryString(filters)
  const exportCsvUrl =
    '/api/analytics/export.csv?' +
    new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(qs)), scope: 'roads' }).toString()

  const listTarget = (overrides: Parameters<typeof withFilters>[2]) =>
    isStaff ? withFilters('/my-reports', filters, overrides) : withFilters('/live-map', filters, overrides)

  const durabilityValue =
    data?.medianDurabilityDays == null
      ? lang === 'hi'
        ? 'कोई नमूना नहीं'
        : 'No samples'
      : data.medianDurabilityDays < 1 && data.medianDurabilityHours != null
        ? `${data.medianDurabilityHours} h`
        : `${data.medianDurabilityDays} d`

  const primaryKpis = [
    {
      name: t('total_reported_defects'),
      sub:
        lang === 'hi'
          ? `कुल रिपोर्ट: ${(data?.reports ?? 0).toLocaleString('en-IN')}`
          : `Total reports: ${(data?.reports ?? 0).toLocaleString('en-IN')}`,
      icon: ClipboardList,
      value: (data?.totalDefects ?? data?.reports ?? 0).toLocaleString('en-IN'),
      colour: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300',
      accent: 'border-t-[3px] border-t-primary',
      to: listTarget({}),
    },
    {
      name: t('open_complaints'),
      sub:
        lang === 'hi'
          ? `${(data?.pending ?? 0).toLocaleString('en-IN')} लंबित अवलोकन`
          : `${(data?.pending ?? 0).toLocaleString('en-IN')} pending observation(s)`,
      icon: Clock3,
      value: (data?.openComplaints ?? data?.pending ?? 0).toLocaleString('en-IN'),
      colour: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
      accent: 'border-t-[3px] border-t-warning',
      to: listTarget({ status: 'ACTIVE' }),
    },
    {
      name: t('verified_repairs'),
      sub:
        lang === 'hi'
          ? `${(data?.roads ?? 0).toLocaleString('en-IN')} ट्रैक किए गए सड़क खंड`
          : `${(data?.roads ?? 0).toLocaleString('en-IN')} tracked road sites`,
      icon: Wrench,
      value: (data?.verifiedRepairs ?? data?.repairs ?? 0).toLocaleString('en-IN'),
      colour: 'bg-green-50 text-green-700 dark:bg-green-950/60 dark:text-green-300',
      accent: 'border-t-[3px] border-t-success',
      to: listTarget({ status: 'REPAIRED' }),
    },
    {
      name: t('confirmed_recurring_defects'),
      sub: lang === 'hi' ? 'सत्यापित पुनरावृत्ति चक्र' : 'Verified repeat cycles',
      icon: Repeat2,
      value: (data?.confirmedRecurrences ?? 0).toLocaleString('en-IN'),
      colour: 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
      accent: 'border-t-[3px] border-t-critical',
      to: listTarget({ recurrence: 'CONFIRMED' }),
    },
  ]

  const secondaryMetrics = [
    {
      name: t('awaiting_verification'),
      sub: lang === 'hi' ? 'प्रस्तुत पूर्णता दावे' : 'Submitted completion claims',
      icon: ShieldCheck,
      value: (data?.awaitingVerification ?? 0).toLocaleString('en-IN'),
      colour: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
      to:
        user?.role === 'INSPECTOR'
          ? '/repair-verification'
          : listTarget({ status: 'AWAITING_REVIEW' }),
    },
    {
      name: t('median_observed_durability'),
      sub:
        lang === 'hi'
          ? `नमूना आकार: ${data?.durabilitySampleSize ?? 0}`
          : `Sample size: ${data?.durabilitySampleSize ?? 0}`,
      icon: Timer,
      value: durabilityValue,
      colour: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300',
      to: withFilters('/live-map', filters, { recurrence: 'CONFIRMED' }),
    },
    {
      name: t('pending_inspections'),
      sub:
        lang === 'hi'
          ? `कतार में ${(data?.priorityQueue?.length ?? 0).toLocaleString('en-IN')} स्थान`
          : `${(data?.priorityQueue?.length ?? 0).toLocaleString('en-IN')} site(s) in queue`,
      icon: ClipboardCheck,
      value: (data?.pendingInspections ?? 0).toLocaleString('en-IN'),
      colour: 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
      to: withFilters('/live-map', filters, { inspection: 'PENDING' }),
    },
  ]

  const distribution = data?.locationDistribution ?? []
  const trends = data?.recurrenceTrends ?? []
  const queue = data?.priorityQueue ?? []
  const activity = data?.recentActivity ?? []
  const sites = sitesQuery.data?.sites ?? []
  const recurrenceSites = sites.filter(
    (s) => (s.confirmedRecurrences ?? 0) > 0 || (s.pendingRecurrences ?? 0) > 0,
  )

  return (
    <div className="grid gap-5 min-w-0">
      <Heading
        title={t('dashboard_title')}
        description={
          (lang === 'hi' ? 'सड़क नेटवर्क अवलोकन · ' : 'Road network overview · ') +
          indianDate.format(new Date())
        }
      >
        <div className="grid grid-cols-2 w-full sm:w-auto sm:flex sm:flex-wrap gap-2 items-center max-sm:[&_a]:px-2 max-sm:[&_a]:text-xs max-sm:[&_a]:h-10">
          <Button variant="outline" size="sm" asChild>
            <a href={exportCsvUrl} download>
              <Download size={15} />
              {t('export_csv')}
            </a>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to="/track">{t('nav_track_report')}</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to={withFilters('/live-map', filters)}>
              <MapPinned />
              {t('live_map')}
            </Link>
          </Button>
          <Button asChild>
            <Link to={!user || user.role === 'CITIZEN' ? '/report-damage' : withFilters('/my-reports', filters)}>
              {!user || user.role === 'CITIZEN' ? (
                <>
                  <Camera />
                  {t('report_damage')}
                </>
              ) : (
                <>
                  <Files />
                  {workTitleLabel(user.role)}
                </>
              )}
            </Link>
          </Button>
        </div>
      </Heading>

      {hackathon && <HackathonBrief />}
      <FilterBar
        filters={filters}
        onChange={(next) => setParams(filtersToSearchParams(next))}
        onReset={() => setParams({})}
        cities={data?.cities ?? []}
        roads={data?.roadOptions ?? []}
        contractors={isStaff ? data?.contractors : undefined}
      />

      {isPending ? (
        <DashboardSkeleton />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : (
        <>
          <div className="grid gap-3 md:gap-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
              {primaryKpis.map(({ name, sub, value, colour, accent, icon: Icon, to }) => (
                <Link
                  to={to}
                  key={name}
                  className={
                    'panel min-w-0 flex justify-between items-start gap-1 sm:gap-2 p-3 sm:p-5 hover:border-blue-400 hover:-translate-y-0.5 transition ' +
                    accent
                  }
                >
                  <div className="min-w-0">
                    <p className="text-[13px] sm:text-sm text-muted font-medium tracking-[-.02em]">
                      {name}
                    </p>
                    <p className="text-2xl sm:text-[32px] font-bold mt-1.5 tracking-tight">
                      {value}
                    </p>
                    <p className="text-xs text-muted mt-1">{sub}</p>
                  </div>
                  <span
                    className={
                      'rounded-xl p-2.5 shrink-0 max-sm:p-2 max-sm:rounded-lg max-sm:[&_svg]:size-[17px] ' +
                      colour
                    }
                  >
                    <Icon size={21} />
                  </span>
                </Link>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
              {secondaryMetrics.map(({ name, sub, value, colour, icon: Icon, to }) => (
                <Link
                  to={to}
                  key={name}
                  className="panel flex justify-between items-center gap-3 px-4 py-3.5 hover:border-blue-400 transition"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-muted font-medium">{name}</p>
                    <div className="flex flex-wrap items-baseline gap-2 mt-1">
                      <span className="text-xl font-semibold tracking-tight">{value}</span>
                      <span className="text-xs text-muted">{sub}</span>
                    </div>
                  </div>
                  <span className={'rounded-lg p-2 shrink-0 ' + colour}>
                    <Icon size={18} />
                  </span>
                </Link>
              ))}
            </div>
          </div>

          <div className="grid xl:grid-cols-[1.35fr_1fr] gap-5 items-start min-w-0">
            {sitesQuery.isError ? <Failure retry={sitesQuery.refetch} /> : sitesQuery.isPending ?
              <Loading /> : <DashboardMap sites={sites} filters={filters} />}

            <div className="grid gap-5">
              <section className={'panel flex flex-col ' + (recurrenceSites.length ? 'border-amber-400 dark:border-amber-600' : '')}>
                <div className="panel-head border-b border-line">
                  <h3 className="flex items-center gap-2">
                    <ShieldAlert size={17} className="text-critical" />
                    {lang === 'hi' ? 'पुनरावृत्ति अलर्ट' : 'Recurrence alerts'}
                  </h3>
                  <Link
                    to={withFilters('/live-map', filters, { recurrence: 'ANY' })}
                    className="inline-flex items-center gap-1 text-link font-medium text-[13px]"
                  >
                    {lang === 'hi' ? 'प्रभावित स्थल' : 'Hotspots'} <ArrowUpRight size={15} />
                  </Link>
                </div>
                {sitesQuery.isError ? (
                  <p className="p-4 text-sm text-muted">{lang === 'hi' ? 'सड़क डेटा उपलब्ध नहीं है' : 'Site data unavailable. Retry the map to reload alerts.'}</p>
                ) : sitesQuery.isPending ? <Loading /> : recurrenceSites.length ? (
                  <ul className="divide-y divide-line">
                    {recurrenceSites.slice(0, 4).map((site) => {
                      const confirmed = (site.confirmedRecurrences ?? 0) > 0
                      return (
                        <li key={site.id}>
                          <Link
                            to={'/road-history?site=' + site.id}
                            className="px-4 py-3 flex items-center justify-between gap-2 text-sm hover:bg-soft/60 transition"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold truncate">
                                {site.road}, {site.city}
                              </p>
                              <p className="text-xs text-muted mt-0.5">
                                {confirmed
                                  ? `${site.confirmedRecurrences} confirmed cycle(s)`
                                  : `${site.pendingRecurrences ?? 0} pending observation(s)`}
                                {site.priority?.reason ? ` · ${site.priority.reason}` : ''}
                              </p>
                            </div>
                            <span
                              className={
                                'tag ' +
                                (confirmed
                                  ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300')
                              }
                            >
                              {confirmed ? (
                                <ShieldAlert size={12} />
                              ) : (
                                <AlertTriangle size={12} />
                              )}
                              {confirmed ? 'Confirmed' : 'Pending review'}
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <div className="p-4 text-xs sm:text-sm text-muted flex items-center justify-between gap-3">
                    <span>{lang === 'hi' ? 'चुने हुए क्षेत्र में कोई सक्रिय अलर्ट नहीं है।' : 'No active recurrence alerts in the selected filter scope.'}</span>
                    {!hackathon && <Link to="/demo" className="text-link font-medium shrink-0 hover:underline">
                      18-day demo →
                    </Link>}
                  </div>
                )}
              </section>

              <section className="panel flex flex-col">
                <div className="panel-head border-b border-line">
                  <h3>{lang === 'hi' ? 'प्राथमिकता निरीक्षण कतार' : 'Priority inspection queue'}</h3>
                  <Link
                    to={isStaff ? withFilters('/my-reports', filters) : withFilters('/live-map', filters, { recurrence: 'ANY' })}
                    className="inline-flex items-center gap-1 text-link font-medium text-[13px]"
                  >
                    {lang === 'hi' ? 'सभी देखें' : 'View all'}
                    <ArrowUpRight size={15} />
                  </Link>
                </div>
                {queue.length ? (
                  <ul>
                    {queue.slice(0, 4).map((item) => (
                      <li key={item.siteId} className="border-b border-line last:border-0">
                        <Link
                          to={
                            isStaff
                              ? withFilters('/my-reports', filters, { siteId: item.siteId })
                              : '/road-history?site=' + item.siteId
                          }
                          className="px-4 py-3 flex flex-wrap justify-between gap-2 items-center text-sm hover:bg-soft/60 transition"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <b>{item.road}</b>
                              <span className="text-muted text-xs">· {item.city}</span>
                              <span className="tag">{severityLabel(item.severity as Severity)}</span>
                              {item.priority.riskScore != null && item.priority.riskLevel && (
                                <span className={'tag ' + riskToneClass(item.priority.riskLevel)}>
                                  Risk {item.priority.riskScore}/100
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-amber-800 dark:text-amber-300 mt-1">
                              {item.priority.reason}
                            </p>
                          </div>
                          <span className="text-xs text-muted shrink-0">
                            {item.openDefects} open · {item.confirmedRecurrences} rec
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty
                    icon={<ClipboardCheck size={28} />}
                    title="No priority inspections pending"
                    description="Sites with new observations or post-repair alerts will appear here."
                  />
                )}
              </section>
            </div>
          </div>

          <div className="grid xl:grid-cols-2 gap-5 min-w-0">
            <section className="panel p-4 sm:p-5 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-base font-semibold tracking-tight">
                  {lang === 'hi' ? 'पुनरावृत्ति रुझान' : 'Recurrence trends'}
                </h3>
                <span className="text-xs text-muted">
                  {lang === 'hi'
                    ? 'मासिक अवलोकन, पुनरावृत्ति और सत्यापित मरम्मत (IST)'
                    : 'Persisted monthly observations, recurrences & verified repairs (IST)'}
                </span>
              </div>
              {trends.length ? (
                <Suspense fallback={<Loading />}>
                  <RecurrenceTrendsChart data={trends} />
                </Suspense>
              ) : (
                <Empty
                  icon={<ChartNoAxesCombined size={30} />}
                  title="No trend data yet"
                  description="Monthly counts will appear as reports and repairs are persisted."
                />
              )}
            </section>

            <section className="panel flex flex-col">
              <div className="panel-head border-b border-line">
                <h3>{lang === 'hi' ? 'स्थान-वार शिकायत वितरण' : 'Location-wise complaint distribution'}</h3>
                <span className="text-xs text-muted">
                  {distribution.length} {lang === 'hi' ? 'शहर' : 'cities'}
                </span>
              </div>
              {distribution.length ? (
                <div className="p-4 grid gap-2.5 text-sm">
                  {distribution.map((row) => (
                    <Link
                      key={row.city}
                      to={withFilters('/live-map', filters, { city: row.city })}
                      className="block rounded-xl border border-line bg-surface p-3 hover:border-blue-400 transition"
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>{row.city}</span>
                        <span>{row.reports.toLocaleString('en-IN')} reports</span>
                      </div>
                      <p className="text-xs text-muted mt-1">
                        {row.defects} unique defects · {row.openComplaints} open · {row.approvedRepairs} verified repairs · {row.confirmedRecurrences} recurrences
                      </p>
                    </Link>
                  ))}
                </div>
              ) : (
                <Empty
                  icon={<MapPinned size={30} />}
                  title="No city records match"
                  description="Adjust filters or report road damage to populate city totals."
                />
              )}
            </section>

            {analytics.isError && <Failure retry={analytics.refetch} />}
            {analytics.isPending && <Loading />}
            {analytics.data && (
              <>
                <section className="panel p-4 sm:p-5 grid gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold tracking-tight">{lang === 'hi' ? 'सड़क स्वास्थ्य वितरण' : 'Road health distribution'}</h3>
                    <span className="text-xs text-muted">
                      Prototype report-based indicator · {analytics.data.overview.scoredRoads}/
                      {analytics.data.overview.totalRoads} scored
                    </span>
                  </div>
                  <Suspense fallback={<Loading />}>
                    <HealthDistributionChart data={analytics.data.healthDistribution} />
                  </Suspense>
                </section>

                <section className="panel p-4 sm:p-5 grid gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold tracking-tight">
                      {lang === 'hi' ? 'क्षति की श्रेणियाँ' : 'Damage category distribution'}
                    </h3>
                    <span className="text-xs text-muted">
                      Denominator: {analytics.data.overview.uniqueDefects} unique defect(s)
                    </span>
                  </div>
                  {analytics.data.categoryDistribution.length ? (
                    <Suspense fallback={<Loading />}>
                      <CategoryDistributionChart data={analytics.data.categoryDistribution} />
                    </Suspense>
                  ) : (
                    <Empty
                      icon={<ClipboardList size={28} />}
                      title="No category data"
                      description="Adjust filters to view defect categories."
                    />
                  )}
                </section>

                <section className="panel p-4 sm:p-5 grid gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold tracking-tight">
                      {lang === 'hi' ? 'क्षेत्रवार दर्ज व्यय' : 'Location-wise recorded expenditure'}
                    </h3>
                    <span className="text-xs text-muted">
                      Total {formatInr(analytics.data.overview.totalRecordedExpenditureInr)} (
                      {analytics.data.overview.repairsWithExpenditure} repair(s))
                    </span>
                  </div>
                  {analytics.data.cityExpenditure.length ? (
                    <Suspense fallback={<Loading />}>
                      <ExpenditureChart data={analytics.data.cityExpenditure} />
                    </Suspense>
                  ) : (
                    <p className="text-xs text-muted">{lang === 'hi' ? 'कोई दर्ज व्यय नहीं है।' : 'No recorded expenditure in current scope.'}</p>
                  )}
                </section>

                <section className="panel flex flex-col">
                  <div className="panel-head border-b border-line">
                    <h3>{lang === 'hi' ? 'बार-बार मरम्मत और विलंबित निरीक्षण' : 'Frequently repaired & overdue roads'}</h3>
                    <Link
                      to={withFilters('/live-map', filters)}
                      className="inline-flex items-center gap-1 text-link font-medium text-[13px]"
                    >
                      {lang === 'hi' ? 'सड़क स्वास्थ्य नक्शा' : 'Map health view'}
                      <ArrowUpRight size={15} />
                    </Link>
                  </div>
                  <div className="p-4 grid gap-2 text-xs sm:text-sm">
                    {analytics.data.overdueInspections.slice(0, 2).map((ins) => (
                      <Link
                        key={ins.inspectionId}
                        to={'/road-history?site=' + ins.siteId}
                        className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 flex justify-between items-center gap-2"
                      >
                        <span className="min-w-0">
                          <b>Overdue:</b> {ins.road}, {ins.city} · {ins.overdueLabel}
                        </span>
                        <span className={'tag ' + riskToneClass(ins.riskLevel)}>
                          Risk {ins.riskScore}/100
                        </span>
                      </Link>
                    ))}
                    {analytics.data.frequentRoads.slice(0, 3).map((r) => (
                      <Link
                        key={r.siteId}
                        to={'/road-history?site=' + r.siteId}
                        className="rounded-lg border border-line bg-surface p-2.5 flex justify-between items-center gap-2 hover:border-blue-400 transition"
                      >
                        <span className="min-w-0">
                          <b>{r.road}</b> · {r.totalRepairs} repair(s) ({r.approvedRepairs} approved) ·{' '}
                          {formatInr(r.recordedExpenditureInr)}
                        </span>
                        <span className={'tag ' + healthToneClass(r.healthScore)}>
                          {r.healthScore != null ? `${r.healthScore}/100` : 'Insufficient data'}
                        </span>
                      </Link>
                    ))}
                    {!analytics.data.frequentRoads.length && !analytics.data.overdueInspections.length && (
                      <p className="text-xs text-muted">
                        {lang === 'hi' ? 'इस क्षेत्र में बार-बार मरम्मत या विलंबित निरीक्षण नहीं हैं।' : 'No frequent repairs or overdue inspections in this filter scope.'}
                      </p>
                    )}
                  </div>
                </section>
              </>
            )}

            <section className="panel flex flex-col">
              <div className="panel-head border-b border-line">
                <h3 className="flex items-center gap-2">
                  <Activity size={17} className="text-link" />
                  {lang === 'hi' ? 'हाल की गतिविधि' : 'Recent activity'}
                </h3>
              </div>
              {activity.length ? (
                <ul className="divide-y divide-line">
                  {activity.slice(0, 5).map((item) => (
                    <li key={item.id}>
                      <Link
                        to={'/road-history?site=' + item.siteId}
                        className="block px-5 py-3 text-sm hover:bg-soft/60 transition"
                      >
                        <div className="flex flex-wrap justify-between gap-2">
                          <span className="font-medium">{item.title}</span>
                          <span className="text-xs text-muted">{item.role}</span>
                        </div>
                        <p className="text-xs text-muted mt-1">
                          {item.road}, {item.city} · {dateTime(item.time)}
                          {item.origin === 'seeded' ? ' · Demo seed' : ''}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-4 pb-4 pt-2">
                  {quick
                    .filter((link) => links.some((p) => p.path === link.to))
                    .map(({ icon: Icon, title, to }) => (
                      <Link
                        key={to}
                        to={to}
                        className="flex gap-3 items-center p-2.5 rounded-xl hover:bg-surface text-sm font-medium"
                      >
                        <span className="rounded-lg p-2 bg-soft text-link">
                          <Icon size={18} />
                        </span>
                        {title}
                        <ChevronRight className="ml-auto text-muted" size={16} />
                      </Link>
                    ))}
                </div>
              )}
            </section>

            <section className="panel flex flex-col">
              <div className="panel-head border-b border-line">
                <h3>{lang === 'hi' ? 'हाल की रिपोर्ट और स्थिति' : 'Recent reports & status breakdown'}</h3>
                <Link
                  to={withFilters('/my-reports', filters)}
                  className="inline-flex items-center gap-1 text-link font-medium text-[13px]"
                >
                  {workTitleLabel(user?.role)}
                  <ArrowUpRight size={15} />
                </Link>
              </div>
              <div className="p-4 grid gap-4">
                {data.reports ? (
                  <Suspense fallback={<Loading />}>
                    <StatusChart pending={data.pending} total={data.reports} />
                  </Suspense>
                ) : null}
                {data.recent.length ? (
                  <ul className="divide-y divide-line border-t border-line -mx-4">
                    {data.recent.slice(0, 4).map((row) => (
                      <li key={row.id}>
                        <Link
                          to={row.siteId ? '/road-history?site=' + row.siteId : '/road-history'}
                          className="px-4 py-3 flex flex-wrap justify-between gap-2 items-center text-sm hover:bg-soft/60 transition"
                        >
                          <div>
                            <b>{row.site.road}</b> · {row.site.city}
                            <p className="text-muted mt-0.5 text-xs">
                              {indianDate.format(new Date(row.observedAt))}
                              {row.origin === 'seeded' ? ' · Demo seed' : ''}
                            </p>
                          </div>
                          <span className="tag">{row.status}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty
                    icon={<Scene index={0} />}
                    title="No damage reports yet"
                    description="Reports from citizens will appear here."
                  />
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  )
}
