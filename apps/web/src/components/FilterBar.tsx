import { useState } from 'react'
import { Filter, RotateCcw, Search } from 'lucide-react'
import {
  categories,
  repairClaimStatuses,
  severities,
  workLabels,
  type RecurrenceFilter,
  type Severity,
  type SharedFilters,
  type WorkStatus,
} from '@roadwatch/contracts'
import { Button } from '@/components/ui/button'
import { countActiveFilters } from '@/lib/filters'
import { useI18n } from '@/lib/i18n'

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
  searchPlaceholder,
  showStatus = true,
  compactMobile = true,
  advancedSearch = false,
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
  advancedSearch?: boolean
}) {
  const { t, lang, statusLabel, severityLabel, categoryLabel, repairClaimLabel } = useI18n()
  const [expanded, setExpanded] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(
      filters.complaintId ||
        filters.roadId ||
        filters.landmark ||
        filters.contractorName ||
        filters.repairStatus,
    ),
  )
  const activeCount = countActiveFilters(filters)
  const placeholderText = searchPlaceholder ?? (lang === 'hi' ? 'सड़क या शहर' : 'Road or city')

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
    <section aria-label="Filters" className="panel p-2.5 sm:p-4 grid gap-2 sm:gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="relative flex-1 min-w-[175px]">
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
            placeholder={placeholderText}
          />
        </label>
        {advancedSearch && (
          <Button
            type="button"
            variant={showAdvanced ? 'default' : 'outline'}
            size="sm"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((v) => !v)}
          >
            <Search size={15} />
            {t('advanced_search')}
          </Button>
        )}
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
            {lang === 'hi' ? 'फ़िल्टर' : 'Filters'}{activeCount > 0 ? ` (${activeCount})` : ''}
          </Button>
        )}
        {activeCount > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={onReset}>
            <RotateCcw size={15} />
            {t('reset_filters')}
          </Button>
        )}
      </div>

      {filters.inspection && <button type="button" className="tag w-fit text-link" onClick={() => patch('inspection','')}>
        {lang === 'hi' ? 'लंबित निरीक्षण' : 'Pending inspections'} ×
      </button>}
      {advancedSearch && showAdvanced && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-sm border-t border-line pt-3">
          <label className="grid gap-1 text-xs text-muted">
            <span>{t('complaint_id_label')}</span>
            <input
              aria-label={t('complaint_id_label')}
              className="control"
              value={filters.complaintId ?? ''}
              onChange={(e) => patch('complaintId', e.target.value)}
              placeholder="UUID or RW-CASE-..."
            />
          </label>
          <label className="grid gap-1 text-xs text-muted">
            <span>{t('road_id_label')}</span>
            <input
              aria-label={t('road_id_label')}
              className="control"
              value={filters.roadId ?? ''}
              onChange={(e) => patch('roadId', e.target.value)}
              placeholder="UUID or RW-..."
            />
          </label>
          <label className="grid gap-1 text-xs text-muted">
            <span>{t('landmark_label')}</span>
            <input
              aria-label={t('landmark_label')}
              className="control"
              value={filters.landmark ?? ''}
              onChange={(e) => patch('landmark', e.target.value)}
              placeholder={lang === 'hi' ? 'लैंडमार्क नाम' : 'Nearby landmark'}
            />
          </label>
          <label className="grid gap-1 text-xs text-muted">
            <span>{t('contractor_label')}</span>
            <input
              aria-label={t('contractor_label')}
              className="control"
              value={filters.contractorName ?? ''}
              onChange={(e) => patch('contractorName', e.target.value)}
              placeholder={lang === 'hi' ? 'ठेकेदार नाम' : 'Contractor firm'}
            />
          </label>
          <label className="grid gap-1 text-xs text-muted">
            <span>{t('repair_status_label')}</span>
            <select
              aria-label={t('repair_status_label')}
              className="control"
              value={filters.repairStatus ?? ''}
              onChange={(e) => patch('repairStatus', e.target.value)}
            >
              <option value="">{t('all_repair_statuses')}</option>
              {repairClaimStatuses.options.map((rs) => (
                <option key={rs} value={rs}>
                  {repairClaimLabel(rs)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div
        className={
          (compactMobile && !expanded ? 'hidden md:flex ' : 'flex ') +
          'flex-wrap gap-2.5 text-sm items-end'
        }
      >
        <select
          aria-label="Filter by city"
          className="control flex-[1_1_170px]"
          value={filters.city ?? ''}
          onChange={(e) => patch('city', e.target.value)}
        >
          <option value="">{t('all_cities')}</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        {roads.length > 0 && (
          <select
            aria-label="Filter by road"
            className="control flex-[1_1_180px]"
            value={filters.siteId ?? ''}
            onChange={(e) => patch('siteId', e.target.value)}
          >
            <option value="">{t('all_roads')}</option>
            {roads.map((r) => (
              <option key={r.id} value={r.id}>
                {r.road} ({r.city})
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter by damage category"
          className="control flex-[1_1_180px]"
          value={filters.category ?? ''}
          onChange={(e) => patch('category', e.target.value)}
        >
          <option value="">{t('all_categories')}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {categoryLabel(c)}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by severity"
          className="control flex-[1_1_170px]"
          value={filters.severity ?? ''}
          onChange={(e) => patch('severity', e.target.value)}
        >
          <option value="">{t('all_severities')}</option>
          {severities.options.map((s) => (
            <option key={s} value={s}>
              {severityLabel(s as Severity)}
            </option>
          ))}
        </select>

        {showStatus && (
          <select
            aria-label="Filter by complaint status"
            className="control flex-[1_1_170px]"
            value={filters.status ?? ''}
            onChange={(e) => patch('status', e.target.value)}
          >
            <option value="">{t('all_statuses')}</option>
            <option value="ACTIVE">{t('open_unresolved')}</option>
            {Object.keys(workLabels).map((key) => (
              <option key={key} value={key}>
                {statusLabel(key as WorkStatus)}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter by recurrence"
          className="control flex-[1.2_1_210px]"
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
            className="control flex-[1_1_180px]"
            value={filters.contractorId ?? ''}
            onChange={(e) => patch('contractorId', e.target.value)}
          >
            <option value="">{t('all_contractors')}</option>
            {contractors.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.city}
              </option>
            ))}
          </select>
        )}

        <label className="grid gap-1 text-xs text-muted flex-[1_1_155px]">
          <span>{t('from_date')}</span>
          <input
            aria-label="From date"
            type="date"
            className="control"
            value={filters.from ?? ''}
            onChange={(e) => patch('from', e.target.value)}
          />
        </label>

        <label className="grid gap-1 text-xs text-muted flex-[1_1_155px]">
          <span>{t('to_date')}</span>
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
