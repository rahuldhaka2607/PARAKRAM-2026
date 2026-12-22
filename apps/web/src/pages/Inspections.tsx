import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, CalendarCheck2, CheckCircle2, Clock } from 'lucide-react'
import {
  severityLabels,
  type InspectionListItem,
  type InspectionsViewData,
  type Severity,
} from '@roadwatch/contracts'
import { api, useSession } from '@/lib/session'
import { dateTime } from '@/lib/utils'
import { Heading, Failure, Loading, Empty } from '@/components/Common'
import { Button } from '@/components/ui/button'

type TabKey = 'upcoming' | 'overdue' | 'completed'

export default function Inspections() {
  const { data: user } = useSession()
  const [tab, setTab] = useState<TabKey>('overdue')
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['inspections', user?.id],
    queryFn: () => api<InspectionsViewData>('/inspections'),
    refetchInterval: 30000,
  })

  const items: InspectionListItem[] =
    tab === 'upcoming'
      ? (data?.upcoming ?? [])
      : tab === 'overdue'
        ? (data?.overdue ?? [])
        : (data?.completed ?? [])

  return (
    <div className="grid gap-5">
      <Heading
        title="Follow-up Inspections"
        description="Track 7-day, 30-day, 90-day, and custom scheduled follow-up inspections across upcoming, overdue, and completed views."
      >
        <Button variant="outline" size="sm" asChild>
          <Link to="/accountability">Accountability Dashboard</Link>
        </Button>
      </Heading>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Inspection views">
        {(
          [
            ['overdue', `Overdue (${data?.counts.overdue ?? 0})`, AlertTriangle],
            ['upcoming', `Upcoming (${data?.counts.upcoming ?? 0})`, Clock],
            ['completed', `Completed (${data?.counts.completed ?? 0})`, CheckCircle2],
          ] as const
        ).map(([key, label, Icon]) => (
          <Button
            key={key}
            role="tab"
            type="button"
            aria-selected={tab === key}
            variant={tab === key ? 'default' : 'outline'}
            onClick={() => setTab(key)}
          >
            <Icon size={15} />
            {label}
          </Button>
        ))}
      </div>

      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : !items.length ? (
        <section className="panel">
          <Empty
            icon={<CalendarCheck2 size={34} />}
            title={`No ${tab} inspections`}
            description="Schedule 7-day, 30-day, 90-day, or custom follow-ups inside any complaint card."
          />
        </section>
      ) : (
        <div className="grid gap-3">
          {items.map((ins) => (
            <article key={ins.id} className="panel p-4 sm:p-5 grid gap-2 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold">
                      {ins.road}, {ins.city}
                    </h3>
                    <span className="tag">{severityLabels[ins.severity as Severity]}</span>
                    <span className="tag">{ins.inspectionKind.replace(/_/g, ' ')}</span>
                    {ins.overdueLabel && (
                      <span className="tag !bg-red-100 !text-red-800 dark:!bg-red-950/60 dark:!text-red-200">
                        {ins.overdueLabel}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted mt-1">
                    {ins.category} · Assigned inspector: <b>{ins.inspector.name}</b>
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 text-xs font-medium">
                  <Link to={'/my-reports?siteId=' + ins.siteId} className="text-link">
                    Open case →
                  </Link>
                  <Link to={'/roads/' + ins.siteId} className="text-link">
                    Passport →
                  </Link>
                </div>
              </div>

              <p className="text-xs text-muted">
                Scheduled: {dateTime(ins.scheduledAt)}
                {ins.inspectedAt ? ` · Completed: ${dateTime(ins.inspectedAt)}` : ''}
              </p>
              {ins.notes && <p className="text-xs text-muted">Schedule note: {ins.notes}</p>}
              {ins.findings && <p className="text-sm text-ink">Findings: {ins.findings}</p>}
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
