import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Shield } from 'lucide-react'
import type { PublicHistory } from '@roadwatch/contracts'
import { api } from '@/lib/session'
import { Heading, Failure, Loading, Empty } from '@/components/Common'
import { RoadPassportPanel } from '@/components/PassportPanel'
import { Button } from '@/components/ui/button'
import { dateTime } from '@/lib/utils'

export default function Passport() {
  const { id } = useParams<{ id: string }>()
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['passport', id],
    enabled: Boolean(id),
    queryFn: () => api<PublicHistory>('/sites/' + id + '/passport'),
  })

  return (
    <div className="grid gap-5">
      <Heading
        title={data ? `Digital Road Passport · ${data.summary.road}` : 'Digital Road Passport'}
        description="Public infrastructure transparency ledger protecting citizen PII and private inspection files."
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to={id ? '/road-history?site=' + id : '/road-history'}>
              <ArrowLeft size={15} />
              Full timeline view
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to="/live-map">Live Road Map</Link>
          </Button>
        </div>
      </Heading>

      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : !data ? (
        <Empty
          icon={<Shield size={32} />}
          title="Road passport unavailable"
          description="Select a tracked road segment from the map or road history."
        />
      ) : (
        <>
          <RoadPassportPanel data={data} standalone />
          <section className="panel p-5 sm:p-6 grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-base">Chronological repair &amp; inspection log</h3>
              <span className="text-xs text-muted">{data.timeline.length} public event(s)</span>
            </div>
            {data.timeline.length ? (
              <ol>
                {data.timeline.map((event) => (
                  <li
                    key={event.id}
                    className="ml-2 pl-6 relative border-l border-line pb-5 last:pb-1 last:border-transparent"
                  >
                    <span className="absolute -left-1.5 top-1.5 size-3 rounded-full bg-primary ring-4 ring-soft" />
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold">{event.title}</h4>
                        <p className="text-muted text-xs mt-0.5">
                          {dateTime(event.time)} · Responsible role:{' '}
                          <b className="text-ink">{event.role}</b>
                        </p>
                      </div>
                      <span className="tag">{event.status}</span>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-muted">No recorded events yet.</p>
            )}
          </section>
        </>
      )}
    </div>
  )
}
