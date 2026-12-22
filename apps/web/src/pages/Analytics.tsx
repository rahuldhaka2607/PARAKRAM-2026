import { useQuery } from '@tanstack/react-query'
import { api, useSession } from '@/lib/session'
import { Heading, Empty, Failure, Loading } from '@/components/Common'
import { ChartNoAxesCombined } from 'lucide-react'
type Metrics = {
  contractors: {
    name: string
    city: string
    origin: string
    id: string
    _count: { defects: number; repairs: number }
  }[]
  cities: { city: string; reports: number; approved: number }[]
}
export default function Analytics({ recurrence = false }: { recurrence?: boolean }) {
  const { data: user } = useSession()
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['analytics', user?.id],
    queryFn: () => api<Metrics>('/admin/analytics'),
  })
  const rows = recurrence
    ? data?.cities.map((c) => [c.city, c.reports, c.approved])
    : data?.contractors.map((c) => [
        c.name + ' · ' + c.city + (c.origin === 'seeded' ? ' · Demo seed' : ''),
        c._count.defects,
        c._count.repairs,
      ])
  return (
    <>
      <Heading
        title={recurrence ? 'Recurrence Analytics' : 'Contractor Analytics'}
        description={
          recurrence
            ? 'Volume by city. Recurrence intervals require confirmed observations after repair and are planned for the next phase.'
            : 'Current complaint assignments and approved repairs by contractor.'
        }
      />
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : (
        <div className="panel p-4 sm:p-6">
          {!rows?.length ? (
            <Empty
              icon={<ChartNoAxesCombined />}
              title="No records available"
              description="Counts will appear as records are created."
            />
          ) : (
            <div className="text-sm divide-y divide-line">
              {[
                [
                  recurrence ? 'City' : 'Contractor',
                  recurrence ? 'Reports' : 'Assigned',
                  'Approved repairs',
                ],
                ...rows,
              ].map(([label, a, b], i) => (
                <div
                  className={
                    'grid grid-cols-[1.6fr_1fr_1fr] py-4 gap-2 items-center ' +
                    (!i ? 'font-semibold' : '')
                  }
                  key={i}
                >
                  <p>{label}</p>
                  <p className="text-right">{a}</p>
                  <p className="text-right">{b}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  )
}
