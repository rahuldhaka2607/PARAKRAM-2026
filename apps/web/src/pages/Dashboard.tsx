import { useSession } from '@/lib/session'
import { navigationFor, workTitle } from '@/lib/navigation'
import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import {
  Camera,
  ClipboardList,
  Clock3,
  Wrench,
  MapPinned,
  ArrowUpRight,
  ChevronRight,
  History,
  ShieldCheck,
  ChartNoAxesCombined,
  Files,
} from 'lucide-react'
import { useDashboard } from '@/lib/queries'
import { indianDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Heading, Loading, Failure, Empty } from '@/components/Common'
import { Scene } from '@/components/Brand'

const StatusChart = lazy(() => import('./StatusChart'))
const quick = [
  { icon: MapPinned, title: 'Live Road Map', to: '/live-map' },
  { icon: History, title: 'Road History', to: '/road-history' },
  { icon: ShieldCheck, title: 'Repair Verification', to: '/repair-verification' },
  { icon: ChartNoAxesCombined, title: 'Recurrence Analytics', to: '/recurrence-analytics' },
]

export default function Dashboard() {
  const { data: user } = useSession()
  const links = navigationFor(user?.role).flatMap((g) => g.pages)
  const { data, isPending, isError, refetch } = useDashboard()
  const stats = [
    {
      name: 'Total reports',
      icon: ClipboardList,
      value: data?.reports,
      colour: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300',
    },
    {
      name: 'Pending review',
      icon: Clock3,
      value: data?.pending,
      colour: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    },
    {
      name: 'Approved repairs',
      icon: Wrench,
      value: data?.repairs,
      colour: 'bg-green-50 text-green-700 dark:bg-green-950/60 dark:text-green-300',
    },
    {
      name: 'Road sites',
      icon: MapPinned,
      value: data?.roads,
      colour: 'bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300',
    },
  ]
  return (
    <>
      <Heading
        title="Dashboard"
        description={'Road network overview · ' + indianDate.format(new Date())}
      >
        <Button asChild>
          <Link to={!user || user.role === 'CITIZEN' ? '/report-damage' : '/my-reports'}>
            {!user || user.role === 'CITIZEN' ? (
              <>
                <Camera />
                Report Damage
              </>
            ) : (
              <>
                <Files />
                {workTitle(user.role)}
              </>
            )}
          </Link>
        </Button>
      </Heading>
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 md:gap-5 mb-5">
            {stats.map(({ name, value, colour, icon: Icon }) => (
              <section
                className="panel flex justify-between items-center gap-1 p-3 sm:p-5 max-sm:relative"
                key={name}
              >
                <div>
                  <p className="text-[13px] sm:text-sm text-muted font-medium tracking-[-.02em]">
                    {name}
                  </p>
                  <p className="text-3xl font-semibold mt-2 tracking-tight">
                    {value?.toLocaleString('en-IN')}
                  </p>
                </div>
                <span
                  className={
                    'rounded-xl p-2.5 max-sm:absolute max-sm:bottom-3 max-sm:right-3 max-sm:p-2 max-sm:rounded-lg max-sm:[&_svg]:size-[17px] ' +
                    colour
                  }
                >
                  <Icon size={21} />
                </span>
              </section>
            ))}
          </div>
          <div className="grid xl:grid-cols-[1.7fr_1fr] gap-5">
            <section className="panel flex flex-col">
              <div className="panel-head border-b border-line">
                <h3>Recent reports</h3>
                <Link
                  to="/my-reports"
                  className="inline-flex items-center gap-1 text-link font-medium text-[13px]"
                >
                  {workTitle(user?.role)}
                  <ArrowUpRight size={15} />
                </Link>
              </div>
              {data.recent.length ? (
                <ul>
                  {data.recent.map((row) => (
                    <li
                      key={row.id}
                      className="border-b border-line last:border-0 px-5 py-4 flex flex-wrap justify-between gap-3 items-center text-sm"
                    >
                      <div>
                        <b>{row.site.road}</b> · {row.site.city}
                        <p className="text-muted mt-1">
                          {indianDate.format(new Date(row.observedAt))}{' '}
                          {row.origin === 'seeded' && ' · Demo seed'}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-link">{row.status}</span>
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
            </section>
            <section className="panel">
              <div className="panel-head">
                <h3>Quick access</h3>
              </div>
              <div className="px-4 pb-4">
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
            </section>
            <section className="panel">
              <div className="panel-head">
                <h3>Report status</h3>
              </div>
              {data.reports ? (
                <Suspense fallback={<Loading />}>
                  <StatusChart pending={data.pending} total={data.reports} />
                </Suspense>
              ) : (
                <Empty
                  icon={<Files size={30} />}
                  title="No report data"
                  description="Pending and reviewed reports will be compared here."
                />
              )}
            </section>
            <section className="panel overflow-hidden flex flex-col">
              <div className="h-32 overflow-hidden bg-white">
                <img alt="" className="size-full object-cover object-center" src="/city.webp" />
              </div>
              <div className="p-5">
                <h3 className="font-semibold tracking-tight">Explore the road network</h3>
                <p className="text-sm text-muted my-2">
                  Browse the map and find tracked locations.
                </p>
                <Link
                  className="inline-flex gap-1 items-center text-link text-sm font-semibold"
                  to="/live-map"
                >
                  Open map
                  <ArrowUpRight size={16} />
                </Link>
              </div>
            </section>
          </div>
        </>
      )}
    </>
  )
}
