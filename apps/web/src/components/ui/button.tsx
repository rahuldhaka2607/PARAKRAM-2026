import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const variants = cva(
  'inline-flex items-center justify-center shrink-0 gap-2 whitespace-nowrap rounded-[10px] font-semibold text-sm transition duration-150 disabled:opacity-55 disabled:cursor-not-allowed [&_svg]:shrink-0 [&_svg]:size-[18px] enabled:active:scale-[.98]',
  {
    variants: {
      variant: {
        default: 'bg-primary text-white shadow-[0_3px_7px_#2563eb22] hover:bg-blue-700',
        outline:
          'bg-card border border-line text-ink shadow-xs hover:bg-soft hover:border-blue-400',
        ghost: 'text-muted hover:bg-soft hover:text-ink',
      },
      size: {
        default: 'h-11 px-5',
        sm: 'h-10 px-4',
        lg: 'h-[54px] px-6 text-base gap-2.5 [&_svg]:size-5',
        icon: 'size-10',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof variants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp data-slot="button" className={cn(variants({ variant, size, className }))} {...props} />
  )
}
