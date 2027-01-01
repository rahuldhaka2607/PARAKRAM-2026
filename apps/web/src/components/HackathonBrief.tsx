import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, useSession } from '@/lib/session'
import { categories } from '@roadwatch/contracts'
import { formatInr } from '@/components/HealthAndRiskCard'
import { ChevronDown, ArrowUpRight } from 'lucide-react'

type Brief = {
  resolved: number
  pending: number
  completion: number
  repairs: number
  estimate: number
  escalated: number
  violations: number
  warranties: number
  inspections: number
  inspectors: number
  contractors: number
  departments: { name: string; total: number; resolved: number }[]
  returns: {
    id: string
    road: string
    city: string
    category: string
    days: number
    active: boolean
    violation: boolean
    escalated: boolean
    contractor: string | null
  }[]
}

export default function HackathonBrief() {
  const { data: user } = useSession()
  const [selected, setSelected] = useState(0)
  const {
    data: d,
    isError,
    refetch,
  } = useQuery({ queryKey: ['hackathon'], queryFn: () => api<Brief>('/hackathon/summary') })
  if (isError)
    return (
      <button className="text-link" onClick={() => void refetch()}>
        Reload demo briefing
      </button>
    )
  if (!d) return <p role="status">Loading demo records…</p>
  const example = d.returns.find((r) => r.category === categories[selected])
  const stats = [
    ['Pending', d.pending],
    ['Resolved', d.resolved],
    ['Completion', d.completion + '%'],
    ['Escalated', d.escalated],
    ['Active warranties', d.warranties],
    ['Warranty violations', d.violations],
  ]
  return (
    <section className="panel p-4 sm:p-5 grid gap-4 min-w-0" aria-label="Municipal demo">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div>
          <h2 className="font-bold text-base">Municipal operations</h2>
          <p className="text-xs text-muted">
            All seeded records · {d.repairs} repair claims · {formatInr(d.estimate)} estimated
            expenditure
          </p>
        </div>
        <Link
          className="inline-flex items-center gap-1 text-sm font-semibold text-link"
          to={
            !user
              ? '/login'
              : user.role === 'ADMINISTRATOR'
                ? '/contractor-analytics'
                : user.role === 'INSPECTOR'
                  ? '/inspections'
                  : '/my-reports'
          }
        >
          {!user
            ? 'Sign in for role views'
            : user.role === 'ADMINISTRATOR'
              ? 'Contractor performance'
              : user.role === 'INSPECTOR'
                ? 'Inspection history'
                : user.role === 'CONTRACTOR'
                  ? 'My work orders'
                  : 'My complaints'}{' '}
          <ArrowUpRight size={15} />
        </Link>
      </div>
      <dl className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {stats.map(([name, value], i) => (
          <div key={name} className="border-l-2 border-line pl-3">
            <dt className="text-xs text-muted">{name}</dt>
            <dd
              className={
                'text-xl font-bold tabular-nums ' +
                (i === 5 ? 'text-critical' : i === 1 ? 'text-success' : '')
              }
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <details className="border-t border-line pt-3 group">
        <summary className="flex gap-2 items-center cursor-pointer text-sm font-semibold">
          <ChevronDown size={16} className="group-open:rotate-180 shrink-0" />
          Explore repair evidence, departments and warranty cases
        </summary>
        <div className="grid lg:grid-cols-2 gap-5 mt-4">
          <div className="min-w-0">
            <label className="text-xs font-semibold">
              Illustrative evidence
              <select
                className="control mt-1"
                value={selected}
                onChange={(e) => setSelected(Number(e.target.value))}
              >
                {categories.slice(0, 3).map((name, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-3 gap-2 my-3">
              {['Before', 'Repaired', 'Damage returns'].map((name, i) => (
                <figure key={name}>
                  <img
                    className="aspect-square object-cover rounded-lg"
                    src={'/illustrations/' + (selected * 3 + i) + '.jpg'}
                    alt={categories[selected] + ' · ' + name}
                  />
                  <figcaption className="text-xs mt-1 font-medium">{name}</figcaption>
                </figure>
              ))}
            </div>
            <p className="text-xs text-muted">
              Generated illustrations reused across fictional cases.
            </p>
            {example && (
              <Link className="text-sm text-link font-semibold" to={'/roads/' + example.id}>
                {example.road} · {example.days} days to next observation ↗
              </Link>
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold">Departments · resolved / assigned</h3>
            {d.departments.map((row) => (
              <div
                key={row.name}
                className="flex justify-between gap-3 py-2 border-b border-line text-sm"
              >
                <span>{row.name}</span>
                <strong className="whitespace-nowrap">
                  {row.resolved} / {row.total}
                </strong>
              </div>
            ))}
            <p className="mt-3 text-xs text-muted">
              {d.inspectors} inspectors · {d.inspections} completed visits · {d.contractors} firms
            </p>
          </div>
        </div>
        <h3 className="font-semibold mt-5 text-sm">Repeat damage · Digital Road Passports</h3>
        <p className="text-xs text-muted my-2">
          Violations indicate a missed seven-day response deadline in this simulation. Recurrence
          alone does not establish fault.
        </p>
        <div className="max-h-64 overflow-auto">
          {d.returns.map((r) => (
            <Link
              key={r.id}
              to={'/roads/' + r.id}
              className="flex items-center justify-between gap-2 text-xs border-t border-line py-2"
            >
              <span>
                <strong className="text-link">{r.road} ↗</strong> · {r.city}
                <br />
                {r.contractor}
              </span>
              <span className="text-right">
                {r.days} days{r.active ? ' · Under warranty' : ''}
                {r.escalated ? ' · Escalated' : ''}
                {r.violation && <strong className="text-critical"> · Deadline missed</strong>}
              </span>
            </Link>
          ))}
        </div>
      </details>
    </section>
  )
}
