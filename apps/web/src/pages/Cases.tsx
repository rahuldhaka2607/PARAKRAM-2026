import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ChevronDown, ClipboardList, History, Camera, ImageOff } from 'lucide-react'
import {
  roleNames,
  workLabels,
  type CaseRecord,
  type WorkData,
  type User,
} from '@roadwatch/contracts'
import { api, useSession, useAction } from '@/lib/session'
import { workTitle } from '@/lib/navigation'
import { dateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Empty, Failure, Heading, Loading } from '@/components/Common'
import { ErrorText, Field, Submit } from '@/components/Forms'

export const useCases = (id?: string) =>
  useQuery({
    queryKey: ['cases', id],
    enabled: !!id,
    queryFn: () => api<WorkData>('/cases'),
    refetchInterval: 30000,
  })
function Action({
  id,
  label,
  children,
  base,
  upload = false,
}: {
  id: string
  label: string
  children: ReactNode
  base: Record<string, string>
  upload?: boolean
}) {
  const mutation = useAction(async (form: FormData) => {
    if (upload) {
      const evidence = new FormData()
      evidence.append('photo', form.get('photo') as File)
      evidence.append('details', JSON.stringify({ notes: form.get('notes') }))
      return api('/cases/' + id + '/repairs', 'POST', evidence)
    }
    if (form.has('scheduledAt')) {
      const instant = new Date(form.get('scheduledAt') + '+05:30')
      if (!(instant.getTime() > Date.now()))
        throw new Error('Select a future date and time in IST.')
      form.set('scheduledAt', instant.toISOString())
    }
    return api('/cases/' + id + '/actions', 'POST', { ...base, ...Object.fromEntries(form) })
  })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const form = e.currentTarget
        mutation.mutate(new FormData(form), { onSuccess: () => form.reset() })
      }}
      className="grid gap-3 p-4 rounded-xl bg-surface border border-line"
    >
      {children}
      <ErrorText error={mutation.error} />
      <div className="flex flex-wrap items-center gap-3">
        <Submit busy={mutation.isPending}>{label}</Submit>
        {mutation.isSuccess && (
          <span className="text-link text-sm" role="status">
            Saved
          </span>
        )}
      </div>
    </form>
  )
}
function Evidence({
  images,
  alt,
  illustration,
}: {
  images: { id: string }[]
  alt: string
  illustration: boolean
}) {
  const [failed, setFailed] = useState(false)
  if (!images.length || failed)
    return (
      <span className="text-muted text-xs flex gap-1 items-center">
        <ImageOff size={15} />
        Photo unavailable
      </span>
    )
  return (
    <a
      href={'/api/images/' + images[0].id}
      target="_blank"
      rel="noopener noreferrer"
      className="block shrink-0 text-xs text-link font-medium"
    >
      <img
        alt={alt}
        onError={() => setFailed(true)}
        className="rounded-lg border border-line w-28 h-24 bg-white object-contain mb-1"
        src={'/api/images/' + images[0].id}
      />
      {illustration ? 'Demo illustration' : 'Open photo ↗'}
    </a>
  )
}
function Detail({ item, user, data }: { item: CaseRecord; user: User; data: WorkData }) {
  const { role } = user
  const officer = role === 'MUNICIPAL_OFFICER'
  const canChange = officer && ['OPEN', 'ASSIGNED', 'REWORK'].includes(item.status)
  const seeded = item.origin === 'seeded'
  return (
    <div className="border-t border-line p-4 sm:p-6 grid gap-5 text-sm">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="font-semibold">{item.site.landmark || item.site.road}</h3>
          <p className="text-muted mt-1">
            {item.site.latitude.toFixed(5)}, {item.site.longitude.toFixed(5)}
          </p>
        </div>
        <Link
          to={'/road-history?site=' + item.site.id}
          className="flex gap-1 items-center text-link font-medium"
        >
          <History size={16} />
          Road history
        </Link>
      </div>
      {item.reports.map((r) => (
        <div key={r.id} className="flex flex-wrap gap-4">
          <Evidence images={r.images} alt="Reported road condition" illustration={seeded} />
          <div className="flex-1 min-w-44">
            <h4 className="font-semibold mb-1">Complaint · {r.id.slice(-8).toUpperCase()}</h4>
            <p>{r.description}</p>
            <p className="text-muted mt-2 text-xs">{dateTime(r.observedAt)}</p>
          </div>
        </div>
      ))}
      <div className="form-grid">
        <div>
          <p className="text-muted text-xs mb-1">Municipal officer</p>
          {item.officer?.name || 'Awaiting assignment'}
        </div>
        <div>
          <p className="text-muted text-xs mb-1">Contractor</p>
          {item.contractor?.name || 'Not assigned'}
        </div>
      </div>
      {item.inspections.map((ins) => (
        <section className="grid gap-2 border-t border-line pt-4" key={ins.id}>
          <h4 className="font-semibold">Inspection · {ins.inspector.name}</h4>
          <p className="text-muted">Scheduled for {dateTime(ins.scheduledAt)}</p>
          {ins.inspectedAt ? (
            <p>
              {dateTime(ins.inspectedAt)} · {ins.findings}
            </p>
          ) : (
            ins.inspector.id === user.id &&
            role === 'INSPECTOR' && (
              <Action
                id={item.id}
                label="Record inspection"
                base={{ action: 'inspect', inspectionId: ins.id }}
              >
                <Field label="Follow-up findings">
                  <textarea name="findings" required minLength={3} maxLength={1000} />
                </Field>
              </Action>
            )
          )}
        </section>
      ))}
      {item.repairs.map((r) => {
        const citizen = role === 'CITIZEN'
        const canReview =
          (role === 'INSPECTOR' && r.status === 'SUBMITTED') ||
          (citizen &&
            r.status === 'APPROVED' &&
            !r.verifications.some((v) => v.reviewerId === user.id))
        return (
          <section key={r.id} className="border-t border-line pt-4 grid gap-4">
            <div className="flex gap-4 flex-wrap">
              <Evidence
                images={r.images}
                alt="Repair completion evidence"
                illustration={r.origin === 'seeded'}
              />
              <div className="flex-1 min-w-44">
                <h4 className="font-semibold">Repair · {r.status.toLowerCase()}</h4>
                <p className="text-muted mt-1">
                  {r.contractor?.name} · {dateTime(r.completedAt)}
                </p>
                <p className="mt-2">{r.notes}</p>
              </div>
            </div>
            {r.verifications.map((v) => (
              <p key={v.reviewerId} className="border-l-2 border-blue-400 pl-3">
                <b>
                  {roleNames[v.role]} · {v.decision === 'APPROVE' ? 'Approved' : 'Rejected'}
                </b>{' '}
                · {dateTime(v.createdAt)}
                <br />
                {v.notes}
              </p>
            ))}
            {canReview && (
              <Action
                id={item.id}
                base={{ action: 'verify', repairId: r.id }}
                label={citizen ? 'Send verification' : 'Save decision'}
              >
                <Field
                  label={citizen ? 'Does the repair match what you see?' : 'Review repair evidence'}
                >
                  <select name="decision" required defaultValue="">
                    <option value="">Choose a decision</option>
                    <option value="APPROVE">{citizen ? 'Yes, repair confirmed' : 'Approve'}</option>
                    <option value="REJECT">
                      {citizen ? 'No, damage remains' : 'Reject and request rework'}
                    </option>
                  </select>
                </Field>
                <Field label="Review notes">
                  <textarea required name="notes" minLength={3} maxLength={1000} />
                </Field>
              </Action>
            )}
          </section>
        )
      })}
      {role === 'ADMINISTRATOR' && (
        <Action id={item.id} base={{ action: 'officer' }} label="Assign officer">
          <Field label="Municipal officer">
            <select name="officerId" required defaultValue="">
              <option value="">Select officer</option>
              {data.officers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </Field>
        </Action>
      )}
      {canChange && (
        <Action id={item.id} label="Assign contractor" base={{ action: 'contractor' }}>
          <Field label="Contractor">
            <select required name="contractorId" defaultValue="">
              <option value="">Choose an active contractor</option>
              {data.contractors.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name} · {c.city}
                </option>
              ))}
            </select>
          </Field>
        </Action>
      )}
      {officer && (
        <Action id={item.id} base={{ action: 'schedule' }} label="Schedule inspection">
          <div className="form-grid">
            <Field label="Inspector">
              <select required name="inspectorId" defaultValue="">
                <option value="">Choose an inspector</option>
                {data.inspectors.map((i) => (
                  <option value={i.id} key={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Inspection time (IST)">
              <input required type="datetime-local" name="scheduledAt" />
            </Field>
          </div>
        </Action>
      )}
      {canChange && item.contractor?.active && (
        <Action id={item.id} base={{}} label="Submit repair evidence" upload>
          <Field label="Repair completion photo" hint="One JPG, PNG or WebP up to 5 MB.">
            <input required type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
          </Field>
          <Field label="Completion notes">
            <textarea name="notes" required minLength={3} maxLength={1000} />
          </Field>
        </Action>
      )}
    </div>
  )
}
export default function Cases({ verification = false }: { verification?: boolean }) {
  const user = useSession().data!
  const { data, isPending, isError, refetch } = useCases(user.id)
  const [filter, setFilter] = useState('')
  const [open, setOpen] = useState<string>()
  const verifyCitizen = user.role === 'CITIZEN'
  const items = (data?.cases ?? []).filter(
    (item) =>
      !verification ||
      item.repairs.some((r) =>
        verifyCitizen ? r.status === 'APPROVED' : r.status === 'SUBMITTED',
      ),
  )
  const filtered = items.filter((item) => !filter || item.status === filter)
  return (
    <>
      <Heading
        title={verification ? 'Repair Verification' : workTitle(user.role)}
        description={
          verification
            ? verifyCitizen
              ? 'Check approved repairs on your complaints. Your feedback is recorded separately.'
              : 'Compare photos before approving a claim or requesting rework.'
            : 'Open a complaint to see its evidence, assignments and progress.'
        }
      >
        {verifyCitizen && (
          <Button asChild>
            <Link to="/report-damage">
              <Camera />
              Report Damage
            </Link>
          </Button>
        )}
      </Heading>
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : (
        <section className="panel">
          <div className="panel-head flex-wrap">
            <h3>
              {filtered.length} {filtered.length === 1 ? 'complaint' : 'complaints'}
            </h3>
            {!verification && (
              <select
                className="control !w-auto"
                value={filter}
                aria-label="Filter complaints"
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">All statuses</option>
                {Object.entries(workLabels).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value}
                  </option>
                ))}
              </select>
            )}
          </div>
          {!filtered.length ? (
            <Empty
              icon={<ClipboardList size={32} />}
              title={verification ? 'No repairs to verify' : 'No matching complaints'}
              description={
                verification
                  ? 'Eligible repairs will appear here after submission or review.'
                  : 'Your list will update as new reports are received.'
              }
            />
          ) : (
            filtered.map((item) => (
              <article key={item.id} className="border-t border-line">
                <button
                  className="w-full text-left p-4 sm:p-5 flex gap-3 items-center hover:bg-soft"
                  onClick={() => setOpen(open === item.id ? undefined : item.id)}
                  aria-expanded={open === item.id}
                >
                  <div className="flex-1 flex items-center gap-3 justify-between flex-wrap">
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-semibold">
                        {item.site.road}, {item.site.city}
                      </h3>
                      <p className="text-muted mt-1.5 text-[13px]">
                        {item.category} · {dateTime(item.createdAt)}
                        {item.origin === 'seeded' ? ' · Demo seed' : ''}
                      </p>
                    </div>
                    <span
                      className={
                        'tag ' +
                        (item.status === 'REPAIRED'
                          ? '!bg-green-50 !text-green-800'
                          : item.status === 'REWORK'
                            ? '!bg-orange-50 !text-orange-800'
                            : '')
                      }
                    >
                      {workLabels[item.status]}
                    </span>
                  </div>
                  <ChevronDown
                    size={18}
                    className={
                      'shrink-0 text-muted transition ' + (item.id === open ? 'rotate-180' : '')
                    }
                  />
                </button>
                {item.id === open && <Detail item={item} user={user} data={data} />}
              </article>
            ))
          )}
        </section>
      )}
    </>
  )
}
