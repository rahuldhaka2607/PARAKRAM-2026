import { useQueryClient, useMutation } from '@tanstack/react-query'
import { type User, roleNames } from '@roadwatch/contracts'
import { api, useLogout } from '@/lib/session'
import { Field, ErrorText, Submit } from '@/components/Forms'
import { Button } from '@/components/ui/button'
export function Profile({ user }: { user: User }) {
  const cache = useQueryClient()
  const logout = useLogout()
  const edit = useMutation({
    mutationFn: (form: FormData) =>
      api<{ user: User }>('/auth/profile', 'PATCH', Object.fromEntries(form)),
    onSuccess: (r) => {
      cache.setQueryData(['session'], r.user)
      void cache.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'session' })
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
        <span className="tag sm:ml-auto">{roleNames[user.role]}</span>
      </div>
      <div className="form-grid">
        <Field label="Full name">
          <input required name="name" minLength={2} maxLength={100} defaultValue={user.name} />
        </Field>
        <Field label="City">
          <input
            name="city"
            placeholder="Your city"
            maxLength={100}
            defaultValue={user.city ?? ''}
          />
        </Field>
      </div>
      <ErrorText error={edit.error || logout.error} />
      {edit.isSuccess && (
        <p role="status" className="text-sm text-link">
          Profile saved.
        </p>
      )}
      <div className="flex gap-3 flex-wrap">
        <Submit busy={edit.isPending}>Save changes</Submit>
        <Button
          type="button"
          variant="outline"
          disabled={logout.isPending}
          onClick={() => logout.mutate()}
        >
          Log out
        </Button>
      </div>
    </form>
  )
}
