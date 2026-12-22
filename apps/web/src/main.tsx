import { lazy, StrictMode, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import './styles.css'
import Home from '@/pages/Home'
import Auth from '@/pages/Auth'
import { Button } from '@/components/ui/button'
import { Loading } from '@/components/Common'
import { pages } from '@/lib/navigation'
import { ThemeProvider } from '@/lib/theme'
import { ReportGuide, WaitingPage, waitingPages } from '@/pages/WorkspacePages'

const Settings = lazy(() => import('@/pages/Settings'))
const Shell = lazy(() => import('@/components/Shell'))
const Dashboard = lazy(() => import('@/pages/Dashboard'))
const MapPage = lazy(() => import('@/pages/MapPage'))
const client = new QueryClient({ defaultOptions: { queries: { staleTime: 15000, retry: 1 } } })
function App() {
  const { pathname } = useLocation()
  useEffect(() => {
    const title =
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
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Auth />} />
        <Route path="/register" element={<Auth register />} />
        <Route element={<Shell />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/live-map" element={<MapPage />} />
          <Route path="/report-damage" element={<ReportGuide />} />
          <Route path="/settings" element={<Settings />} />
          {waitingPages.map((p) => (
            <Route key={p.path} path={p.path} element={<WaitingPage page={p} />} />
          ))}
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
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </ThemeProvider>
      </QueryClientProvider>
    </MotionConfig>
  </StrictMode>,
)
