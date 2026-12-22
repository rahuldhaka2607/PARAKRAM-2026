import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  categories,
  severities,
  severityLabels,
  type NearbyResponse,
  type Severity,
  type Site,
} from '@roadwatch/contracts'
import { Link, useSearchParams } from 'react-router-dom'
import { MapPin, LocateFixed, CheckCircle2, AlertTriangle, ThumbsUp, PlusCircle, Split } from 'lucide-react'
import { Heading, Failure, Loading, Empty } from '@/components/Common'
import { Button } from '@/components/ui/button'
import { Field, ErrorText, Submit } from '@/components/Forms'
import { api, useAction } from '@/lib/session'
import { useSites } from '@/lib/queries'
import { dateTime } from '@/lib/utils'
import { Scene } from '@/components/Brand'

function metres(lat: number, lon: number, s: Site) {
  const radians = Math.PI / 180
  const a =
    Math.sin(((s.latitude - lat) * radians) / 2) ** 2 +
    Math.cos(lat * radians) *
      Math.cos(s.latitude * radians) *
      Math.sin(((s.longitude - lon) * radians) / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, a)))
}

export default function Report() {
  const [searchParams] = useSearchParams()
  const { data, isPending, isError, refetch } = useSites()
  const [id, setId] = useState(() => searchParams.get('site') ?? '')
  const [cityName, setCityName] = useState('')
  const [roadName, setRoadName] = useState('')
  const [direction, setDirection] = useState('')
  const [category, setCategory] = useState<string>(categories[0])
  const [severity, setSeverity] = useState<Severity>('MEDIUM')
  const [lat, setLat] = useState(() => searchParams.get('lat') ?? '')
  const [lon, setLon] = useState(() => searchParams.get('lon') ?? '')
  const [accuracy, setAccuracy] = useState('')
  const [locating, setLocating] = useState(false)
  const [gps, setGps] = useState('')
  const [submissionMode, setSubmissionMode] = useState<'new' | 'additional' | 'distinct'>('new')
  const [targetDefectId, setTargetDefectId] = useState<string | undefined>()
  const [requestId] = useState(() => crypto.randomUUID())

  const save = useAction((form: FormData) =>
    api<{ id: string; siteId: string; possibleRecurrence?: boolean }>('/reports', 'POST', form),
  )
  const support = useAction((reportId: string) =>
    api<{ id: string; siteId: string }>('/reports/' + reportId + '/support', 'POST', {}),
  )

  const sites = data?.sites ?? []
  const selected = sites.find((s) => s.id === id)
  const effectiveLat = selected ? selected.latitude : lat !== '' ? Number(lat) : Number.NaN
  const effectiveLon = selected ? selected.longitude : lon !== '' ? Number(lon) : Number.NaN
  const coordsReady =
    Number.isFinite(effectiveLat) &&
    Number.isFinite(effectiveLon) &&
    effectiveLat >= -90 &&
    effectiveLat <= 90 &&
    effectiveLon >= -180 &&
    effectiveLon <= 180

  const quickNearby =
    !id && coordsReady
      ? sites
          .map((s) => ({ ...s, m: metres(effectiveLat, effectiveLon, s) }))
          .filter((s) => s.m <= 25)
          .sort((a, b) => a.m - b.m)
      : []

  const nearbyQuery = useQuery({
    queryKey: ['nearby', effectiveLat, effectiveLon, accuracy, category, direction, roadName, id],
    enabled: coordsReady,
    queryFn: () => {
      const qs = new URLSearchParams({
        lat: String(effectiveLat),
        lon: String(effectiveLon),
        category,
      })
      if (accuracy !== '' && Number.isFinite(Number(accuracy))) qs.set('accuracy', accuracy)
      if (direction.trim()) qs.set('direction', direction.trim())
      if (roadName.trim()) qs.set('road', roadName.trim())
      if (id) qs.set('siteId', id)
      return api<NearbyResponse>('/sites/nearby?' + qs.toString())
    },
  })

  const candidates = nearbyQuery.data?.candidates ?? []
  const hasSimilarDamage = nearbyQuery.data?.hasSimilarDamage ?? false

  function locate() {
    setGps('')
    if (!navigator.geolocation) {
      setGps('Enter the coordinates manually.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6))
        setLon(pos.coords.longitude.toFixed(6))
        if (Number.isFinite(pos.coords.accuracy)) {
          setAccuracy(String(Math.round(pos.coords.accuracy)))
        }
        setLocating(false)
      },
      () => {
        setGps('Location unavailable. Enter coordinates or choose an existing road.')
        setLocating(false)
      },
      { timeout: 8000, enableHighAccuracy: true },
    )
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    const location = id
      ? { siteId: id, ...(direction.trim() ? { direction: direction.trim() } : {}) }
      : {
          road: String(fields.get('road') ?? roadName),
          city: String(fields.get('city') ?? cityName),
          landmark: String(fields.get('landmark') ?? ''),
          ...(direction.trim() ? { direction: direction.trim() } : {}),
          latitude: +lat,
          longitude: +lon,
        }
    const form = new FormData()
    form.append(
      'details',
      JSON.stringify({
        requestId,
        category: fields.get('category'),
        severity,
        description: fields.get('description'),
        ...(accuracy !== '' && Number.isFinite(Number(accuracy))
          ? { gpsAccuracy: Number(accuracy) }
          : {}),
        ...(submissionMode !== 'new' ? { submissionMode } : {}),
        ...(submissionMode === 'additional' && targetDefectId ? { targetDefectId } : {}),
        location,
      }),
    )
    form.append('photo', fields.get('photo') as File)
    save.mutate(form)
  }

  const receipt = save.data ?? support.data
  if (receipt) {
    const supported = Boolean(support.data && !save.data)
    return (
      <div className="panel py-8">
        <Empty
          title={supported ? 'Support recorded' : 'Report submitted'}
          icon={<CheckCircle2 size={38} />}
          description={
            (supported ? 'Support reference · ' : 'Complaint reference · ') +
            receipt.id.slice(-8).toUpperCase() +
            (save.data?.possibleRecurrence
              ? ' · Flagged as possible recurrence for inspector review.'
              : '')
          }
        >
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link to="/my-reports">Track complaint</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={'/road-history?site=' + receipt.siteId}>View road history</Link>
            </Button>
          </div>
        </Empty>
      </div>
    )
  }

  return (
    <>
      <Heading
        title="Report Damage"
        description="Share the exact location and a photo of the affected stretch."
      />
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : (
        <div className="grid xl:grid-cols-[1fr_300px] gap-5 items-start">
          <form className="panel grid gap-5 p-5 sm:p-7" onSubmit={submit}>
            <Field label="Road segment">
              <select
                value={id}
                onChange={(e) => {
                  setId(e.target.value)
                  if (!e.target.value && submissionMode === 'additional') {
                    setSubmissionMode('new')
                    setTargetDefectId(undefined)
                  }
                }}
              >
                <option value="">Enter a new location</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.road}, {s.city} · {s.landmark || s.latitude.toFixed(5)}
                    {s.direction ? ` (${s.direction})` : ''}
                    {s.origin === 'seeded' ? ' (Demo)' : ''}
                  </option>
                ))}
              </select>
            </Field>
            {selected && (
              <p className="flex gap-2 text-sm items-center text-muted">
                <MapPin size={16} />
                {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)} ·{' '}
                {selected.landmark || 'Recorded site'}
                {selected.direction ? ` · ${selected.direction}` : ''}
              </p>
            )}
            <fieldset disabled={!!id} hidden={!!id} className="space-y-4 min-w-0">
              <div className="form-grid">
                <Field label="City">
                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    name="city"
                    value={cityName}
                    onChange={(e) => setCityName(e.target.value)}
                    placeholder="Ghaziabad"
                  />
                </Field>
                <Field label="Road name">
                  <input
                    required
                    name="road"
                    minLength={2}
                    maxLength={100}
                    value={roadName}
                    onChange={(e) => setRoadName(e.target.value)}
                    placeholder="Link Road"
                  />
                </Field>
              </div>
              <div className="form-grid">
                <Field label="Landmark or direction">
                  <input name="landmark" maxLength={150} placeholder="Near the metro station" />
                </Field>
                <Field label="Road direction (optional)">
                  <input
                    name="direction"
                    maxLength={80}
                    value={direction}
                    onChange={(e) => setDirection(e.target.value)}
                    placeholder="Northbound / Towards Noida"
                  />
                </Field>
              </div>
              <div className="flex flex-wrap gap-3 items-center">
                <Button variant="outline" type="button" onClick={locate} disabled={locating}>
                  <LocateFixed />
                  {locating ? 'Locating…' : 'Use current location'}
                </Button>
              </div>
              <ErrorText error={gps} />
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Latitude">
                  <input
                    required
                    type="number"
                    step="any"
                    min={-90}
                    max={90}
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                    placeholder="28.6792"
                  />
                </Field>
                <Field label="Longitude">
                  <input
                    required
                    type="number"
                    step="any"
                    min={-180}
                    max={180}
                    value={lon}
                    onChange={(e) => setLon(e.target.value)}
                    placeholder="77.3843"
                  />
                </Field>
                <Field label="GPS accuracy (m)">
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    step="1"
                    value={accuracy}
                    onChange={(e) => setAccuracy(e.target.value)}
                    placeholder="Optional (e.g. 12)"
                  />
                </Field>
              </div>
            </fieldset>

            {(quickNearby.length > 0 || candidates.length > 0) && (
              <section
                aria-label="Nearby road damage check"
                className="rounded-xl border border-amber-300 bg-amber-50/75 dark:border-amber-700 dark:bg-amber-950/35 p-4 grid gap-3 text-sm"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" size={18} />
                  <div>
                    <h3 className="font-semibold">
                      {hasSimilarDamage
                        ? 'Similar road damage has already been reported nearby.'
                        : 'Matching road segments found within radius.'}
                    </h3>
                    <p className="text-muted text-xs mt-1">
                      Nearby roads within {nearbyQuery.data?.effectiveRadiusMetres ?? 25} m. Distinct nearby potholes are never merged automatically.
                    </p>
                  </div>
                </div>

                {!candidates.length &&
                  quickNearby.map((s) => (
                    <button
                      className="text-link text-left font-medium"
                      type="button"
                      key={s.id}
                      onClick={() => setId(s.id)}
                    >
                      {s.road} · {s.landmark || s.city} ({Math.round(s.m)} m)
                    </button>
                  ))}

                {candidates.map((c) => (
                  <div key={c.site.id} className="rounded-lg border border-line bg-card p-3.5 grid gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          {c.site.road}, {c.site.city} ({c.distanceMetres} m)
                        </p>
                        <p className="text-xs text-muted mt-0.5">
                          {c.matchReasons.join(' · ')}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setId(c.site.id)
                          setSubmissionMode('distinct')
                          setTargetDefectId(undefined)
                        }}
                      >
                        Use this road segment
                      </Button>
                    </div>

                    {c.directionConflict && (
                      <p className="text-xs text-amber-800 dark:text-amber-200">
                        Different road direction recorded ({c.site.direction}). Keep separate carriageways distinct unless it is the same spot.
                      </p>
                    )}

                    {c.recentApprovedRepair && (
                      <p className="text-xs rounded bg-soft p-2.5">
                        Previous approved repair on {dateTime(c.recentApprovedRepair.completedAt)} ({c.recentApprovedRepair.elapsedLabel} ago · {c.recentApprovedRepair.priorityLabel}). Reporting here will flag a possible recurrence for inspection.
                      </p>
                    )}

                    {c.unresolvedDefects.map((d) => (
                      <div key={d.defectId} className="border-t border-line pt-2.5 grid gap-2">
                        <div className="flex flex-wrap justify-between gap-2 text-xs">
                          <span className="font-medium">
                            {d.category} · Reported {dateTime(d.observedAt)} · {d.supportCount} supporter(s)
                          </span>
                          <span className="tag">{d.status}</span>
                        </div>
                        <p className="text-xs text-muted">{d.description}</p>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={d.alreadySupported || support.isPending}
                            onClick={() => support.mutate(d.reportId)}
                          >
                            <ThumbsUp />
                            {d.alreadySupported ? 'Already supported' : 'Support Existing Report'}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setId(c.site.id)
                              setSubmissionMode('additional')
                              setTargetDefectId(d.defectId)
                            }}
                          >
                            <PlusCircle />
                            Add Additional Evidence
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSubmissionMode('distinct')
                              setTargetDefectId(undefined)
                            }}
                          >
                            <Split />
                            Report Different Damage
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
                <ErrorText error={support.error} />
              </section>
            )}

            {submissionMode === 'additional' && targetDefectId && (
              <div className="rounded-lg bg-soft p-3.5 text-sm flex flex-wrap items-center justify-between gap-2">
                <span>
                  Adding additional evidence to the existing complaint (your photo and timestamp will be stored separately).
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSubmissionMode('distinct')
                    setTargetDefectId(undefined)
                  }}
                >
                  Switch to new damage
                </Button>
              </div>
            )}

            {submissionMode === 'distinct' && (
              <div className="rounded-lg border border-line bg-surface p-3.5 text-xs sm:text-sm">
                Reporting separate distinct damage — this creates an independent defect record and will not merge automatically.
              </div>
            )}

            <div className="form-grid">
              <Field label="Damage type">
                <select
                  name="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Estimated severity">
                <select
                  name="severity"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as Severity)}
                >
                  {severities.options.map((s) => (
                    <option key={s} value={s}>
                      {severityLabels[s as Severity]}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Description">
              <textarea
                name="description"
                required
                rows={3}
                minLength={10}
                maxLength={1000}
                placeholder="Describe the damage in at least 10 characters."
              />
            </Field>
            <Field label="Photo of the damage" hint="One JPG, PNG or WebP up to 5 MB.">
              <input required type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
            </Field>
            <ErrorText error={save.error} />
            <div>
              <Submit busy={save.isPending}>Submit report</Submit>
            </div>
          </form>
          <section className="panel p-6 text-sm leading-relaxed text-muted">
            <Scene index={0} />
            <h3 className="text-ink mt-4 mb-2 font-semibold text-base">Before you submit</h3>
            Take photos from a safe place. Avoid faces and number plates. When a nearby match appears,
            support the existing report, attach extra photo evidence, or explicitly report a distinct defect.
            Road names, locations and dates appear in public history.
          </section>
        </div>
      )}
    </>
  )
}
