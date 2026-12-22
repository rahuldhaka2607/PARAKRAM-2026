import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from './button'
import { cn } from '@/lib/utils'

export function Overlay({
  open,
  onChange,
  title,
  children,
  drawer = false,
}: {
  open: boolean
  onChange: (open: boolean) => void
  title: string
  children: ReactNode
  drawer?: boolean
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px] z-[1100] transition-opacity duration-150" />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn(
            'fixed z-[1101] shadow-2xl border border-line/60 rw-pop',
            drawer
              ? 'inset-y-0 left-0 w-[min(88vw,300px)] bg-sidebar text-white border-0'
              : 'top-[13vh] left-1/2 -translate-x-1/2 rounded-2xl w-[min(92%,540px)] bg-card max-h-[78dvh] overflow-auto p-4',
          )}
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          <Dialog.Close asChild>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Close"
              className={cn(
                'absolute right-3 top-3 z-10',
                drawer && 'text-white hover:bg-white/10 hover:text-white',
              )}
            >
              <X />
            </Button>
          </Dialog.Close>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
