import { useQueryClient, useMutation } from '@tanstack/react-query'
import { type User } from '@roadwatch/contracts'
import { api, useLogout } from '@/lib/session'
import { useI18n } from '@/lib/i18n'
import { Field, ErrorText, Submit } from '@/components/Forms'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/Toast'
export function Profile({ user }: { user: User }) {
  const cache = useQueryClient()
  const logout = useLogout()
  const { t, lang, roleLabel } = useI18n()
  const { toast } = useToast()
  const edit = useMutation({
    mutationFn: (form: FormData) =>
      api<{ user: User }>('/auth/profile', 'PATCH', Object.fromEntries(form)),
    onSuccess: (r) => {
      cache.setQueryData(['session'], r.user)
      void cache.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'session' })
      toast(lang === 'hi' ? 'प्रोफ़ाइल सहेजी गई।' : 'Profile changes saved', { tone: 'success' })
    },
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        edit.mutate(new FormData(e.currentTarget))
      }}
      onChange={() => edit.isSuccess && edit.reset()}
      className="panel p-5 sm:p-6 grid gap-5"
    >
      <div className="flex items-center flex-wrap gap-4">
        <span className="size-12 rounded-full bg-soft text-link font-semibold grid place-items-center text-lg">
          {user.name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h3 className="font-semibold">{user.name}</h3>
          <p className="text-sm text-muted mt-1">{user.email}</p>
        </div>
        <span className="tag sm:ml-auto">{roleLabel(user.role)}</span>
      </div>
      <div className="form-grid">
        <Field label={t('full_name')}>
          <input required name="name" minLength={2} maxLength={100} defaultValue={user.name} />
        </Field>
        <Field label={t('city')}>
          <input
            name="city"
            placeholder={lang === 'hi' ? 'आपका शहर' : 'Your city'}
            maxLength={100}
            defaultValue={user.city ?? ''}
          />
        </Field>
      </div>
      <ErrorText error={edit.error || logout.error} />
      {edit.isSuccess && (
        <p role="status" className="text-sm text-link">
          {lang === 'hi' ? 'प्रोफ़ाइल सहेजी गई।' : 'Profile saved.'}
        </p>
      )}
      <div className="flex gap-3 flex-wrap">
        <Submit busy={edit.isPending}>{lang === 'hi' ? 'परिवर्तन सहेजें' : 'Save changes'}</Submit>
        <Button
          type="button"
          variant="outline"
          disabled={logout.isPending}
          onClick={() => logout.mutate()}
        >
          {t('logout')}
        </Button>
      </div>
    </form>
  )
}
