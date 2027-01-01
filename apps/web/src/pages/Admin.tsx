import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { roleNames, type User, type Contractor } from '@roadwatch/contracts'
import { api, useAction, useSession } from '@/lib/session'
import { Heading, Failure, Loading } from '@/components/Common'
import { Button } from '@/components/ui/button'
import { ErrorText, Field, Submit } from '@/components/Forms'
import { useCases } from './Cases'

function Account({ item, self }: { item: User; self: boolean }) {
  const edit = useAction((change: object) => api('/admin/users/' + item.id, 'PATCH', change))
  const [role, setRole] = useState(item.role)
  return (
    <div className="py-4 grid gap-3">
      <div className="flex items-center flex-wrap gap-4 justify-between">
        <div className="min-w-0">
          <h4 className="font-semibold text-sm">
            {item.name}
            {self ? ' (you)' : ''} · {item.active ? 'Active' : 'Disabled'}
          </h4>
          <p className="text-muted mt-1 text-sm">
            {item.email}
            {item.origin === 'seeded' ? ' · Demo seed' : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          {self || item.origin === 'seeded' ? (
            <span className="tag">{roleNames[item.role]}</span>
          ) : (
            <>
              <select
                className="control !w-auto"
                aria-label={'Role for ' + item.name}
                value={role}
                onChange={(e) => setRole(e.target.value as User['role'])}
              >
                {Object.entries(roleNames).filter(([id]) => id !== 'CONTRACTOR').map(([id, label]) => (
                  <option value={id} key={id}>
                    {label}
                  </option>
                ))}
              </select>
              {item.role !== role && (
                <Button size="sm" disabled={edit.isPending} onClick={() => edit.mutate({ role })}>
                  Save role
                </Button>
              )}
            </>
          )}
          {!self && (
            <Button
              size="sm"
              variant="outline"
              disabled={edit.isPending}
              onClick={() => edit.mutate({ active: !item.active })}
            >
              {item.active ? 'Disable' : 'Enable'}
            </Button>
          )}
        </div>
      </div>
      <ErrorText error={edit.error} />
    </div>
  )
}
function Contractors({ items }: { items: Contractor[] }) {
  const add = useAction((data: FormData) =>
    api('/admin/contractors', 'POST', Object.fromEntries(data)),
  )
  const change = useAction((item: Contractor) =>
    api('/admin/contractors/' + item.id, 'PATCH', { active: !item.active }),
  )
  return (
    <div className="space-y-5">
      <form
        className="grid gap-4 p-4 rounded-xl bg-surface"
        onSubmit={(e) => {
          e.preventDefault()
          const form = e.currentTarget
          add.mutate(new FormData(form), { onSuccess: () => form.reset() })
        }}
      >
        <div className="form-grid">
          <Field label="Contractor name">
            <input name="name" required minLength={2} maxLength={100} />
          </Field>
          <Field label="City">
            <input name="city" required minLength={2} maxLength={100} />
          </Field>
        </div>
        <ErrorText error={add.error} />
        <div>
          <Submit busy={add.isPending}>Add contractor</Submit>
        </div>
      </form>
      <ErrorText error={change.error} />
      {items.map((c) => (
        <div className="flex justify-between gap-3 flex-wrap items-center text-sm" key={c.id}>
          <div>
            <h4 className="font-semibold">{c.name}</h4>
            <p className="text-muted mt-1">
              {c.city} · {c.active ? 'Active' : 'Inactive'}
              {c.origin === 'seeded' ? ' · Demo seed' : ''}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={change.isPending}
            onClick={() => change.mutate(c)}
          >
            {c.active ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      ))}
    </div>
  )
}
export default function Admin() {
  const user = useSession().data!
  const [firms, setFirms] = useState(false)
  const accounts = useQuery({
    queryKey: ['users', user.id],
    queryFn: () => api<User[]>('/admin/users'),
  })
  const work = useCases(user.id)
  return (
    <>
      <Heading
        title="Admin Panel"
        description="Manage account access, contractor availability and complaint assignments."
      >
        <Button asChild>
          <Link to="/my-reports">All complaints</Link>
        </Button>
      </Heading>
      <section className="panel p-5 sm:p-6">
        <div className="flex gap-2 flex-wrap mb-5">
          {['Users', 'Contractors'].map((label, i) => (
            <Button
              key={label}
              size="sm"
              aria-pressed={firms === !!i}
              variant={firms === !!i ? 'default' : 'ghost'}
              onClick={() => setFirms(!!i)}
            >
              {label}
            </Button>
          ))}
        </div>
        {firms ? (
          work.isPending ? (
            <Loading />
          ) : work.isError ? (
            <Failure retry={work.refetch} />
          ) : (
            <Contractors items={work.data.contractors} />
          )
        ) : accounts.isPending ? (
          <Loading />
        ) : accounts.isError ? (
          <Failure retry={accounts.refetch} />
        ) : (
          <>
            <p className="text-muted text-sm">
              Changing access signs the user out of all sessions. Your own access and seeded roles
              are protected.
            </p>
            <div className="divide-y divide-line">
              {accounts.data.map((item) => (
                <Account key={item.id} self={item.id === user.id} item={item} />
              ))}
            </div>
          </>
        )}
      </section>
    </>
  )
}
