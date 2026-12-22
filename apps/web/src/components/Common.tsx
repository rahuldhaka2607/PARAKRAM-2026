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
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 className="text-[28px] sm:text-[32px] font-bold tracking-[-.045em] leading-tight">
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
export function Loading() {
  return (
    <div className="p-10 flex gap-2 items-center justify-center text-sm text-muted" role="status">
      <LoaderCircle size={18} className="animate-spin" />
      {typeof document !== 'undefined' && document.documentElement.lang === 'hi'
        ? 'लोड हो रहा है…'
        : 'Loading…'}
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
