import { hackathon } from '@/lib/hackathon'
import { useEffect, useState } from 'react'
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  PanelLeftClose,
  PanelLeftOpen,
  Moon,
  Sun,
  Bell,
  UserRound,
  ChevronDown,
  Settings2,
  LogIn,
  Search,
  Menu as Bars,
  ArrowLeft,
  UserPlus,
} from 'lucide-react'
import { Brand } from './Brand'
import { Button } from './ui/button'
import { Overlay } from './ui/dialog'
import { Menu, MenuLink, MenuAction } from './ui/menu'
import { useQuery } from '@tanstack/react-query'
import { api, useLogout, useSession } from '@/lib/session'
import type { NotificationItem } from '@roadwatch/contracts'
import { Notifications } from './Notifications'
import { navigationFor, pages } from '@/lib/navigation'
import { useTheme } from '@/lib/theme'
import { useHealth } from '@/lib/queries'
import { LanguageSwitcher, useI18n } from '@/lib/i18n'
import './shell.css'

function Navigation({ compact = false, onClick }: { compact?: boolean; onClick?: () => void }) {
  const { data: user } = useSession()
  const { data: health } = useHealth()
  const { t } = useI18n()
  const groups = navigationFor(user?.role, !hackathon && health?.dataset === 'demo')
  return (
    <div
      className="rail"
      onClick={(e) => {
        if (e.target instanceof Element && e.target.closest('a')) onClick?.()
      }}
    >
      <div className="rail-brand">
        <Brand compact={compact} inverse />
      </div>
      <nav aria-label="Workspace">
        {groups.map((g) => (
          <div className="rail-group" key={g.label}>
            <h2>{t(g.labelKey)}</h2>
            {g.pages.map(({ path, titleKey, icon: Icon }) => {
              const label = t(titleKey)
              return (
                <NavLink key={path} to={path} aria-label={label} title={label}>
                  <Icon size={19} />
                  {!compact && label}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>
      <Link to="/" aria-label={t('back_home')} title={t('back_home')} className="rail-home">
        <ArrowLeft size={18} />
        {!compact && t('back_home')}
      </Link>
    </div>
  )
}
function SearchBox({ close }: { close: () => void }) {
  const [query, setQuery] = useState('')
  const go = useNavigate()
  const { data: user } = useSession()
  const { data: health } = useHealth()
  const { t, lang } = useI18n()
  const filtered = navigationFor(user?.role, !hackathon && health?.dataset === 'demo')
    .flatMap((g) => g.pages)
    .filter((p) => {
      const lbl = t(p.titleKey).toLowerCase()
      const en = p.title.toLowerCase()
      const q = query.trim().toLowerCase()
      return lbl.includes(q) || en.includes(q)
    })
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (filtered.length) {
            go(filtered[0].path)
            close()
          }
        }}
        className="flex gap-3 items-center mr-10 p-2"
      >
        <Search size={18} className="text-muted" />
        <input
          autoFocus
          aria-label="Search pages"
          placeholder={t('search_pages')}
          className="flex-1 min-w-0 bg-transparent"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </form>
      <div className="mt-3 pt-2 border-t border-line">
        {filtered.map(({ icon: Icon, path, titleKey }) => (
          <Link
            to={path}
            onClick={close}
            key={path}
            className="flex items-center gap-3 p-3 hover:bg-soft rounded-lg text-sm"
          >
            <Icon size={17} />
            {t(titleKey)}
          </Link>
        ))}
        {query.trim() && (
          <Link
            to={(user ? '/my-reports?q=' : '/track?q=') + encodeURIComponent(query.trim())}
            onClick={close}
            className="flex items-center gap-3 p-3 hover:bg-soft rounded-lg text-sm text-link font-medium border-t border-line mt-1"
          >
            <Search size={17} />
            {lang === 'hi'
              ? `"${query.trim()}" के लिए रिकॉर्ड खोजें →`
              : `Search road/complaint records for "${query.trim()}" →`}
          </Link>
        )}
        {!filtered.length && !query.trim() && (
          <p className="p-4 text-muted text-sm">No matching pages. Try “map” or “history”.</p>
        )}
      </div>
    </>
  )
}
function Topbar({ compact, toggleRail }: { compact: boolean; toggleRail: () => void }) {
  const [mobile, setMobile] = useState(false)
  const [search, setSearch] = useState(false)
  const { dark, toggle } = useTheme()
  const { data: user } = useSession()
  const logout = useLogout()
  const { t, lang, roleLabel } = useI18n()
  const { data: notifs } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: () => api<NotificationItem[]>('/notifications'),
    enabled: Boolean(user),
    refetchInterval: 30000,
  })
  const unread = (notifs ?? []).filter((n) => !n.readAt).length
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearch(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <header className="topbar !px-2 !gap-1 sm:!px-4 sm:!gap-2.5 lg:!px-8 lg:!gap-4">
      <Button
        size="icon"
        variant="ghost"
        className="rail-toggle"
        aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
        onClick={toggleRail}
      >
        {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="mobile-toggle !size-8 sm:!size-10"
        aria-label="Open navigation"
        onClick={() => setMobile(true)}
      >
        <Bars />
      </Button>
      <div className="mobile-brand min-w-0">
        <Brand />
      </div>
      <button
        type="button"
        className="search-trigger"
        aria-label="Search pages"
        onClick={() => setSearch(true)}
      >
        <Search size={17} />
        <span>{t('search_pages')}</span>
        <kbd>Ctrl K</kbd>
      </button>
      <div className="flex items-center gap-0.5 sm:gap-1.5 sm:ml-auto">
        <LanguageSwitcher compact />
        <Button
          size="icon"
          variant="ghost"
          className="!size-8 sm:!size-10"
          aria-label={dark ? 'Use light mode' : 'Use dark mode'}
          onClick={toggle}
        >
          {dark ? <Sun /> : <Moon />}
        </Button>
        <Menu
          title={t('notifications')}
          trigger={
            <Button variant="ghost" size="icon" aria-label="Notifications" className="relative !size-8 sm:!size-10">
              <Bell />
              {unread > 0 && (
                <span
                  aria-label={lang === 'hi' ? `${unread} अपठित सूचनाएं` : `${unread} unread notifications`}
                  className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] rounded-full bg-red-600 text-white text-[10px] font-bold grid place-items-center px-1"
                >
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </Button>
          }
        >
          <Notifications />
        </Menu>
        <Menu
          title={user ? roleLabel(user.role) : t('guest_access')}
          trigger={
            <button
              aria-label="Profile menu"
              className="profile-trigger !ml-0.5 !pl-0 !border-0 sm:!ml-3 sm:!pl-5 sm:!border-l"
            >
              <span>
                <UserRound size={17} />
              </span>
              <b>{user?.name ?? t('guest')}</b>
              <ChevronDown size={15} />
            </button>
          }
        >
          <MenuLink to="/settings">
            <Settings2 size={17} />
            {t('nav_settings')}
          </MenuLink>
          {user ? (
            <>
              <MenuAction disabled={logout.isPending} run={() => logout.mutate()}>
                {logout.isPending ? t('logging_out') : t('logout')}
              </MenuAction>
              {logout.error && (
                <p role="alert" className="text-xs text-critical p-2">
                  {logout.error.message}
                </p>
              )}
            </>
          ) : (
            <>
              <MenuLink to="/login">
                <LogIn size={17} />
                {t('login')}
              </MenuLink>
              {!hackathon && <MenuLink to="/register">
                <UserPlus size={17} />
                {t('register')}
              </MenuLink>}
            </>
          )}
        </Menu>
      </div>
      <Overlay title={lang === 'hi' ? 'पृष्ठ खोजें' : 'Search pages'} open={search} onChange={setSearch}>
        <SearchBox close={() => setSearch(false)} />
      </Overlay>
      <Overlay title={lang === 'hi' ? 'नेविगेशन' : 'Navigation'} open={mobile} onChange={setMobile} drawer>
        <Navigation onClick={() => setMobile(false)} />
      </Overlay>
    </header>
  )
}
export default function Shell() {
  const [compact, setCompact] = useState(() => localStorage.getItem('rw-rail') === 'compact')
  const { pathname } = useLocation()
  const { data, error } = useHealth()
  const { data: user } = useSession()
  const { t, workTitleLabel } = useI18n()
  const matchedPage = pages.find((p) => p.path === pathname)
  const title =
    pathname === '/my-reports'
      ? workTitleLabel(user?.role)
      : matchedPage
        ? t(matchedPage.titleKey)
        : undefined
  return (
    <div className={compact ? 'workspace compact' : 'workspace'}>
      <aside>
        <Navigation compact={compact} />
      </aside>
      <div className="work-area">
        <Topbar
          compact={compact}
          toggleRail={() => {
            localStorage.setItem('rw-rail', compact ? 'expanded' : 'compact')
            setCompact(!compact)
          }}
        />
        <main className="page">
          {(hackathon || data?.dataset === 'demo') && (
            <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200 px-3 py-2 text-[13px] font-medium flex flex-wrap items-center justify-between gap-2">
              <span>{hackathon ? <><strong>Hackathon Demo Data</strong> · Fictional records and images. No government affiliation or verification.</> : t('demo_banner')}</span>
              {!hackathon && <Link to="/demo" className="inline-flex items-center gap-1 underline text-xs font-semibold">
                {t('nav_demo_mode')} <ArrowRight size={13} aria-hidden />
              </Link>}
            </div>
          )}
          {(error || (data && !data.database)) && (
            <div role="alert" className="mb-5 text-sm text-muted">
              {t('api_unavailable_banner')}
            </div>
          )}

          <h1 className="sr-only">{title}</h1>
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="min-w-0"
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  )
}
