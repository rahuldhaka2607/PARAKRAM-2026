import type { ReactNode } from 'react'
import { LoaderCircle, CloudOff, RefreshCw } from 'lucide-react'
import { Button } from './ui/button'
import { motion } from 'framer-motion'

export function Heading({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children?: ReactNode
}) {
  return (
    <div className="mb-1 sm:mb-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
      <div>
        <h2 className="text-[28px] sm:text-[32px] font-bold tracking-[-.035em] leading-tight wrap-anywhere">
          {title}
        </h2>
        <p className="mt-1.5 text-muted text-sm leading-relaxed">{description}</p>
      </div>
      {children}
    </div>
  )
}
export function Empty({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode
  title: string
  description: string
  children?: ReactNode
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18 }}
      className="flex flex-col text-center items-center justify-center p-6 py-9 flex-1"
    >
      <div className="mb-4 text-link">{icon}</div>
      <h3 className="font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 text-sm text-muted leading-relaxed max-w-sm text-pretty">{description}</p>
      {children && <div className="mt-5">{children}</div>}
    </motion.div>
  )
}
export function SkeletonBox({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={'rw-skeleton ' + className} />
}
export function DashboardSkeleton() {
  return (
    <div className="grid gap-5" aria-hidden="true">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="panel p-5 grid gap-3">
            <SkeletonBox className="h-3.5 w-2/3" />
            <SkeletonBox className="h-8 w-16" />
            <SkeletonBox className="h-3 w-1/2" />
          </div>
        ))}
      </div>
      <div className="grid xl:grid-cols-[1.35fr_1fr] gap-5">
        <div className="panel p-5 grid gap-3">
          <SkeletonBox className="h-5 w-48" />
          <SkeletonBox className="h-[320px] w-full" />
        </div>
        <div className="panel p-5 grid gap-3">
          <SkeletonBox className="h-5 w-40" />
          {[0, 1, 2, 3].map((i) => (
            <SkeletonBox key={i} className="h-14 w-full" />
          ))}
        </div>
      </div>
    </div>
  )
}
export function HistorySkeleton() {
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(320px,380px)_1fr]" aria-hidden="true">
      <div className="panel p-5 grid gap-4">
        <SkeletonBox className="h-10 w-full" />
        <SkeletonBox className="h-24 w-full" />
        <SkeletonBox className="h-44 w-full" />
      </div>
      <div className="panel p-5 grid gap-4">
        <SkeletonBox className="h-8 w-64" />
        {[0, 1, 2].map((i) => (
          <SkeletonBox key={i} className="h-24 w-full" />
        ))}
      </div>
    </div>
  )
}
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="grid gap-3" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="panel p-4 grid gap-2.5">
          <SkeletonBox className="h-4 w-1/3" />
          <SkeletonBox className="h-3 w-2/3" />
        </div>
      ))}
    </div>
  )
}
export function Loading() {
  return (
    <div className="grid gap-4 py-4" role="status">
      <div className="flex gap-2 items-center justify-center text-sm text-muted">
        <LoaderCircle size={18} className="animate-spin text-primary" />
        <span>
          {typeof document !== 'undefined' && document.documentElement.lang === 'hi'
            ? 'लोड हो रहा है…'
            : 'Loading…'}
        </span>
      </div>
      <ListSkeleton rows={2} />
    </div>
  )
}
export function Failure({ retry }: { retry: () => void }) {
  const hi = typeof document !== 'undefined' && document.documentElement.lang === 'hi'
  return (
    <div className="panel" role="alert">
      <Empty
        icon={<CloudOff />}
        title={hi ? 'सड़क रिकॉर्ड लोड नहीं हो सके' : 'Couldn’t load road records'}
        description={hi ? 'अपना कनेक्शन जांचें और पुनः प्रयास करें।' : 'Check your connection and try again.'}
      >
        <Button size="sm" onClick={() => retry()}>
          <RefreshCw />
          {hi ? 'पुनः प्रयास करें' : 'Retry'}
        </Button>
      </Empty>
    </div>
  )
}
