import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, ArrowUpRight, MapPin } from 'lucide-react'
import { registerSchema, loginSchema, type User } from '@roadwatch/contracts'
import { Brand } from '@/components/Brand'
import { Button } from '@/components/ui/button'
import { Field, Password, ErrorText } from '@/components/Forms'
import { useSession, api, setAccount } from '@/lib/session'
import { useHealth } from '@/lib/queries'
import { pages } from '@/lib/navigation'

export default function Auth({ register = false }: { register?: boolean }) {
  const { data: current } = useSession()
  const { data: health } = useHealth()
  const demo = health?.dataset === 'demo'
  const nav = useNavigate()
  const location = useLocation()
  const from = pages.find((p) => p.path === location.state?.from)?.path ?? '/dashboard'
  const client = useQueryClient()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const enter = useMutation({
    mutationFn: (fields: object) =>
      api<{ user: User }>('/auth/' + (register ? 'register' : 'login'), 'POST', fields),
    onSuccess: ({ user }) => {
      setAccount(client, user)
      nav(from, { replace: true })
    },
  })
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    const form = Object.fromEntries(new FormData(e.currentTarget))
    if (register && form.confirm !== form.password) {
      setError('Passwords do not match.')
      return
    }
    delete form.confirm
    const result = (register ? registerSchema : loginSchema).safeParse(form)
    if (!result.success) {
      setError(result.error.issues[0].message)
      return
    }
    enter.mutate(result.data)
  }
  if (current) return <Navigate replace to={from} />
  return (
    <main className="auth-screen">
      <section className="auth-content">
        <Brand />
        <div className="auth-main">
          {demo && <div className="demo-chip">Development demo · Synthetic records</div>}
          <h1>{register ? 'Create your account' : 'Welcome back'}</h1>
          <p className="text-muted text-[15px] mt-2 leading-relaxed">
            {register
              ? 'Register as a citizen to report road damage and follow each repair.'
              : 'Log in to track complaints and road repairs.'}
          </p>
          <form
            onSubmit={submit}
            className="grid gap-4 mt-6"
            onChange={() => {
              if (enter.isError) enter.reset()
              setError('')
            }}
          >
            {register && (
              <Field label="Full name">
                <input
                  name="name"
                  autoComplete="name"
                  minLength={2}
                  maxLength={100}
                  required
                  placeholder="Your full name"
                />
              </Field>
            )}
            <Field label="Email address">
              <input
                type="email"
                maxLength={254}
                name="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>
            <Password register={register} />
            {register && (
              <Field label="Confirm password">
                <input
                  type="password"
                  required
                  name="confirm"
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                />
              </Field>
            )}
            <ErrorText error={error || enter.error} />
            <Button
              className="w-full h-12 text-[15px] mt-1"
              disabled={enter.isPending}
              type="submit"
            >
              {enter.isPending ? 'Please wait…' : register ? 'Create account' : 'Log in'}
              <ArrowRight />
            </Button>
          </form>
          <p className="text-sm text-muted mt-5 text-center">
            {register ? 'Already registered?' : 'New to RoadWatch AI?'}{' '}
            <Link
              to={register ? '/login' : '/register'}
              state={{ from }}
              className="text-link font-semibold"
            >
              {register ? 'Log in' : 'Create account'}
            </Link>
          </p>
          {demo && !register && (
            <div className="mt-6 pt-4 border-t border-line">
              <Field
                label="Use a demo email"
                hint="Enter the development password set on this computer."
              >
                <select
                  value={
                    ['citizen', 'officer', 'inspector', 'admin']
                      .map((s) => s + '@roadwatch.test')
                      .includes(email)
                      ? email
                      : ''
                  }
                  onChange={(e) => {
                    setEmail(e.target.value)
                    enter.reset()
                  }}
                >
                  <option value="">Select a role</option>
                  {['Citizen', 'Municipal Officer', 'Inspector', 'Administrator'].map((r, i) => (
                    <option
                      key={r}
                      value={['citizen', 'officer', 'inspector', 'admin'][i] + '@roadwatch.test'}
                    >
                      {r}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          )}
        </div>
        <Link
          to="/dashboard"
          className="flex items-center gap-2 text-sm font-medium text-muted hover:text-link"
        >
          Continue as guest
          <ArrowUpRight size={16} />
        </Link>
      </section>
      <div className="auth-art">
        <div>
          <span className="flex gap-2 items-center font-semibold text-sm">
            <MapPin size={17} /> RoadWatch AI
          </span>
          <p>
            Every Repair
            <br />
            Has a History.
          </p>
        </div>
      </div>
    </main>
  )
}
