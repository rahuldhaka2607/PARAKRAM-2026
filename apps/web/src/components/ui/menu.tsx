import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function Menu({
  trigger,
  title,
  children,
}: {
  trigger: ReactNode
  title: string
  children: ReactNode
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          sideOffset={10}
          align="end"
          collisionPadding={12}
          className="z-[1050] w-64 rounded-xl bg-card shadow-xl border border-line p-1.5 rw-pop"
        >
          <DropdownMenu.Label className="font-semibold text-sm px-3 py-2">
            {title}
          </DropdownMenu.Label>
          <DropdownMenu.Separator className="bg-line h-px my-1" />
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
export function MenuLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <DropdownMenu.Item asChild>
      <Link
        to={to}
        className="flex items-center gap-3 p-3 text-sm rounded-lg data-[highlighted]:bg-soft outline-none"
      >
        {children}
      </Link>
    </DropdownMenu.Item>
  )
}

export function MenuAction({
  children,
  disabled,
  run,
}: {
  children: ReactNode
  disabled: boolean
  run: () => void
}) {
  return (
    <DropdownMenu.Item
      disabled={disabled}
      onSelect={(event) => {
        event.preventDefault()
        run()
      }}
      className="p-3 rounded-lg cursor-pointer data-[highlighted]:bg-soft outline-none text-link text-sm font-semibold data-[disabled]:opacity-60"
    >
      {children}
    </DropdownMenu.Item>
  )
}
