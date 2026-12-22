import { MenuAction } from './ui/menu'
import { useQuery } from '@tanstack/react-query'
import { api, useAction, useSession } from '@/lib/session'
import { ErrorText } from './Forms'
import { indianDate } from '@/lib/utils'
export function Notifications() {
  const { data: user } = useSession()
  const { data, isPending, error } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () =>
      api<{ id: string; readAt: string | null; message: string; createdAt: string }[]>(
        '/notifications',
      ),
    enabled: !!user,
    staleTime: 0,
  })
  const read = useAction(() => api('/notifications/read', 'POST', {}))
  if (error) return <ErrorText error={error} />
  if (!user || !data?.length)
    return (
      <p className="text-muted text-sm p-3">
        {user && isPending ? 'Checking for updates…' : 'No notifications.'}
      </p>
    )
  return (
    <div className="max-h-[55dvh] overflow-auto">
      {data.some((n) => !n.readAt) && (
        <MenuAction run={() => read.mutate(null)} disabled={read.isPending}>
          Mark all as read
        </MenuAction>
      )}
      <ErrorText error={read.error} />
      {data.map((n) => (
        <div key={n.id} className={'rounded-lg p-3 text-sm mb-1 ' + (!n.readAt ? 'bg-soft' : '')}>
          <p>{n.message}</p>
          <p className="text-xs mt-2 text-muted">{indianDate.format(new Date(n.createdAt))}</p>
        </div>
      ))}
    </div>
  )
}
