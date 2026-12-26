import { type QueryClient, useQuery, useQueryClient, useMutation } from '@tanstack/react-query'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { type ReactNode } from 'react'
import { type User, type Role } from '@roadwatch/contracts'
import { Failure, Loading } from '@/components/Common'
import { Button } from '@/components/ui/button'

export async function api<T = void>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const file = body instanceof FormData
  const response = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    signal: AbortSignal.timeout(25000),
    headers: {
      'X-RoadWatch': '1',
      ...(!file && method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
    },
    body: file ? body : body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new Error('Can’t reach RoadWatch. Check your connection and retry.')
  })
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/auth/login'))
      window.dispatchEvent(new Event('rw-expired'))
    const msg = await response.json().catch(() => null)
    throw new Error(msg?.error || 'RoadWatch is temporarily unavailable.')
  }
  return response.status === 204 ? (undefined as T) : response.json()
}
export const useSession = () =>
  useQuery({
    queryKey: ['session'],
    queryFn: async () => (await api<{ user: User | null }>('/auth/session')).user,
    refetchOnWindowFocus: 'always',
    refetchInterval: 120000,
    staleTime: 30000,
  })
export function setAccount(cache: QueryClient, user: User | null) {
  void cache.cancelQueries({ queryKey: ['session'] })
  cache.setQueryData(['session'], user)
  cache.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' })
  cache.getMutationCache().clear()
}
export const useLogout = () => {
  const cache = useQueryClient()
  const go = useNavigate()
  return useMutation({
    mutationFn: () => api('/auth/logout', 'POST', {}),
    onSuccess: () => {
      setAccount(cache, null)
      go('/login', { replace: true })
    },
  })
}
export function Protected({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const location = useLocation()
  const { data: user, isPending, isError, refetch } = useSession()
  const go = useNavigate()
  if (isPending) return <Loading />
  if (isError) return <Failure retry={refetch} />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname, search: location.search }} />
  if (roles && !roles.includes(user.role))
    return (
      <section className="panel p-7">
        <h2 className="text-xl font-bold">Access restricted</h2>
        <p className="text-sm my-4 text-muted">
          Your account does not have permission to open this page.
        </p>
        <Button onClick={() => go('/dashboard')}>Return to dashboard</Button>
      </section>
    )
  return children
}
export function useAction<T, R>(fn: (data: T) => Promise<R>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'session' })
    },
  })
}
