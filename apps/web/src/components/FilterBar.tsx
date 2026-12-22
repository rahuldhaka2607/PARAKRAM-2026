import { useState } from 'react'
import { Filter, RotateCcw, Search } from 'lucide-react'
import {
  categories,
  severities,
  severityLabels,
  workLabels,
  type RecurrenceFilter,
  type Severity,
  type SharedFilters,
} from '@roadwatch/contracts'
import { Button } from '@/components/ui/button'
import { countActiveFilters } from '@/lib/filters'

const recurrenceOptions: { value: RecurrenceFilter; label: string }[] = [
  { value: 'ALL', label: 'All recurrence states' },
  { value: 'POSSIBLE', label: 'Possible recurrence (pending)' },
  { value: 'CONFIRMED', label: 'Confirmed recurrence' },
  { value: 'ANY', label: 'Any recurrence (possible or confirmed)' },
  { value: 'NO_RECURRENCE', label: 'No recurrence recorded' },
  { value: 'VERY_EARLY', label: 'Very Early (0–30 days)' },
  { value: 'EARLY', label: 'Early (31–90 days)' },
  { value: 'MODERATE', label: 'Moderate (91–180 days)' },
  { value: 'LONG_TERM', label: 'Long-Term (>180 days)' },
]

export function FilterBar({
  filters,
  onChange,
  onReset,
  cities = [],
  roads = [],
  contractors,
  searchPlaceholder = 'Road, landmark or city',
  showStatus = true,
  compactMobile = true,
}: {
  filters: SharedFilters
  onChange: (next: SharedFilters) => void
  onReset: () => void
  cities?: string[]
  roads?: { id: string; road: string; city: string }[]
  contractors?: { id: string; name: string; city: string }[]
  searchPlaceholder?: string
  showStatus?: boolean
  compactMobile?: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const activeCount = countActiveFilters(filters)

  const patch = (key: keyof SharedFilters, value: string) => {
    const next = { ...filters }
    if (!value || (key === 'recurrence' && value === 'ALL')) {
      delete next[key]
    } else {
      ;(next as Record<string, string>)[key] = value
    }
    onChange(next)
  }

  return (
    <section aria-label="Filters" className="panel p-4 grid gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="relative flex-1 min-w-[200px]">
          <span className="sr-only">Search by road, landmark or city</span>
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
          />
          <input
            aria-label="Search by road, landmark or city"
            className="control !pl-9"
            value={filters.q ?? ''}
            onChange={(e) => patch('q', e.target.value)}
            placeholder={searchPlaceholder}
          />
        </label>
        {compactMobile && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="md:hidden"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            <Filter size={16} />
            Filters{activeCount > 0 ? ` (${activeCount})` : ''}
          </Button>
        )}
        {activeCount > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={onReset}>
            <RotateCcw size={15} />
            Reset filters
          </Button>
        )}
      </div>

      <div
        className={
          (compactMobile && !expanded ? 'hidden md:grid ' : 'grid ') +
          'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-2.5 text-sm'
        }
      >
        <select
          aria-label="Filter by city"
          className="control"
          value={filters.city ?? ''}
          onChange={(e) => patch('city', e.target.value)}
        >
          <option value="">All cities</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        {roads.length > 0 && (
          <select
            aria-label="Filter by road"
            className="control"
            value={filters.siteId ?? ''}
            onChange={(e) => patch('siteId', e.target.value)}
          >
            <option value="">All roads</option>
            {roads.map((r) => (
              <option key={r.id} value={r.id}>
                {r.road} ({r.city})
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter by damage category"
          className="control"
          value={filters.category ?? ''}
          onChange={(e) => patch('category', e.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by severity"
          className="control"
          value={filters.severity ?? ''}
          onChange={(e) => patch('severity', e.target.value)}
        >
          <option value="">All severities</option>
          {severities.options.map((s) => (
            <option key={s} value={s}>
              {severityLabels[s as Severity]}
            </option>
          ))}
        </select>

        {showStatus && (
          <select
            aria-label="Filter by complaint status"
            className="control"
            value={filters.status ?? ''}
            onChange={(e) => patch('status', e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Open / Unresolved complaints</option>
            {Object.entries(workLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter by recurrence"
          className="control"
          value={filters.recurrence ?? 'ALL'}
          onChange={(e) => patch('recurrence', e.target.value)}
        >
          {recurrenceOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>

        {contractors && contractors.length > 0 && (
          <select
            aria-label="Filter by contractor"
            className="control"
            value={filters.contractorId ?? ''}
            onChange={(e) => patch('contractorId', e.target.value)}
          >
            <option value="">All contractors</option>
            {contractors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.city}
              </option>
            ))}
          </select>
        )}

        <label className="grid gap-1 text-xs text-muted">
          <span>From date</span>
          <input
            aria-label="From date"
            type="date"
            className="control"
            value={filters.from ?? ''}
            onChange={(e) => patch('from', e.target.value)}
          />
        </label>

        <label className="grid gap-1 text-xs text-muted">
          <span>To date</span>
          <input
            aria-label="To date"
            type="date"
            className="control"
            value={filters.to ?? ''}
            onChange={(e) => patch('to', e.target.value)}
          />
        </label>
      </div>
    </section>
  )
}
