import { Link } from 'react-router-dom'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { Brand } from '@/components/Brand'
import { Button } from '@/components/ui/button'
export default function Auth({ register = false }: { register?: boolean }) {
  const title = register ? 'Create account' : 'Log in'
  return (
    <main className="min-h-dvh grid md:grid-cols-2 bg-card">
      <div className="flex flex-col p-6 sm:p-12">
        <Brand />
        <div className="my-auto mx-auto max-w-[390px] w-full py-14">
          <h1 className="text-3xl tracking-tight font-bold">{title}</h1>
          <p className="text-sm text-muted my-3">
            {register ? 'Already registered?' : 'New to RoadWatch AI?'}{' '}
            <Link to={register ? '/login' : '/register'} className="text-link font-semibold">
              {register ? 'Log in' : 'Create account'}
            </Link>
          </p>
          <div
            id="auth-info"
            className="flex items-start gap-3 bg-soft rounded-xl p-4 text-sm leading-relaxed my-6"
          >
            <LockKeyhole size={18} className="shrink-0 mt-0.5 text-link" />
            {register ? 'Registration' : 'Sign-in'} isn’t open yet. You can explore RoadWatch AI as
            a guest.
          </div>
          <fieldset disabled className="space-y-4 text-sm" aria-describedby="auth-info">
            {(register
              ? ['Full name', 'Email address', 'Password']
              : ['Email address', 'Password']
            ).map((label) => (
              <label key={label} className="font-medium block">
                {label}
                <input
                  type={
                    label === 'Password' ? 'password' : label === 'Full name' ? 'text' : 'email'
                  }
                  className="border rounded-lg mt-2 border-line bg-surface h-11 px-3 block w-full cursor-not-allowed"
                />
              </label>
            ))}
            <Button className="w-full" disabled>
              {title}
            </Button>
          </fieldset>
          <Button variant="ghost" asChild className="w-full mt-3">
            <Link to="/dashboard">
              Continue as guest
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>
      <div className="hidden md:block">
        <img alt="" src="/city.webp" className="size-full object-cover object-[62%_50%]" />
      </div>
    </main>
  )
}
