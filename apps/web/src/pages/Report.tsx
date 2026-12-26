import { useEffect, useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  categories,
  severities,
  type NearbyResponse,
  type Severity,
  type Site,
  type VisionPreviewResponse,
} from '@roadwatch/contracts'
import { Link, useSearchParams } from 'react-router-dom'
import {
  MapPin,
  LocateFixed,
  CheckCircle2,
  AlertTriangle,
  ThumbsUp,
  PlusCircle,
  Split,
  RefreshCw,
  ScanEye,
  ShieldAlert,
} from 'lucide-react'
import { Heading, Failure, Loading, Empty } from '@/components/Common'
import { Button } from '@/components/ui/button'
import { Field, ErrorText, Submit } from '@/components/Forms'
import { api, useAction } from '@/lib/session'
import { useSites } from '@/lib/queries'
import { dateTime } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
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
  const { lang, categoryLabel, severityLabel } = useI18n()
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
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null)
  const [categoryTouched, setCategoryTouched] = useState(false)

  useEffect(() => {
    if (!selectedFile) {
      setPhotoPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(selectedFile)
    setPhotoPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [selectedFile])

  const analyzePreview = useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData()
      form.append('photo', file)
      const res = await api<VisionPreviewResponse>('/images/preview', 'POST', form)
      return res
    },
    onSuccess: (res) => {
      if (
        res.predictedCategory &&
        !categoryTouched &&
        categories.includes(res.predictedCategory as (typeof categories)[number])
      ) {
        setCategory(res.predictedCategory)
      }
    },
  })

  function handlePhotoSelected(file: File | null) {
    setSelectedFile(file)
    analyzePreview.reset()
    if (file) {
      analyzePreview.mutate(file)
    }
  }

  const save = useAction((form: FormData) =>
    api<{ id: string; defectId: string | null; siteId: string; possibleRecurrence?: boolean }>('/reports', 'POST', form),
  )
  const support = useAction((reportId: string) =>
    api<{ id: string; defectId: string | null; siteId: string }>('/reports/' + reportId + '/support', 'POST', {}),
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
      setGps(isHi ? 'निर्देशांक दर्ज करें।' : 'Enter the coordinates manually.')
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
        setGps(isHi ? 'स्थान उपलब्ध नहीं है। निर्देशांक दर्ज करें या सड़क चुनें।' : 'Location unavailable. Enter coordinates or choose an existing road.')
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
    const predicted = analyzePreview.data?.predictedCategory ?? undefined
    const manualOverride = Boolean(predicted && category !== predicted)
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
        ...(predicted ? { predictedCategory: predicted, manualCategoryOverride: manualOverride } : {}),
        location,
      }),
    )
    form.append('photo', fields.get('photo') as File)
    save.mutate(form)
  }

  const receipt = save.data ?? support.data
  const isHi = lang === 'hi'
  if (receipt) {
    const supported = Boolean(support.data && !save.data)
    const trackRef = receipt.defectId ?? receipt.id
    const trackCode = `RW-CASE-${trackRef.slice(-8).toUpperCase()}`
    return (
      <div className="panel py-8">
        <Empty
          title={
            supported
              ? isHi
                ? 'समर्थन दर्ज किया गया'
                : 'Support recorded'
              : isHi
                ? 'रिपोर्ट जमा हो गई'
                : 'Report submitted'
          }
          icon={<CheckCircle2 size={38} />}
          description={
            (supported
              ? isHi
                ? 'समर्थन संदर्भ · '
                : 'Support reference · '
              : isHi
                ? 'शिकायत ट्रैकिंग कोड · '
                : 'Complaint reference · ') +
            trackCode +
            (save.data?.possibleRecurrence
              ? isHi
                ? ' · निरीक्षक समीक्षा के लिए संभावित पुनरावृत्ति के रूप में चिह्नित।'
                : ' · Flagged as possible recurrence for inspector review.'
              : '')
          }
        >
          <div className="flex flex-wrap justify-center gap-3">
            <Button asChild>
              <Link to="/my-reports">{isHi ? 'मेरी शिकायत ट्रैक करें' : 'Track complaint'}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={'/track?q=' + encodeURIComponent(trackRef)}>
                {isHi ? 'सार्वजनिक ट्रैकिंग' : 'Track publicly'}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={'/road-history?site=' + receipt.siteId}>
                {isHi ? 'सड़क इतिहास देखें' : 'View road history'}
              </Link>
            </Button>
          </div>
        </Empty>
      </div>
    )
  }

  return (
    <>
      <Heading
        title={isHi ? 'क्षति की रिपोर्ट करें' : 'Report Damage'}
        description={
          isHi
            ? 'प्रभावित सड़क खंड का सटीक स्थान और स्पष्ट फ़ोटो साझा करें।'
            : 'Share the exact location and a photo of the affected stretch.'
        }
      />
      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : (
        <div className="grid xl:grid-cols-[1fr_300px] gap-5 items-start">
          <form className="panel grid gap-5 p-5 sm:p-7" onSubmit={submit}>
            <Field label={isHi ? 'सड़क खंड' : 'Road segment'}>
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
                <option value="">{isHi ? 'नया स्थान दर्ज करें' : 'Enter a new location'}</option>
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
                <Field label={isHi ? 'शहर' : 'City'}>
                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    name="city"
                    value={cityName}
                    onChange={(e) => setCityName(e.target.value)}
                    placeholder={isHi ? 'गाज़ियाबाद' : 'Ghaziabad'}
                  />
                </Field>
                <Field label={isHi ? 'सड़क का नाम' : 'Road name'}>
                  <input
                    required
                    name="road"
                    minLength={2}
                    maxLength={100}
                    value={roadName}
                    onChange={(e) => setRoadName(e.target.value)}
                    placeholder={isHi ? 'लिंक रोड' : 'Link Road'}
                  />
                </Field>
              </div>
              <div className="form-grid">
                <Field label={isHi ? 'लैंडमार्क या दिशा' : 'Landmark or direction'}>
                  <input name="landmark" maxLength={150} placeholder={isHi ? 'मेट्रो स्टेशन के पास' : 'Near the metro station'} />
                </Field>
                <Field label={isHi ? 'सड़क की दिशा (वैकल्पिक)' : 'Road direction (optional)'}>
                  <input
                    name="direction"
                    maxLength={80}
                    value={direction}
                    onChange={(e) => setDirection(e.target.value)}
                    placeholder={isHi ? 'उत्तर दिशा / नोएडा की ओर' : 'Northbound / Towards Noida'}
                  />
                </Field>
              </div>
              <div className="flex flex-wrap gap-3 items-center">
                <Button variant="outline" type="button" onClick={locate} disabled={locating}>
                  <LocateFixed />
                  {locating
                    ? isHi
                      ? 'स्थान खोजा जा रहा है…'
                      : 'Locating…'
                    : isHi
                      ? 'वर्तमान स्थान उपयोग करें'
                      : 'Use current location'}
                </Button>
              </div>
              <ErrorText error={gps} />
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={isHi ? 'अक्षांश (Latitude)' : 'Latitude'}>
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
                <Field label={isHi ? 'देशांतर (Longitude)' : 'Longitude'}>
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
                <Field label={isHi ? 'जीपीएस सटीकता (मीटर)' : 'GPS accuracy (m)'}>
                  <input
                    type="number"
                    min={0}
                    max={5000}
                    step="1"
                    value={accuracy}
                    onChange={(e) => setAccuracy(e.target.value)}
                    placeholder={isHi ? 'वैकल्पिक (जैसे 12)' : 'Optional (e.g. 12)'}
                  />
                </Field>
              </div>
            </fieldset>

            {(quickNearby.length > 0 || candidates.length > 0) && (
              <section
                aria-label={isHi ? 'आसपास की सड़क क्षति की जाँच' : 'Nearby road damage check'}
                className="rounded-xl border border-amber-300 bg-amber-50/75 dark:border-amber-700 dark:bg-amber-950/35 p-4 grid gap-3 text-sm"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" size={18} />
                  <div>
                    <h3 className="font-semibold">
                      {hasSimilarDamage
                        ? isHi
                          ? 'पास में इसी तरह की सड़क क्षति की रिपोर्ट पहले से दर्ज है।'
                          : 'Similar road damage has already been reported nearby.'
                        : isHi
                          ? 'त्रिज्या के भीतर मिलते-जुलते सड़क खंड मिले।'
                          : 'Matching road segments found within radius.'}
                    </h3>
                    <p className="text-muted text-xs mt-1">
                      {isHi
                        ? `${nearbyQuery.data?.effectiveRadiusMetres ?? 25} मीटर के भीतर की सड़कें। अलग गड्ढों की शिकायतें अपने आप नहीं मिलाई जातीं।`
                        : `Nearby roads within ${nearbyQuery.data?.effectiveRadiusMetres ?? 25} m. Distinct nearby potholes are never merged automatically.`}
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
                        {isHi ? 'यह सड़क खंड चुनें' : 'Use this road segment'}
                      </Button>
                    </div>

                    {c.directionConflict && (
                      <p className="text-xs text-amber-800 dark:text-amber-200">
                        {isHi
                          ? `सड़क की दिशा अलग है (${c.site.direction})। अलग मार्गों की क्षति अलग दर्ज करें।`
                          : `Different road direction recorded (${c.site.direction}). Keep separate carriageways distinct unless it is the same spot.`}
                      </p>
                    )}

                    {c.recentApprovedRepair && (
                      <p className="text-xs rounded bg-soft p-2.5">
                        {isHi
                          ? `पिछली स्वीकृत मरम्मत ${dateTime(c.recentApprovedRepair.completedAt)} को हुई। यहाँ रिपोर्ट करने पर संभावित पुनरावृत्ति की जाँच होगी।`
                          : `Previous approved repair on ${dateTime(c.recentApprovedRepair.completedAt)} (${c.recentApprovedRepair.elapsedLabel} ago · ${c.recentApprovedRepair.priorityLabel}). Reporting here will flag a possible recurrence for inspection.`}
                      </p>
                    )}

                    {c.unresolvedDefects.map((d) => (
                      <div key={d.defectId} className="border-t border-line pt-2.5 grid gap-2">
                        <div className="flex flex-wrap justify-between gap-2 text-xs">
                          <span className="font-medium">
                            {categoryLabel(d.category)} · {isHi ? 'रिपोर्ट' : 'Reported'} {dateTime(d.observedAt)} · {d.supportCount} {isHi ? 'समर्थक' : 'supporter(s)'}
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
                            {isHi ? (d.alreadySupported ? 'पहले से दर्ज' : 'शिकायत का समर्थन करें') : d.alreadySupported ? 'Already supported' : 'Support Existing Report'}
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
                            {isHi ? 'अतिरिक्त प्रमाण जोड़ें' : 'Add Additional Evidence'}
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
                            {isHi ? 'अलग क्षति दर्ज करें' : 'Report Different Damage'}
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
                  {isHi ? 'मौजूदा शिकायत में अतिरिक्त प्रमाण जोड़ा जाएगा। आपकी फ़ोटो और समय अलग रखे जाएँगे।' : 'Adding additional evidence to the existing complaint (your photo and timestamp will be stored separately).'}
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
                  {isHi ? 'नई क्षति चुनें' : 'Switch to new damage'}
                </Button>
              </div>
            )}

            {submissionMode === 'distinct' && (
              <div className="rounded-lg border border-line bg-surface p-3.5 text-xs sm:text-sm">
                {isHi ? 'अलग क्षति की शिकायत स्वतंत्र रूप से दर्ज होगी। इसे किसी अन्य शिकायत में नहीं मिलाया जाएगा।' : 'Reporting separate distinct damage — this creates an independent defect record and will not merge automatically.'}
              </div>
            )}

            <div className="form-grid">
              <Field label={isHi ? 'क्षति का प्रकार' : 'Damage type'}>
                <select
                  name="category"
                  value={category}
                  onChange={(e) => {
                    setCategoryTouched(true)
                    setCategory(e.target.value)
                  }}
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {categoryLabel(c)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={isHi ? 'अनुमानित गंभीरता' : 'Estimated severity'}>
                <select
                  name="severity"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as Severity)}
                >
                  {severities.options.map((s) => (
                    <option key={s} value={s}>
                      {severityLabel(s as Severity)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label={isHi ? 'विवरण' : 'Description'}>
              <textarea
                name="description"
                required
                rows={3}
                minLength={10}
                maxLength={1000}
                placeholder={
                  isHi
                    ? 'कम से कम 10 अक्षरों में क्षति का विवरण लिखें।'
                    : 'Describe the damage in at least 10 characters.'
                }
              />
            </Field>
            <Field
              label={isHi ? 'क्षति का फ़ोटो' : 'Photo of the damage'}
              hint={isHi ? '5 MB तक की एक JPG, PNG या WebP फ़ोटो।' : 'One JPG, PNG or WebP up to 5 MB.'}
            >
              <input
                required
                type="file"
                name="photo"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handlePhotoSelected(e.currentTarget.files?.[0] ?? null)}
              />
            </Field>

            {selectedFile && (
              <section
                aria-label={isHi ? 'फ़ोटो की गुणवत्ता और पहचान का पूर्वावलोकन' : 'Image quality and detection preview'}
                className="rounded-xl border border-line bg-surface p-4 grid gap-3 text-xs sm:text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    <ScanEye size={16} />
                    {isHi ? 'फ़ोटो की गुणवत्ता और प्रारंभिक जाँच' : 'Photo quality & vision pre-check'}
                  </span>
                  <div className="flex items-center gap-2">
                    {analyzePreview.data?.qualityStatus && (
                      <span
                        className={
                          'tag ' +
                          (analyzePreview.data.qualityStatus === 'USABLE'
                            ? '!bg-green-50 !text-green-800 dark:!bg-green-950/60 dark:!text-green-200'
                            : '!bg-amber-100 !text-amber-900 dark:!bg-amber-900/60 dark:!text-amber-200')
                        }
                      >
                        {isHi
                          ? 'गुणवत्ता · ' + (analyzePreview.data.qualityStatus === 'USABLE'
                            ? 'उपयोग योग्य'
                            : analyzePreview.data.qualityStatus === 'POOR' ? 'खराब' : 'जाँच आवश्यक')
                          : 'Quality: ' + analyzePreview.data.qualityStatus.toLowerCase()}
                      </span>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={analyzePreview.isPending}
                      onClick={() => selectedFile && analyzePreview.mutate(selectedFile)}
                    >
                      <RefreshCw size={13} className={analyzePreview.isPending ? 'animate-spin' : ''} />
                      {isHi ? (analyzePreview.isPending ? 'जाँच जारी…' : 'फिर से जाँचें') : analyzePreview.isPending ? 'Checking…' : 'Retry analysis'}
                    </Button>
                  </div>
                </div>

                {photoPreviewUrl && (
                  <div className="relative w-full max-w-md overflow-hidden rounded-lg border border-line bg-black/85">
                    <img
                      src={photoPreviewUrl}
                      alt={isHi ? 'चुनी हुई सड़क क्षति की फ़ोटो' : 'Selected road damage preview'}
                      className="w-full max-h-64 object-contain"
                    />
                    {analyzePreview.data && analyzePreview.data.detections.length > 0 && (
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        className="absolute inset-0 w-full h-full pointer-events-none"
                      >
                        {analyzePreview.data.detections.map((box, idx) => (
                          <g key={idx}>
                            <rect
                              x={box.xNorm * 100}
                              y={box.yNorm * 100}
                              width={box.widthNorm * 100}
                              height={box.heightNorm * 100}
                              fill="none"
                              stroke="#f97316"
                              strokeWidth="0.9"
                            />
                            <text
                              x={box.xNorm * 100 + 1}
                              y={Math.max(4, box.yNorm * 100 + 4)}
                              fill="#f97316"
                              fontSize="3.8"
                              fontWeight="bold"
                            >
                              {box.mappedCategory} ({Math.round(box.confidence * 100)}%)
                            </text>
                          </g>
                        ))}
                      </svg>
                    )}
                  </div>
                )}

                {analyzePreview.isPending && (
                  <p className="text-muted">{isHi ? 'OpenCV से गुणवत्ता और पुनः उपयोग की जाँच जारी है…' : 'Running OpenCV image quality and reuse checks…'}</p>
                )}

                {analyzePreview.isError && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50/75 dark:border-amber-800 dark:bg-amber-950/35 p-3 text-xs grid gap-1">
                    <p className="font-medium flex items-center gap-1.5">
                      <AlertTriangle size={14} />
                      {isHi ? 'फ़ोटो की स्वचालित जाँच नहीं हो सकी।' : analyzePreview.error instanceof Error
                        ? analyzePreview.error.message
                        : 'Could not run automatic photo check.'}
                    </p>
                    <p className="text-muted">
                      {isHi ? 'आप शिकायत दर्ज कर सकते हैं या फिर से विश्लेषण कर सकते हैं।' : 'You can still submit your complaint manually or click Retry analysis.'}
                    </p>
                  </div>
                )}

                {analyzePreview.data && (
                  <div className="grid gap-2 text-xs">
                    {analyzePreview.data.visionAvailable ? (
                      <>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted">
                          <span>
                            {isHi ? 'आकार' : 'Resolution:'} {analyzePreview.data.width}×{analyzePreview.data.height}
                          </span>
                          {analyzePreview.data.blurScore != null && (
                            <span>{isHi ? 'धुंधलापन' : 'Blur variance:'} {analyzePreview.data.blurScore.toFixed(1)}</span>
                          )}
                          {analyzePreview.data.brightness != null && (
                            <span>{isHi ? 'चमक' : 'Brightness:'} {analyzePreview.data.brightness.toFixed(0)}/255</span>
                          )}
                          {analyzePreview.data.contrast != null && (
                            <span>{isHi ? 'कंट्रास्ट' : 'Contrast:'} {analyzePreview.data.contrast.toFixed(1)}</span>
                          )}
                        </div>
                        {analyzePreview.data.recommendations.length > 0 && (
                          <ul className="grid gap-1 list-disc list-inside text-ink">
                            {analyzePreview.data.recommendations.map((rec, i) => (
                              <li key={i}>{rec}</li>
                            ))}
                          </ul>
                        )}
                      </>
                    ) : (
                      <p className="text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <AlertTriangle size={14} />
                        {isHi ? 'फ़ोटो विश्लेषण उपलब्ध नहीं है। आप अपनी रिपोर्ट जमा कर सकते हैं।' : analyzePreview.data.recommendations[0] ??
                          'Vision service unavailable. Manual reporting remains active.'}
                      </p>
                    )}

                    <div className="rounded-md bg-card border border-line p-2.5 grid gap-1">
                      <span className="font-medium">
                        {isHi ? 'क्षति पहचान स्थिति' : 'Damage detection status:'} {isHi && !analyzePreview.data.detectorLoaded ? 'अनुपलब्ध' : analyzePreview.data.detectionStatus}
                      </span>
                      {analyzePreview.data.detectorLoaded && analyzePreview.data.predictedCategory ? (
                        <p className="text-muted">
                          Model prediction ({analyzePreview.data.modelVersion ?? 'ONNX'}):{' '}
                          <strong>{analyzePreview.data.predictedCategory}</strong> (
                          {Math.round((analyzePreview.data.confidence ?? 0) * 100)}% confidence). You
                          may change Damage type above if needed
                          {analyzePreview.data.predictedCategory !== category
                            ? ` (manual override: ${category}).`
                            : '.'}
                        </p>
                      ) : (
                        <p className="text-muted">
                          {isHi && !analyzePreview.data.detectorLoaded ? 'स्वचालित पहचान उपलब्ध नहीं है। ऊपर क्षति का प्रकार चुनें।' : analyzePreview.data.detectionMessage ??
                            'Detection unavailable. Select the road damage category manually above.'}
                        </p>
                      )}
                    </div>

                    {analyzePreview.data.reuseFlagged && (
                      <div className="rounded-md border border-orange-300 dark:border-orange-800 bg-orange-50/75 dark:bg-orange-950/35 p-2.5 flex items-start gap-2">
                        <ShieldAlert
                          size={15}
                          className="text-orange-700 dark:text-orange-300 shrink-0 mt-0.5"
                        />
                        <div className="grid gap-0.5">
                          <span className="font-semibold">
                            {isHi ? 'रिकॉर्ड में मिलती-जुलती फ़ोटो है' : 'Potential matching photo already exists in records'}
                          </span>
                          <span className="text-muted">{analyzePreview.data.reuseReason}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            <ErrorText error={save.error} />
            <div>
              <Submit busy={save.isPending}>
                {isHi ? 'रिपोर्ट जमा करें' : 'Submit report'}
              </Submit>
            </div>
          </form>
          <section className="panel p-6 text-sm leading-relaxed text-muted">
            <Scene index={0} />
            <h3 className="text-ink mt-4 mb-2 font-semibold text-base">{isHi ? 'जमा करने से पहले' : 'Before you submit'}</h3>
            {isHi ? 'सुरक्षित स्थान से फ़ोटो लें। चेहरे और वाहन नंबर शामिल न करें। पास की शिकायत का समर्थन करें, अतिरिक्त प्रमाण दें या अलग क्षति दर्ज करें। सड़क, स्थान और तारीख सार्वजनिक हैं।' : <>Take photos from a safe place. Avoid faces and number plates. When a nearby match appears,
            support the existing report, attach extra photo evidence, or explicitly report a distinct defect.
            Road names, locations and dates appear in public history.</>}
          </section>
        </div>
      )}
    </>
  )
}
