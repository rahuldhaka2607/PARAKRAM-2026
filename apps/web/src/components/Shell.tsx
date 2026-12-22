import { useEffect, useState } from 'react'
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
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
import { useLogout, useSession } from '@/lib/session'
import { roleNames } from '@roadwatch/contracts'
import { Notifications } from './Notifications'
import { navigationFor, pages, workTitle } from '@/lib/navigation'
import { useTheme } from '@/lib/theme'
import { useHealth } from '@/lib/queries'
import './shell.css'

function Navigation({ compact = false, onClick }: { compact?: boolean; onClick?: () => void }) {
  const { data: user } = useSession()
  const groups = navigationFor(user?.role)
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
            <h2>{g.label}</h2>
            {g.pages.map(({ path, title, icon: Icon }) => (
              <NavLink key={path} to={path} aria-label={title} title={title}>
                <Icon size={19} />
                {!compact && title}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <Link to="/" aria-label="Back to home" title="Back to home" className="rail-home">
        <ArrowLeft size={18} />
        {!compact && 'Back to home'}
      </Link>
    </div>
  )
}
function SearchBox({ close }: { close: () => void }) {
  const [query, setQuery] = useState('')
  const go = useNavigate()
  const { data: user } = useSession()
  const filtered = navigationFor(user?.role)
    .flatMap((g) => g.pages)
    .filter((p) => p.title.toLowerCase().includes(query.trim().toLowerCase()))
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
          placeholder="Search pages…"
          className="flex-1 min-w-0 bg-transparent"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </form>
      <div className="mt-3 pt-2 border-t border-line">
        {filtered.map(({ icon: Icon, path, title }) => (
          <Link
            to={path}
            onClick={close}
            key={path}
            className="flex items-center gap-3 p-3 hover:bg-soft rounded-lg text-sm"
          >
            <Icon size={17} />
            {title}
          </Link>
        ))}
        {!filtered.length && (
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
    <header className="topbar">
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
        className="mobile-toggle"
        aria-label="Open navigation"
        onClick={() => setMobile(true)}
      >
        <Bars />
      </Button>
      <div className="mobile-brand">
        <Brand />
      </div>
      <button
        type="button"
        className="search-trigger"
        aria-label="Search pages"
        onClick={() => setSearch(true)}
      >
        <Search size={17} />
        <span>Search pages…</span>
        <kbd>Ctrl K</kbd>
      </button>
      <div className="flex items-center sm:gap-1 sm:ml-auto">
        <Button
          size="icon"
          variant="ghost"
          aria-label={dark ? 'Use light mode' : 'Use dark mode'}
          onClick={toggle}
        >
          {dark ? <Sun /> : <Moon />}
        </Button>
        <Menu
          title="Notifications"
          trigger={
            <Button variant="ghost" size="icon" aria-label="Notifications">
              <Bell />
            </Button>
          }
        >
          <Notifications />
        </Menu>
        <Menu
          title={user ? roleNames[user.role] : 'Guest access'}
          trigger={
            <button aria-label="Profile menu" className="profile-trigger">
              <span>
                <UserRound size={17} />
              </span>
              <b>{user?.name ?? 'Guest'}</b>
              <ChevronDown size={15} />
            </button>
          }
        >
          <MenuLink to="/settings">
            <Settings2 size={17} />
            Profile & Settings
          </MenuLink>
          {user ? (
            <>
              <MenuAction disabled={logout.isPending} run={() => logout.mutate()}>
                {logout.isPending ? 'Logging out…' : 'Log out'}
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
                Log in
              </MenuLink>
              <MenuLink to="/register">
                <UserPlus size={17} />
                Register
              </MenuLink>
            </>
          )}
        </Menu>
      </div>
      <Overlay title="Search pages" open={search} onChange={setSearch}>
        <SearchBox close={() => setSearch(false)} />
      </Overlay>
      <Overlay title="Navigation" open={mobile} onChange={setMobile} drawer>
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
  const title =
    pathname === '/my-reports'
      ? workTitle(user?.role)
      : pages.find((p) => p.path === pathname)?.title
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
          {data?.dataset === 'demo' && (
            <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200 px-3 py-2 text-[13px] font-medium">
              Demonstration dataset · Synthetic records
            </div>
          )}
          {(error || (data && !data.database)) && (
            <div role="alert" className="mb-5 text-sm text-muted">
              Road records are unavailable. Check the API and database connection.
            </div>
          )}

          <h1 className="sr-only">{title}</h1>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
