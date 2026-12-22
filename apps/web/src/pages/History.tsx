import { useSearchParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { History as HistoryIcon, MapPinned } from 'lucide-react'
import type { PublicHistory } from '@roadwatch/contracts'
import { Heading, Loading, Failure, Empty } from '@/components/Common'
import { useSites } from '@/lib/queries'
import { api } from '@/lib/session'
import { dateTime } from '@/lib/utils'
import { Field } from '@/components/Forms'
export default function History() {
  const [params, setParams] = useSearchParams()
  const list = useSites()
  const sites = list.data?.sites || []
  const selected = sites.find((s) => s.id === params.get('site')) ?? sites[0]
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['history', selected?.id],
    enabled: !!selected,
    queryFn: () => api<PublicHistory>('/sites/' + selected.id + '/history'),
  })
  return (
    <>
      <Heading
        title="Road History"
        description="Public records by location, from the first report to the latest repair."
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
        <div className="grid gap-5 xl:grid-cols-[minmax(300px,2fr)_3fr] items-start">
          <section className="panel p-5 grid gap-5">
            <Field label="Road segment">
              <select value={selected.id} onChange={(e) => setParams({ site: e.target.value })}>
                {sites.map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.road}, {s.city}
                    {s.landmark ? ' · ' + s.landmark : ''}
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex gap-3 text-sm">
              <MapPinned className="text-link shrink-0" />
              <div>
                <h3 className="font-semibold">
                  {selected.road}, {selected.city}
                </h3>
                <p className="text-muted my-1">{selected.landmark}</p>
                <p className="text-muted">
                  {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)}
                </p>
                <Link
                  to={'/live-map?site=' + selected.id}
                  className="block text-link font-medium mt-4"
                >
                  View on map →
                </Link>
              </div>
            </div>
          </section>
          <section className="panel p-6">
            <h3 className="font-semibold mb-5">Location timeline</h3>
            {isPending ? (
              <Loading />
            ) : isError ? (
              <Failure retry={refetch} />
            ) : !data.events.length ? (
              <p>No events recorded.</p>
            ) : (
              <ol>
                {data.events.map((event, i) => (
                  <li
                    className="ml-2 pl-6 relative border-l border-line pb-7 last:pb-1 last:border-transparent"
                    key={i}
                  >
                    <span className="absolute -left-1.5 top-1.5 size-3 rounded-full bg-primary ring-4 ring-soft" />
                    <h4 className="text-[15px] font-semibold">{event.title}</h4>
                    <p className="text-muted text-[13px] mt-1">
                      {dateTime(event.time)}
                      {event.origin === 'seeded' ? ' · Demo seed' : ''}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}
    </>
  )
}
