import { useQuery } from '@tanstack/react-query'
import {
  analyticsOverviewSchema,
  dashboardSchema,
  sitesSchema,
  healthSchema,
  type SharedFilters,
} from '@roadwatch/contracts'
import { filterQueryString } from '@/lib/filters'

async function load(path: string, allowDegraded = false) {
  const response = await fetch('/api/' + path, {
    credentials: 'same-origin',
    signal: AbortSignal.timeout(6500),
  })
  if (!response.ok && !allowDegraded) throw new Error('Service unavailable')
  return response.json()
}

export const useSites = (filters?: SharedFilters, userScope = 'guest') => {
  const qs = filterQueryString(filters)
  return useQuery({
    queryKey: ['sites', userScope, qs],
    refetchInterval: 60000,
    queryFn: async () => sitesSchema.parse(await load(qs ? 'sites?' + qs : 'sites')),
  })
}

export const useDashboard = (filters?: SharedFilters, userScope = 'guest') => {
  const qs = filterQueryString(filters)
  return useQuery({
    queryKey: ['dashboard', userScope, qs],
    refetchInterval: 60000,
    queryFn: async () => dashboardSchema.parse(await load(qs ? 'dashboard?' + qs : 'dashboard')),
  })
}

export const useAnalyticsOverview = (filters?: SharedFilters, userScope = 'guest') => {
  const qs = filterQueryString(filters)
  return useQuery({
    queryKey: ['analytics-overview', userScope, qs],
    refetchInterval: 60000,
    queryFn: async () =>
      analyticsOverviewSchema.parse(
        await load(qs ? 'analytics/overview?' + qs : 'analytics/overview'),
      ),
  })
}

export const useHealth = () =>
  useQuery({
    queryKey: ['health'],
    queryFn: async () => healthSchema.parse(await load('health', true)),
    refetchInterval: 60000,
  })
