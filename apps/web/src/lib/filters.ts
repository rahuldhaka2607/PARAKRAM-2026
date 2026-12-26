import { sharedFilterSchema, type SharedFilters } from '@roadwatch/contracts'

const filterKeys = [
  'q',
  'complaintId',
  'roadId',
  'landmark',
  'contractorName',
  'repairStatus',
  'city',
  'category',
  'severity',
  'inspection',
  'status',
  'recurrence',
  'from',
  'to',
  'contractorId',
  'siteId',
] as const

export function readFilters(params: URLSearchParams): SharedFilters {
  const raw: Record<string, string> = {}
  for (const key of filterKeys) {
    const val = params.get(key)?.trim()
    if (val) raw[key] = val
  }
  const parsed = sharedFilterSchema.safeParse(raw)
  return parsed.success ? parsed.data : {}
}

export function filtersToSearchParams(
  filters: SharedFilters,
  preserve?: Record<string, string | undefined>,
): URLSearchParams {
  const out = new URLSearchParams()
  if (preserve) {
    for (const [k, v] of Object.entries(preserve)) {
      if (v) out.set(k, v)
    }
  }
  for (const key of filterKeys) {
    const val = filters[key]
    if (!val || (key === 'recurrence' && val === 'ALL')) continue
    out.set(key, val)
  }
  return out
}

export function filterQueryString(filters?: SharedFilters): string {
  if (!filters) return ''
  return filtersToSearchParams(filters).toString()
}

export function withFilters(
  path: string,
  base: SharedFilters,
  overrides: Partial<SharedFilters> = {},
): string {
  const merged: SharedFilters = { ...base, ...overrides }
  const qs = filtersToSearchParams(merged).toString()
  return qs ? `${path}?${qs}` : path
}

export function countActiveFilters(filters: SharedFilters): number {
  let count = 0
  for (const key of filterKeys) {
    if (key === 'siteId') continue
    const val = filters[key]
    if (val && !(key === 'recurrence' && val === 'ALL')) count += 1
  }
  return count
}
