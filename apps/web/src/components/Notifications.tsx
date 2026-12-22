import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { NotificationItem } from '@roadwatch/contracts'
import { MenuAction, MenuLink } from './ui/menu'
import { api, useAction, useSession } from '@/lib/session'
import { useI18n } from '@/lib/i18n'
import { ErrorText } from './Forms'
import { useToast } from './Toast'
import { indianDate } from '@/lib/utils'

export function Notifications() {
  const { data: user } = useSession()
  const client = useQueryClient()
  const { t, lang, notificationCatLabel, notificationLabel } = useI18n()
  const { toast } = useToast()
  const { data, isPending, error } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () => api<NotificationItem[]>('/notifications'),
    enabled: !!user,
    staleTime: 0,
  })
  const read = useAction(async () => {
    await api('/notifications/read', 'POST', {})
    await client.invalidateQueries({ queryKey: ['notifications'] })
    await client.invalidateQueries({ queryKey: ['notifications-centre'] })
    toast(
      lang === 'hi'
        ? 'सभी सूचनाएं पढ़ी हुई चिह्नित की गईं'
        : 'Notifications marked as read',
      { tone: 'success' },
    )
  })
  if (error) return <ErrorText error={error} />
  if (!user || !data?.length)
    return (
      <div className="p-3 grid gap-2 text-sm text-muted">
        <p>{user && isPending ? t('checking_updates') : t('no_notifications')}</p>
        {user && (
          <MenuLink to="/notifications">{t('open_notification_centre')}</MenuLink>
        )}
      </div>
    )
  return (
    <div className="max-h-[55dvh] overflow-auto">
      {data.some((n) => !n.readAt) && (
        <MenuAction run={() => read.mutate(null)} disabled={read.isPending}>
          {t('mark_all_read')}
        </MenuAction>
      )}
      <ErrorText error={read.error} />
      {data.map((n) => (
        <div key={n.id} className={'rounded-lg p-3 text-sm mb-1 ' + (!n.readAt ? 'bg-soft' : '')}>
          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1">
            <span className="tag text-[11px]">{notificationCatLabel(n.category ?? 'COMPLAINT_UPDATE')}</span>
            {!n.readAt && (
              <span className="size-2 rounded-full bg-blue-600" aria-label={lang === 'hi' ? 'अपठित' : 'Unread'} />
            )}
          </div>
          <p>{notificationLabel(n.message)}</p>
          <div className="flex items-center justify-between gap-2 mt-2">
            <p className="text-xs text-muted">{indianDate.format(new Date(n.createdAt))}</p>
            {n.actionUrl && (
              <Link to={n.actionUrl} className="text-xs text-link font-medium">
                {lang === 'hi' ? 'खोलें →' : 'Open →'}
              </Link>
            )}
          </div>
        </div>
      ))}
      <div className="border-t border-line pt-2 mt-1">
        <MenuLink to="/notifications">{t('open_notification_centre')}</MenuLink>
      </div>
    </div>
  )
}
