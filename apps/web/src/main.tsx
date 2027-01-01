import { hackathon } from '@/lib/hackathon'
import { lazy, StrictMode, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import './styles.css'
import './forms.css'
import Home from '@/pages/Home'
import { Button } from '@/components/ui/button'
import { Loading } from '@/components/Common'
import { pages } from '@/lib/navigation'
import { ThemeProvider } from '@/lib/theme'
import { LanguageProvider } from '@/lib/i18n'
import { Protected, setAccount } from '@/lib/session'
import { ToastProvider } from '@/components/Toast'
const Auth = lazy(() => import('@/pages/Auth'))
const Report = lazy(() => import('@/pages/Report'))
const History = lazy(() => import('@/pages/History'))
const Passport = lazy(() => import('@/pages/Passport'))
const Cases = lazy(() => import('@/pages/Cases'))
const Inspections = lazy(() => import('@/pages/Inspections'))
const Accountability = lazy(() => import('@/pages/Accountability'))
const Track = lazy(() => import('@/pages/Track'))
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'))
const DemoGuide = lazy(() => import('@/pages/DemoGuide'))
const Admin = lazy(() => import('@/pages/Admin'))
const Analytics = lazy(() => import('@/pages/Analytics'))

const Settings = lazy(() => import('@/pages/Settings'))
const Shell = lazy(() => import('@/components/Shell'))
const Dashboard = lazy(() => import('@/pages/Dashboard'))
const MapPage = lazy(() => import('@/pages/MapPage'))
const client = new QueryClient({ defaultOptions: { queries: { staleTime: 15000, retry: 1 } } })
window.addEventListener('rw-expired', () => {
  setAccount(client, null)
})
function App() {
  const { pathname } = useLocation()
  useEffect(() => {
    const title =
      (/^\/roads\/[^/]+\/?$/.test(pathname) ? 'Digital Road Passport' : undefined) ??
      pages.find((p) => p.path === pathname)?.title ??
      { '/': 'Every Repair Has a History.', '/login': 'Log in', '/register': 'Register' }[
        pathname
      ] ??
      'Page not found'
    document.title = title + ' · RoadWatch AI'
    if (!window.location.hash) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname])
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={hackathon ? <Navigate replace to="/dashboard" /> : <Home />} />
        <Route path="/login" element={<Auth />} />
        <Route path="/register" element={hackathon ? <Navigate replace to="/login"/> : <Auth register key="register" />} />
        <Route element={<Shell />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/live-map" element={<MapPage />} />
          <Route
            path="/report-damage"
            element={
              <Protected roles={['CITIZEN']}>
                <Report />
              </Protected>
            }
          />
          <Route
            path="/my-reports"
            element={
              <Protected>
                <Cases />
              </Protected>
            }
          />
          <Route
            path="/repair-verification"
            element={
              <Protected roles={['CITIZEN', 'INSPECTOR']}>
                <Cases verification />
              </Protected>
            }
          />
          <Route path="/road-history" element={<History />} />
          <Route path="/roads/:id" element={<Passport />} />
          <Route path="/track" element={<Track />} />
          <Route path="/demo" element={hackathon ? <Navigate replace to="/dashboard" /> : <DemoGuide />} />
          <Route
            path="/notifications"
            element={
              <Protected>
                <NotificationsPage />
              </Protected>
            }
          />
          <Route
            path="/inspections"
            element={
              <Protected roles={['MUNICIPAL_OFFICER', 'INSPECTOR', 'ADMINISTRATOR']}>
                <Inspections />
              </Protected>
            }
          />
          <Route
            path="/accountability"
            element={
              <Protected roles={['MUNICIPAL_OFFICER', 'INSPECTOR', 'ADMINISTRATOR']}>
                <Accountability />
              </Protected>
            }
          />
          <Route
            path="/admin"
            element={
              <Protected roles={['ADMINISTRATOR']}>
                <Admin />
              </Protected>
            }
          />
          <Route
            path="/contractor-analytics"
            element={
              <Protected roles={['ADMINISTRATOR']}>
                <Analytics />
              </Protected>
            }
          />
          <Route
            path="/recurrence-analytics"
            element={
              <Protected roles={['ADMINISTRATOR']}>
                <Analytics recurrence />
              </Protected>
            }
          />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route
          path="*"
          element={
            <main className="min-h-dvh flex flex-col items-center justify-center gap-4">
              <h1 className="font-bold text-2xl">Page not found</h1>
              <Button asChild>
                <Link to="/">Return home</Link>
              </Button>
            </main>
          }
        />
      </Routes>
    </Suspense>
  )
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={client}>
        <ThemeProvider>
          <LanguageProvider>
            <ToastProvider>
              <BrowserRouter>
                <App />
              </BrowserRouter>
            </ToastProvider>
          </LanguageProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </MotionConfig>
  </StrictMode>,
)
