import { useState, type FormEvent } from 'react'
import { categories, type Site } from '@roadwatch/contracts'
import { Link } from 'react-router-dom'
import { MapPin, LocateFixed, CheckCircle2 } from 'lucide-react'
import { Heading, Failure, Loading, Empty } from '@/components/Common'
import { Button } from '@/components/ui/button'
import { Field, ErrorText, Submit } from '@/components/Forms'
import { api, useAction } from '@/lib/session'
import { useSites } from '@/lib/queries'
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
  const { data, isPending, isError, refetch } = useSites()
  const [id, setId] = useState('')
  const [lat, setLat] = useState('')
  const [lon, setLon] = useState('')
  const [locating, setLocating] = useState(false)
  const [gps, setGps] = useState('')
  const [requestId] = useState(() => crypto.randomUUID())
  const save = useAction((form: FormData) =>
    api<{ id: string; siteId: string }>('/reports', 'POST', form),
  )
  const sites = data?.sites ?? []
  const selected = sites.find((s) => s.id === id)
  const nearby =
    lat && lon
      ? sites
          .map((s) => ({ ...s, m: metres(+lat, +lon, s) }))
          .filter((s) => s.m <= 25)
          .sort((a, b) => a.m - b.m)
      : []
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
      ? { siteId: id }
      : {
          road: fields.get('road'),
          city: fields.get('city'),
          landmark: fields.get('landmark'),
          latitude: +lat,
          longitude: +lon,
        }
    const form = new FormData()
    form.append(
      'details',
      JSON.stringify({
        requestId,
        category: fields.get('category'),
        description: fields.get('description'),
        location,
      }),
    )
    form.append('photo', fields.get('photo') as File)
    save.mutate(form)
  }
  const receipt = save.data
  if (receipt)
    return (
      <div className="panel py-8">
        <Empty
          title="Report submitted"
          icon={<CheckCircle2 size={38} />}
          description={'Complaint reference · ' + receipt.id.slice(-8).toUpperCase()}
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
        <div className="grid xl:grid-cols-[1fr_280px] gap-5 items-start">
          <form className="panel grid gap-5 p-5 sm:p-7" onSubmit={submit}>
            <Field label="Road segment">
              <select value={id} onChange={(e) => setId(e.target.value)}>
                <option value="">Enter a new location</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.road}, {s.city} · {s.landmark || s.latitude.toFixed(5)}
                    {s.origin === 'seeded' ? ' (Demo)' : ''}
                  </option>
                ))}
              </select>
            </Field>
            {selected && (
              <p className="flex gap-2 text-sm items-center text-muted">
                <MapPin size={16} />
                {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)} ·{' '}
                {selected.landmark}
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
                    placeholder="Ghaziabad"
                  />
                </Field>
                <Field label="Road name">
                  <input
                    required
                    name="road"
                    minLength={2}
                    maxLength={100}
                    placeholder="Link Road"
                  />
                </Field>
              </div>
              <Field label="Landmark or direction">
                <input name="landmark" maxLength={150} placeholder="Near the metro station" />
              </Field>
              <Button variant="outline" type="button" onClick={locate} disabled={locating}>
                <LocateFixed />
                {locating ? 'Locating…' : 'Use current location'}
              </Button>
              <ErrorText error={gps} />
              <div className="form-grid">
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
              </div>
              {nearby.length > 0 && (
                <div className="rounded-lg bg-soft p-4 text-sm">
                  <p>Nearby roads within 25 m. Choose one only if the location matches.</p>
                  {nearby.map((s) => (
                    <button
                      className="text-link block mt-2"
                      type="button"
                      key={s.id}
                      onClick={() => setId(s.id)}
                    >
                      {s.road} · {s.landmark} ({Math.round(s.m)} m)
                    </button>
                  ))}
                </div>
              )}
            </fieldset>
            <Field label="Damage type">
              <select name="category">
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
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
            <h3 className="text-ink mt-4 mb-2 font-semibold text-base">Before you submit</h3>Take
            photos from a safe place. Avoid faces and number plates. Confirm the road and direction
            before sending. Road names, locations and dates appear in public history.
          </section>
        </div>
      )}
    </>
  )
}
