import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  CalendarClock,
  Check,
  CheckCheck,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react'
import type { NotificationCategory, NotificationCentreData } from '@roadwatch/contracts'
import { api, useAction, useSession } from '@/lib/session'
import { useI18n } from '@/lib/i18n'
import { dateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Empty, Failure, Heading, Loading } from '@/components/Common'

type FilterKey = 'ALL' | 'UNREAD' | NotificationCategory

export default function NotificationsPage() {
  const { data: user } = useSession()
  const client = useQueryClient()
  const { t, lang, notificationCatLabel, notificationLabel } = useI18n()
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<FilterKey>('ALL')

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['notifications-centre', user?.id, filter, page],
    enabled: Boolean(user),
    queryFn: () =>
      api<NotificationCentreData>('/notifications/centre?filter=' + filter + '&page=' + page),
    refetchInterval: 30000,
  })

  const markAll = useAction(async () => {
    await api('/notifications/read', 'POST', {})
    setPage(1)
    await client.invalidateQueries({ queryKey: ['notifications'] })
    await client.invalidateQueries({ queryKey: ['notifications-centre'] })
  })

  const markOne = useAction(async (id: string) => {
    await api(`/notifications/${id}/read`, 'POST', {})
    await client.invalidateQueries({ queryKey: ['notifications'] })
    await client.invalidateQueries({ queryKey: ['notifications-centre'] })
  })

  const filteredItems = data?.items ?? []

  const filterTabs: Array<[FilterKey, string]> = [
    ['ALL', lang === 'hi' ? 'सभी' : 'All'],
    ['UNREAD', `${lang === 'hi' ? 'अपठित' : 'Unread'} (${data?.unreadCount ?? 0})`],
    ['RECURRENCE_ALERT', notificationCatLabel('RECURRENCE_ALERT')],
    ['WARRANTY_REVIEW', notificationCatLabel('WARRANTY_REVIEW')],
    ['FOLLOW_UP_REMINDER', notificationCatLabel('FOLLOW_UP_REMINDER')],
    ['REPAIR_COMPLETION', notificationCatLabel('REPAIR_COMPLETION')],
    ['INSPECTION_RESULT', notificationCatLabel('INSPECTION_RESULT')],
    ['ASSIGNMENT_CHANGE', notificationCatLabel('ASSIGNMENT_CHANGE')],
    ['COMPLAINT_UPDATE', notificationCatLabel('COMPLAINT_UPDATE')],
  ]

  return (
    <div className="grid gap-5 min-w-0">
      <Heading title={t('notifications_title')} description={t('notifications_desc')}>
        <div className="flex flex-wrap gap-2 items-center">
          <span className="tag">
            {lang === 'hi' ? 'अपठित:' : 'Unread:'} {(data?.unreadCount ?? 0).toLocaleString('en-IN')}
          </span>
          {(data?.unreadCount ?? 0) > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={markAll.isPending}
              onClick={() => markAll.mutate(undefined)}
            >
              <CheckCheck size={15} />
              {t('mark_all_read')}
            </Button>
          )}
        </div>
      </Heading>

      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : (
        <>
          {((data?.warrantyReminders.length ?? 0) > 0 || (data?.followUpReminders.length ?? 0) > 0) && (
            <div className="grid gap-4 lg:grid-cols-2 min-w-0">
              {(data?.warrantyReminders.length ?? 0) > 0 && (
                <section className="panel p-4 border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 grid gap-2.5 min-w-0">
                  <h3 className="font-semibold text-sm flex items-center gap-2 text-amber-900 dark:text-amber-200">
                    <ShieldAlert size={16} />
                    {lang === 'hi' ? 'वारंटी समीक्षा अनुस्मारक' : 'Warranty review reminders'} (
                    {data!.warrantyReminders.length})
                  </h3>
                  <ul className="grid gap-2 text-xs">
                    {data!.warrantyReminders.map((w) => (
                      <li key={w.repairId} className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <b>
                            {w.road}, {w.city}
                          </b>{' '}
                          · {w.contractRef ?? 'Warranty recorded'} · {w.notice}
                        </span>
                        <Link to={'/roads/' + w.siteId} className="text-link font-medium">
                          {lang === 'hi' ? 'पासपोर्ट →' : 'Passport →'}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {(data?.followUpReminders.length ?? 0) > 0 && (
                <section className="panel p-4 grid gap-2.5 min-w-0">
                  <h3 className="font-semibold text-sm flex items-center gap-2">
                    <CalendarClock size={16} className="text-link" />
                    {lang === 'hi' ? 'अनुवर्ती निरीक्षण अनुस्मारक' : 'Follow-up inspection reminders'} (
                    {data!.followUpReminders.length})
                  </h3>
                  <ul className="grid gap-2 text-xs">
                    {data!.followUpReminders.map((r) => (
                      <li key={r.inspectionId} className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <b>{r.road}</b> ·{' '}
                          <span className={r.overdue ? 'text-red-700 dark:text-red-300 font-semibold' : 'text-muted'}>
                            {r.overdue
                              ? lang === 'hi'
                                ? 'समयसीमा पार'
                                : 'Overdue'
                              : lang === 'hi'
                                ? 'जल्द देय'
                                : 'Due soon'}
                          </span>{' '}
                          ({dateTime(r.scheduledAt)})
                        </span>
                        <Link to="/inspections" className="text-link font-medium">
                          {lang === 'hi' ? 'निरीक्षण खोलें →' : 'Open inspections →'}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t('notifications_title')}>
            {filterTabs.map(([key, label]) => (
              <Button
                key={key}
                type="button"
                role="tab"
                size="sm"
                aria-selected={filter === key}
                variant={filter === key ? 'default' : 'outline'}
                onClick={() => {setFilter(key); setPage(1)}}
              >
                {label}
              </Button>
            ))}
          </div>

          <section className="panel min-w-0">
            {!filteredItems.length ? (
              <Empty
                icon={<Bell size={32} />}
                title={t('no_notifications')}
                description={
                  lang === 'hi'
                    ? 'नई शिकायत, मरम्मत, निरीक्षण या पुनरावृत्ति अलर्ट होने पर यहाँ सूची अपडेट होगी।'
                    : 'Your Notification Centre will update as complaints, repairs, inspections, and recurrence alerts occur.'
                }
              />
            ) : (
              <ul className="divide-y divide-line">
                {filteredItems.map((n) => (
                  <li
                    key={n.id}
                    className={
                      'p-4 sm:p-5 flex flex-wrap items-start justify-between gap-3 ' +
                      (!n.readAt ? 'bg-soft/75' : '')
                    }
                  >
                    <div className="grid gap-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tag">{notificationCatLabel(n.category)}</span>
                        {!n.readAt && (
                          <span className="tag !bg-blue-100 !text-blue-800 dark:!bg-blue-900/60 dark:!text-blue-200">
                            {lang === 'hi' ? 'नया' : 'Unread'}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-medium">{notificationLabel(n.message)}</p>
                      <p className="text-xs text-muted">{dateTime(n.createdAt)}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {n.actionUrl && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (!n.readAt) markOne.mutate(n.id)
                          }}
                          asChild
                        >
                          <Link to={n.actionUrl}>
                            <ExternalLink size={14} />
                            {lang === 'hi' ? 'खोलें' : 'Open'}
                          </Link>
                        </Button>
                      )}
                      {!n.readAt && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={markOne.isPending}
                          onClick={() => markOne.mutate(n.id)}
                        >
                          <Check size={14} />
                          {t('mark_read')}
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {(page > 1 || data?.hasMore) && (
            <nav aria-label={lang === 'hi' ? 'सूचना पृष्ठ' : 'Notification pages'} className="flex items-center justify-between gap-2 text-sm">
              <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>
                {lang === 'hi' ? 'पिछला' : 'Previous'}
              </Button>
              <span>{lang === 'hi' ? 'पृष्ठ' : 'Page'} {page}</span>
              <Button variant="outline" size="sm" disabled={!data?.hasMore} onClick={() => setPage(page + 1)}>
                {lang === 'hi' ? 'अगला' : 'Next'}
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
