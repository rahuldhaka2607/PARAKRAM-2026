import { useQuery } from '@tanstack/react-query'
import { dashboardSchema, sitesSchema, healthSchema } from '@roadwatch/contracts'
async function load(path: string, allowDegraded = false) {
  const response = await fetch('/api/' + path, { signal: AbortSignal.timeout(6500) })
  if (!response.ok && !allowDegraded) throw new Error('Service unavailable')
  return response.json()
}
export const useSites = () =>
  useQuery({
    queryKey: ['sites'],
    refetchInterval: 60000,
    queryFn: async () => sitesSchema.parse(await load('sites')),
  })
export const useDashboard = () =>
  useQuery({
    queryKey: ['dashboard'],
    refetchInterval: 60000,
    queryFn: async () => dashboardSchema.parse(await load('dashboard')),
  })
export const useHealth = () =>
  useQuery({
    queryKey: ['health'],
    queryFn: async () => healthSchema.parse(await load('health', true)),
    refetchInterval: 60000,
  })
