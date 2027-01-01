import { hackathon } from '@/lib/hackathon'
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
import { LanguageSwitcher, useI18n } from '@/lib/i18n'

export default function Auth({ register = false }: { register?: boolean }) {
  const { data: current } = useSession()
  const { data: health } = useHealth()
  const demo = hackathon || health?.dataset === 'demo'
  const aliases = ['citizen', hackathon ? 'contractor' : 'officer', 'inspector', 'admin']
  const { t, lang } = useI18n()
  const nav = useNavigate()
  const location = useLocation()
  const from = pages.find((p) => p.path === location.state?.from)?.path ?? '/dashboard'
  const search = typeof location.state?.search === 'string' && location.state.search.startsWith('?')
    ? location.state.search : ''
  const destination = { pathname: from, search }
  const client = useQueryClient()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const enter = useMutation({
    mutationFn: (fields: object) =>
      api<{ user: User }>('/auth/' + (register ? 'register' : 'login'), 'POST', fields),
    onSuccess: ({ user }) => {
      setAccount(client, user)
      nav(destination, { replace: true })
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
  if (current) return <Navigate replace to={destination} />
  return (
    <main className="auth-screen">
      <section className="auth-content">
        <div className="flex items-center justify-between gap-3">
          <Brand />
          <LanguageSwitcher compact />
        </div>
        <div className="auth-main">
          {demo && <div className="demo-chip">{hackathon ? 'Hackathon Demo Data · Fictional accounts' : t('demo_banner')}</div>}
          <h1>{register ? t('auth_create_title') : t('auth_welcome_back')}</h1>
          <p className="text-muted text-[15px] mt-2 leading-relaxed">
            {register ? t('auth_register_desc') : t('auth_login_desc')}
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
              <Field label={t('full_name')}>
                <input
                  name="name"
                  autoComplete="name"
                  minLength={2}
                  maxLength={100}
                  required
                  placeholder={lang === 'hi' ? 'आपका पूरा नाम' : 'Your full name'}
                />
              </Field>
            )}
            <Field label={t('email_address')}>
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
              <Field label={t('confirm_password')}>
                <input
                  type="password"
                  required
                  name="confirm"
                  autoComplete="new-password"
                  placeholder={lang === 'hi' ? 'अपना पासवर्ड पुनः दर्ज करें' : 'Re-enter your password'}
                />
              </Field>
            )}
            <ErrorText error={error || enter.error} />
            <Button
              className="w-full h-12 text-[15px] mt-1"
              disabled={enter.isPending}
              type="submit"
            >
              {enter.isPending ? t('please_wait') : register ? t('create_account') : t('login')}
              <ArrowRight />
            </Button>
          </form>
          {!hackathon && <p className="text-sm text-muted mt-5 text-center">
            {register ? t('already_registered') : t('new_to_roadwatch')}{' '}
            <Link
              to={register ? '/login' : '/register'}
              state={{ from, search }}
              className="text-link font-semibold"
            >
              {register ? t('login') : t('create_account')}
            </Link>
          </p>}
          {demo && !register && (
            <div className="mt-6 pt-4 border-t border-line">
              <Field
                label={t('use_demo_email')}
                hint={hackathon ? 'Use your private presenter password.' :
                  lang === 'hi'
                    ? 'इस कंप्यूटर पर सेट किया गया डेवलपमेंट पासवर्ड दर्ज करें।'
                    : 'Enter the development password set on this computer.'
                }
              >
                <select
                  value={
                    aliases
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
                  {['Citizen', hackathon ? 'Contractor' : 'Municipal Officer', 'Inspector', 'Administrator'].map((r, i) => (
                    <option
                      key={r}
                      value={aliases[i] + '@roadwatch.test'}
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
          {lang === 'hi' ? 'अतिथि के रूप में जारी रखें' : 'Continue as guest'}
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
