import { useState, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Button } from './ui/button'
export function Field({
  label,
  children,
  hint,
}: {
  label: string
  children: ReactNode
  hint?: string
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}
export function Password({ register }: { register: boolean }) {
  const [show, setShow] = useState(false)
  return (
    <div className="field">
      <label htmlFor="password">Password</label>
      <div className="relative">
        <input
          type={show ? 'text' : 'password'}
          id="password"
          required
          name="password"
          minLength={register ? 10 : 1}
          maxLength={72}
          autoComplete={register ? 'new-password' : 'current-password'}
          placeholder={register ? 'At least 10 characters' : 'Enter your password'}
          style={{ paddingRight: 46 }}
        />
        <button
          type="button"
          className="absolute right-1 inset-y-1 w-10 grid place-items-center text-muted hover:text-link"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  )
}
export function ErrorText({ error }: { error?: Error | null | string }) {
  return error ? (
    <p
      className="text-sm font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 rounded-lg p-3"
      role="alert"
    >
      {typeof error === 'string' ? error : error.message}
    </p>
  ) : null
}
export function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <Button type="submit" disabled={busy}>
      {busy ? 'Saving…' : children}
    </Button>
  )
}
