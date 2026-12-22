import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react'

export type ToastTone = 'success' | 'info' | 'warning' | 'error'

type ToastItem = {
  id: string
  title: string
  description?: string
  tone: ToastTone
}

type ToastContextValue = {
  toast: (title: string, opts?: { description?: string; tone?: ToastTone; durationMs?: number }) => void
}

const ToastContext = createContext<ToastContextValue>({
  toast: () => {},
})

export const useToast = () => useContext(ToastContext)

const toneStyles: Record<ToastTone, { box: string; icon: typeof Info; iconColor: string }> = {
  success: {
    box: 'border-green-300 bg-card text-ink dark:border-green-800',
    icon: CheckCircle2,
    iconColor: 'text-success',
  },
  info: {
    box: 'border-blue-300 bg-card text-ink dark:border-blue-800',
    icon: Info,
    iconColor: 'text-primary',
  },
  warning: {
    box: 'border-amber-300 bg-card text-ink dark:border-amber-800',
    icon: AlertTriangle,
    iconColor: 'text-warning',
  },
  error: {
    box: 'border-red-300 bg-card text-ink dark:border-red-800',
    icon: ShieldAlert,
    iconColor: 'text-critical',
  },
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback(
    (title: string, opts?: { description?: string; tone?: ToastTone; durationMs?: number }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const tone = opts?.tone ?? 'info'
      setItems((prev) => [...prev.slice(-3), { id, title, description: opts?.description, tone }])
      window.setTimeout(() => dismiss(id), opts?.durationMs ?? 3600)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        aria-label="Status notifications"
        className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[360px] z-[1300] flex flex-col gap-2 pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {items.map((item) => {
            const meta = toneStyles[item.tone]
            const Icon = meta.icon
            return (
              <motion.div
                key={item.id}
                role="status"
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.16 }}
                className={`pointer-events-auto rounded-xl border p-3.5 shadow-lg flex items-start gap-2.5 text-sm ${meta.box}`}
              >
                <Icon size={18} className={`shrink-0 mt-0.5 ${meta.iconColor}`} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{item.title}</p>
                  {item.description && (
                    <p className="text-xs text-muted mt-0.5 leading-relaxed">{item.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => dismiss(item.id)}
                  className="text-muted hover:text-ink rounded p-0.5 shrink-0"
                >
                  <X size={15} />
                </button>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}
