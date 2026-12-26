import { useI18n } from '@/lib/i18n'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  MapPin,
  Camera,
  RefreshCw,
  LocateFixed,
  Maximize2,
  Minimize2,
  Crosshair,
  Layers,
  History,
} from 'lucide-react'
import {
  type Severity,
  type Site,
} from '@roadwatch/contracts'
import { useSession } from '@/lib/session'
import { useSites } from '@/lib/queries'
import { filtersToSearchParams, readFilters, withFilters } from '@/lib/filters'
import { dateTime } from '@/lib/utils'
import { Empty, Failure, Heading, Loading } from '@/components/Common'
import { ErrorText } from '@/components/Forms'
import { FilterBar } from '@/components/FilterBar'
import { Scene } from '@/components/Brand'
import { Button } from '@/components/ui/button'

type MapMode = 'standard' | 'severity' | 'recurrence' | 'priority' | 'health'

const modeInfo: { id: MapMode; label: string; summary: string }[] = [
  { id: 'standard', label: 'Standard road map', summary: 'Open vs repaired road status' },
  { id: 'severity', label: 'Damage severity', summary: 'Critical to low defect severity' },
  { id: 'recurrence', label: 'Recurrence hotspots', summary: 'Confirmed & pending repeat damage' },
  { id: 'priority', label: 'Inspection priority', summary: 'Urgency based on recurrence window' },
  { id: 'health', label: 'Road health', summary: 'Calculated condition score when available' },
]

const severityColor: Record<Severity, string> = {
  CRITICAL: '#dc2626',
  HIGH: '#ea580c',
  MEDIUM: '#d97706',
  LOW: '#2563eb',
}

function markerStyle(site: Site, mode: MapMode): { color: string; radius: number } {
  const sev = site.severity ?? 'MEDIUM'
  switch (mode) {
    case 'severity':
      return {
        color: severityColor[sev],
        radius: sev === 'CRITICAL' ? 12 : sev === 'HIGH' ? 10 : 8,
      }
    case 'recurrence': {
      const conf = site.confirmedRecurrences ?? 0
      const pend = site.pendingRecurrences ?? 0
      if (conf > 0) return { color: '#dc2626', radius: Math.min(15, 9 + conf * 2) }
      if (pend > 0) return { color: '#d97706', radius: 10 }
      return { color: '#2563eb', radius: 7 }
    }
    case 'priority': {
      const band = site.priority?.band
      if (band === 'VERY_EARLY') return { color: '#dc2626', radius: 12 }
      if (band === 'EARLY') return { color: '#ea580c', radius: 11 }
      if (band === 'MODERATE') return { color: '#d97706', radius: 10 }
      if (band === 'LONG_TERM') return { color: '#2563eb', radius: 9 }
      if (band === 'BASELINE') return { color: '#64748b', radius: 8 }
      return { color: '#16a34a', radius: 7 }
    }
    case 'health': {
      const score = site.healthScore
      if (score == null) return { color: '#64748b', radius: 7 }
      if (score >= 85) return { color: '#16a34a', radius: 8 }
      if (score >= 70) return { color: '#0d9488', radius: 8 }
      if (score >= 50) return { color: '#d97706', radius: 9 }
      if (score >= 30) return { color: '#ea580c', radius: 10 }
      return { color: '#dc2626', radius: 12 }
    }
    case 'standard':
    default: {
      const open = site.openDefects ?? 0
      if ((site.confirmedRecurrences ?? 0) > 0 && open > 0) return { color: '#dc2626', radius: 10 }
      if (open > 0) return { color: '#2563eb', radius: 9 }
      if ((site.approvedRepairs ?? 0) > 0) return { color: '#16a34a', radius: 8 }
      return { color: '#2563eb', radius: 8 }
    }
  }
}

function legendEntries(mode: MapMode): { color: string; label: string }[] {
  switch (mode) {
    case 'severity':
      return [
        { color: '#dc2626', label: 'Critical severity' },
        { color: '#ea580c', label: 'High severity' },
        { color: '#d97706', label: 'Medium severity' },
        { color: '#2563eb', label: 'Low severity' },
      ]
    case 'recurrence':
      return [
        { color: '#dc2626', label: 'Confirmed recurrence hotspot' },
        { color: '#d97706', label: 'Possible recurrence pending review' },
        { color: '#2563eb', label: 'No confirmed recurrence' },
      ]
    case 'priority':
      return [
        { color: '#dc2626', label: 'Very Early (0–30 days)' },
        { color: '#ea580c', label: 'Early (31–90 days)' },
        { color: '#d97706', label: 'Moderate (91–180 days)' },
        { color: '#2563eb', label: 'Long-Term (>180 days)' },
        { color: '#64748b', label: 'Baseline observation' },
        { color: '#16a34a', label: 'No pending inspection' },
      ]
    case 'health':
      return [
        { color: '#16a34a', label: 'Good (85–100)' },
        { color: '#0d9488', label: 'Satisfactory (70–84)' },
        { color: '#d97706', label: 'Needs Attention (50–69)' },
        { color: '#ea580c', label: 'Poor (30–49)' },
        { color: '#dc2626', label: 'Critical (0–29)' },
        { color: '#64748b', label: 'Insufficient data' },
      ]
    case 'standard':
    default:
      return [
        { color: '#2563eb', label: 'Open / active complaint' },
        { color: '#dc2626', label: 'Active + confirmed recurrence' },
        { color: '#16a34a', label: 'Repaired · Under observation' },
      ]
  }
}

const defaultCentre: L.LatLngTuple = [28.62, 77.33]

function buildPopupElement(site: Site, {lang, severityLabel, healthBandLabel}: ReturnType<typeof useI18n>): HTMLElement {
  const hi = lang === 'hi'
  const wrap = document.createElement('div')
  wrap.className = 'text-xs leading-relaxed min-w-[200px]'

  const title = document.createElement('strong')
  title.className = 'block text-sm font-semibold'
  title.textContent = `${site.road}, ${site.city}`
  wrap.appendChild(title)

  if (site.landmark || site.direction) {
    const loc = document.createElement('p')
    loc.className = 'text-slate-600 mt-0.5'
    loc.textContent = [site.landmark, site.direction].filter(Boolean).join(' · ')
    wrap.appendChild(loc)
  }

  const stats = document.createElement('p')
  stats.className = 'mt-1.5 text-slate-700'
  stats.textContent = hi
    ? `गंभीरता ${severityLabel(site.severity ?? 'MEDIUM')} · लंबित ${site.openDefects ?? 0} · पुनरावृत्ति ${site.confirmedRecurrences ?? 0} · मरम्मत ${site.approvedRepairs ?? 0}`
    : `Severity: ${severityLabel(site.severity ?? 'MEDIUM')} · Open: ${site.openDefects ?? 0} · Recurrences: ${site.confirmedRecurrences ?? 0} · Repairs: ${site.approvedRepairs ?? 0}`
  wrap.appendChild(stats)

  if (site.healthLabel) {
    const health = document.createElement('p')
    health.className = 'mt-1 text-slate-700'
    health.textContent =
      site.healthScore != null
        ? `${hi ? 'सड़क स्वास्थ्य' : 'Road health:'} ${site.healthScore}/100 (${healthBandLabel(site.healthLabel)})`
        : `${hi ? 'सड़क स्वास्थ्य' : 'Road health:'} ${healthBandLabel(site.healthLabel)}`
    wrap.appendChild(health)
  }

  const links = document.createElement('div')
  links.className = 'flex gap-3 mt-2 font-semibold'
  const histLink = document.createElement('a')
  histLink.href = `/road-history?site=${site.id}`
  histLink.textContent = hi ? 'सड़क का इतिहास →' : 'Road history →'
  links.appendChild(histLink)

  const repLink = document.createElement('a')
  repLink.href = `/report-damage?site=${site.id}`
  repLink.textContent = hi ? 'यहाँ रिपोर्ट करें' : 'Report here'
  links.appendChild(repLink)

  wrap.appendChild(links)
  return wrap
}

function RoadMap({
  sites,
  selected,
  onSelect,
  mode,
  clusterEnabled,
  pickMode,
  pickedCoords,
  onPickCoords,
  gpsCoords,
  fullscreen,
  onToggleFullscreen,
}: {
  sites: Site[]
  selected?: Site
  onSelect: (siteId: string) => void
  mode: MapMode
  clusterEnabled: boolean
  pickMode: boolean
  pickedCoords: { lat: number; lon: number } | null
  onPickCoords: (coords: { lat: number; lon: number }) => void
  gpsCoords: { lat: number; lon: number; accuracy?: number } | null
  fullscreen: boolean
  onToggleFullscreen: () => void
}) {
  const labels = useI18n()
  function siteTooltip(site: Site) {
    const label = document.createElement('span')
    const seed = site.origin === 'seeded' ? ' · ' + labels.roadLabel('Demo seed') : ''
    label.textContent = site.road + ', ' + site.city + seed
    return label
  }
  const hi = labels.lang === 'hi'
  const containerRef = useRef<HTMLDivElement>(null)
  const element = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerGroupRef = useRef<L.LayerGroup | null>(null)
  const overlayGroupRef = useRef<L.LayerGroup | null>(null)
  const [offline, setOffline] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const pickModeRef = useRef(pickMode)
  pickModeRef.current = pickMode
  const onPickRef = useRef(onPickCoords)
  onPickRef.current = onPickCoords

  // Initialize Leaflet instance and OSM tile layer.
  useEffect(() => {
    if (!element.current) return
    const map = L.map(element.current, { scrollWheelZoom: false }).setView(defaultCentre, 11)
    mapRef.current = map
    const layerGroup = L.layerGroup().addTo(map)
    const overlayGroup = L.layerGroup().addTo(map)
    layerGroupRef.current = layerGroup
    overlayGroupRef.current = overlayGroup

    let loaded = false
    const layer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    })
    layer.on('loading', () => {
      loaded = false
    })
    layer.on('tileload', () => {
      loaded = true
      setOffline(false)
    })
    layer.on('load', () => setOffline(!loaded))
    layer.addTo(map)

    const wait = setTimeout(() => {
      if (!loaded) setOffline(true)
    }, 7500)

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (pickModeRef.current) {
        onPickRef.current({
          lat: Number(e.latlng.lat.toFixed(6)),
          lon: Number(e.latlng.lng.toFixed(6)),
        })
      }
    })

    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(element.current)

    return () => {
      observer.disconnect()
      clearTimeout(wait)
      layer.off()
      map.off()
      map.remove()
      mapRef.current = null
      layerGroupRef.current = null
      overlayGroupRef.current = null
    }
  }, [attempt])

  // Fit bounds when site list or selection changes.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (selected) {
      map.setView([selected.latitude, selected.longitude], Math.max(map.getZoom(), 16))
    } else if (sites.length) {
      const bounds = L.latLngBounds(sites.map((s) => [s.latitude, s.longitude] as L.LatLngTuple))
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 })
    }
  }, [sites, selected, attempt])

  // Render clustered or individual interactive severity markers on zoom/move/mode changes.
  useEffect(() => {
    const map = mapRef.current
    const group = layerGroupRef.current
    if (!map || !group) return

    const renderMarkers = () => {
      group.clearLayers()
      const zoom = map.getZoom()
      const shouldCluster = clusterEnabled && zoom < 16 && sites.length > 1

      if (!shouldCluster) {
        for (const s of sites) {
          const style = markerStyle(s, mode)
          const marker = L.circleMarker([s.latitude, s.longitude], {
            color: s.id === selected?.id ? '#0f172a' : '#ffffff',
            fillColor: style.color,
            weight: s.id === selected?.id ? 4 : 2.5,
            fillOpacity: 0.92,
            radius: s.id === selected?.id ? style.radius + 3 : style.radius,
          })
          marker.bindTooltip(siteTooltip(s))
          marker.bindPopup(buildPopupElement(s, labels))
          marker.on('click', () => onSelectRef.current(s.id))
          marker.addTo(group)
        }
        return
      }

      // Pixel-space greedy clustering (~48px radius at current zoom).
      const radiusPx = 48
      const visited = new Set<string>()
      const points = sites.map((s) => ({
        site: s,
        pt: map.latLngToLayerPoint([s.latitude, s.longitude]),
      }))

      for (let i = 0; i < points.length; i++) {
        const anchor = points[i]
        if (visited.has(anchor.site.id)) continue
        visited.add(anchor.site.id)
        const members = [anchor.site]
        for (let j = i + 1; j < points.length; j++) {
          const cand = points[j]
          if (visited.has(cand.site.id)) continue
          if (anchor.pt.distanceTo(cand.pt) <= radiusPx) {
            visited.add(cand.site.id)
            members.push(cand.site)
          }
        }

        if (members.length === 1) {
          const s = members[0]
          const style = markerStyle(s, mode)
          const marker = L.circleMarker([s.latitude, s.longitude], {
            color: s.id === selected?.id ? '#0f172a' : '#ffffff',
            fillColor: style.color,
            weight: s.id === selected?.id ? 4 : 2.5,
            fillOpacity: 0.92,
            radius: s.id === selected?.id ? style.radius + 3 : style.radius,
          })
          marker.bindTooltip(siteTooltip(s))
          marker.bindPopup(buildPopupElement(s, labels))
          marker.on('click', () => onSelectRef.current(s.id))
          marker.addTo(group)
        } else {
          const avgLat = members.reduce((sum, m) => sum + m.latitude, 0) / members.length
          const avgLon = members.reduce((sum, m) => sum + m.longitude, 0) / members.length
          const worstColor = members
            .map((m) => markerStyle(m, mode).color)
            .sort((a, b) => {
              const rank = (c: string) =>
                c === '#dc2626' ? 4 : c === '#ea580c' ? 3 : c === '#d97706' ? 2 : 1
              return rank(b) - rank(a)
            })[0]

          const icon = L.divIcon({
            className: 'rw-cluster-pin',
            iconSize: [38, 38],
            iconAnchor: [19, 19],
            html: `<span class="rw-cluster-badge" style="background:${worstColor}">${members.length}</span>`,
          })
          const clusterMarker = L.marker([avgLat, avgLon], { icon })
          clusterMarker.bindTooltip(
            hi ? `${members.length} सड़क स्थल (ज़ूम करें)` : `${members.length} road sites in cluster (click to zoom in)`,
          )
          clusterMarker.on('click', () => {
            const bounds = L.latLngBounds(members.map((m) => [m.latitude, m.longitude]))
            map.fitBounds(bounds, { padding: [48, 48], maxZoom: 17 })
          })
          clusterMarker.addTo(group)
        }
      }
    }

    renderMarkers()
    map.on('zoomend', renderMarkers)
    return () => {
      map.off('zoomend', renderMarkers)
    }
  }, [sites, selected, mode, clusterEnabled, attempt, hi])

  // Render GPS current location and draggable picker pin.
  useEffect(() => {
    const map = mapRef.current
    const overlays = overlayGroupRef.current
    if (!map || !overlays) return
    overlays.clearLayers()

    if (gpsCoords) {
      if (gpsCoords.accuracy && gpsCoords.accuracy > 0) {
        L.circle([gpsCoords.lat, gpsCoords.lon], {
          radius: Math.min(gpsCoords.accuracy, 500),
          color: '#2563eb',
          fillColor: '#60a5fa',
          fillOpacity: 0.15,
          weight: 1.5,
        }).addTo(overlays)
      }
      L.circleMarker([gpsCoords.lat, gpsCoords.lon], {
        radius: 8,
        color: '#ffffff',
        fillColor: '#1d4ed8',
        weight: 3,
        fillOpacity: 1,
      })
        .bindTooltip('Your current GPS location')
        .addTo(overlays)
    }

    if (pickedCoords) {
      const pin = L.marker([pickedCoords.lat, pickedCoords.lon], { draggable: true })
      pin.bindTooltip(hi ? 'स्थान बदलने के लिए पिन खींचें' : 'Drag pin to adjust location', { permanent: false })
      pin.on('dragend', () => {
        const ll = pin.getLatLng()
        onPickRef.current({
          lat: Number(ll.lat.toFixed(6)),
          lon: Number(ll.lng.toFixed(6)),
        })
      })
      pin.addTo(overlays)
    }
  }, [gpsCoords, pickedCoords, attempt, hi])

  useEffect(() => {
    if (gpsCoords && mapRef.current) {
      mapRef.current.setView([gpsCoords.lat, gpsCoords.lon], 15)
    }
  }, [gpsCoords])

  useEffect(() => {
    setTimeout(() => mapRef.current?.invalidateSize(), 60)
  }, [fullscreen])

  return (
    <div
      ref={containerRef}
      className={
        'relative min-h-[340px] lg:min-h-[60vh] overflow-hidden rounded-[14px] isolate ' +
        (fullscreen ? 'rw-map-fullscreen' : '')
      }
    >
      <div
        ref={element}
        inert={offline}
        className={'absolute inset-0 ' + (pickMode ? 'cursor-crosshair' : '')}
        aria-label={hi ? 'सड़क स्थलों का नक्शा' : 'Road sites map'}
      />
      <div className="absolute top-3 right-3 z-[1002] flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="bg-card/95 backdrop-blur"
          aria-label={hi ? (fullscreen ? 'पूर्ण स्क्रीन से बाहर निकलें' : 'पूर्ण स्क्रीन') : fullscreen ? 'Exit full screen' : 'Full screen map'}
          onClick={onToggleFullscreen}
        >
          {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          <span className="hidden sm:inline">{hi ? (fullscreen ? 'पूर्ण स्क्रीन से बाहर निकलें' : 'पूर्ण स्क्रीन') : fullscreen ? 'Exit full screen' : 'Full screen'}</span>
        </Button>
      </div>

      {offline && (
        <div className="absolute inset-0 bg-card z-[1001] grid place-items-center p-4">
          <Empty
            title={hi ? 'नक्शा उपलब्ध नहीं है' : 'Map tiles unavailable'}
            icon={<Scene index={3} />}
            description={hi ? 'सूची में सड़कें, निर्देशांक और इतिहास देखें। फ़िल्टर का उपयोग भी कर सकते हैं।' : 'OpenStreetMap could not load. You can still browse recorded sites, filters, coordinates and road history in the list.'}
          >
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setOffline(false)
                setAttempt((a) => a + 1)
              }}
            >
              <RefreshCw />
              {hi ? 'नक्शा पुनः लोड करें' : 'Retry map'}
            </Button>
          </Empty>
        </div>
      )}
    </div>
  )
}

export default function MapPage() {
  const { lang, roadLabel, severityLabel, healthBandLabel } = useI18n()
  const hi = lang === 'hi'
  const modesHi = {standard:'सड़क नक्शा',severity:'गंभीरता',recurrence:'पुनरावृत्ति',priority:'निरीक्षण प्राथमिकता',health:'सड़क स्वास्थ्य'}
  const [params, setParams] = useSearchParams()
  const { data: user } = useSession()
  const filters = readFilters(params)
  const selectedId = params.get('site') ?? filters.siteId ?? undefined
  const isStaff = Boolean(
    user && ['MUNICIPAL_OFFICER', 'INSPECTOR', 'ADMINISTRATOR'].includes(user.role),
  )

  const { data, isPending, isError, refetch } = useSites(
    filters,
    isStaff ? user?.id ?? 'staff' : 'public',
  )

  const [mode, setMode] = useState<MapMode>('standard')
  const [clusterEnabled, setClusterEnabled] = useState(true)
  const [pickMode, setPickMode] = useState(false)
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lon: number } | null>(null)
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lon: number; accuracy?: number } | null>(
    null,
  )
  const [gpsError, setGpsError] = useState('')
  const [locating, setLocating] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)

  const sites = data?.sites ?? []
  const selectedSite = sites.find((s) => s.id === selectedId)
  const legend = legendEntries(mode)

  const updateFilters = (next: typeof filters) => {
    setParams(filtersToSearchParams(next, { site: selectedId }))
  }

  const resetFilters = () => {
    setParams({})
  }

  const selectSite = (siteId: string) => {
    const nextId = selectedId === siteId ? undefined : siteId
    setParams(filtersToSearchParams(filters, { site: nextId }))
  }

  const locateUser = () => {
    setGpsError('')
    if (!navigator.geolocation) {
      setGpsError(hi ? 'स्थान उपलब्ध नहीं है। नक्शे या सूची से स्थान चुनें।' : 'Geolocation is unavailable in this browser. Pick a point on the map or use the site list.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lon: Number(pos.coords.longitude.toFixed(6)),
          accuracy: pos.coords.accuracy,
        }
        setGpsCoords(coords)
        setPickedCoords({ lat: coords.lat, lon: coords.lon })
        setLocating(false)
      },
      () => {
        setGpsError(
          hi ? 'स्थान की अनुमति नहीं है या स्थान उपलब्ध नहीं है। नक्शे या सूची से चुनें।' : 'Location permission denied or unavailable. Click "Pick location on map" or select a site from the list.',
        )
        setLocating(false)
      },
      { timeout: 8000, enableHighAccuracy: true },
    )
  }

  const togglePickMode = () => {
    const next = !pickMode
    setPickMode(next)
    if (next && !pickedCoords) {
      const base = selectedSite
        ? { lat: selectedSite.latitude, lon: selectedSite.longitude }
        : sites[0]
          ? { lat: sites[0].latitude, lon: sites[0].longitude }
          : { lat: defaultCentre[0], lon: defaultCentre[1] }
      setPickedCoords(base)
    }
  }

  return (
    <div className="grid min-w-0 gap-2.5 sm:gap-4">
      <Heading
        title={hi ? 'लाइव सड़क नक्शा' : 'Live Road Map'}
        description={hi ? 'सड़क क्षति, मरम्मत और पुनरावृत्ति के स्थान देखें।' : 'Explore road defects, repair cycles and recurrence hotspots across tracked sites.'}
      >
        <div className="grid w-full grid-cols-2 sm:w-auto sm:flex sm:flex-wrap gap-2 max-sm:[&>[data-slot=button]]:px-1 max-sm:[&>[data-slot=button]]:text-xs max-sm:[&>a]:col-span-2">
          <Button type="button" variant="outline" size="sm" onClick={locateUser} disabled={locating}>
            <LocateFixed />
            {hi ? (locating ? 'खोज जारी…' : 'GPS से खोजें') : locating ? 'Locating…' : 'Use GPS location'}
          </Button>
          <Button
            type="button"
            variant={pickMode ? 'default' : 'outline'}
            size="sm"
            onClick={togglePickMode}
          >
            <Crosshair />
            {hi ? (pickMode ? 'पिन सक्रिय' : 'नक्शे पर चुनें') : pickMode ? 'Dragging pin active' : 'Pick location on map'}
          </Button>
          {(!user || user.role === 'CITIZEN') && (
            <Button size="sm" asChild>
              <Link
                to={
                  pickedCoords
                    ? `/report-damage?lat=${pickedCoords.lat}&lon=${pickedCoords.lon}`
                    : selectedSite
                      ? `/report-damage?site=${selectedSite.id}`
                      : '/report-damage'
                }
              >
                <Camera />
                {hi ? 'क्षति दर्ज करें' : 'Report Damage'}
              </Link>
            </Button>
          )}
        </div>
      </Heading>

      <FilterBar
        filters={filters}
        onChange={updateFilters}
        onReset={resetFilters}
        cities={data?.cities ?? []}
        roads={data?.roadOptions ?? []}
        contractors={isStaff ? data?.contractors : undefined}
      />

      <ErrorText error={gpsError} />

      {pickedCoords && (
        <div className="panel p-2 sm:p-3.5 grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-between gap-1.5 max-sm:[&_button]:text-xs max-sm:[&_button]:px-1 max-sm:[&_button]:h-9 text-sm bg-soft/60">
          <div>
            <b>{hi ? 'चुने हुए निर्देशांक' : 'Selected coordinates:'}</b> {pickedCoords.lat.toFixed(5)}, {pickedCoords.lon.toFixed(5)}
            <span className="text-muted text-xs block sm:inline sm:ml-2">
              {hi ? 'स्थान बदलने के लिए पिन खींचें या नक्शे पर टैप करें।' : 'Drag the pin on the map or click the map to reposition.'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {(!user || user.role === 'CITIZEN') && (
              <Button size="sm" asChild>
                <Link to={`/report-damage?lat=${pickedCoords.lat}&lon=${pickedCoords.lon}`}>
                  {hi ? 'यहाँ रिपोर्ट करें →' : 'Report at this location →'}
                </Link>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setPickedCoords(null)
                setPickMode(false)
              }}
            >
              {hi ? 'पिन हटाएँ' : 'Clear pin'}
            </Button>
          </div>
        </div>
      )}

      <section className="panel p-2 sm:p-3.5 grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-between gap-1.5 max-sm:[&_button]:text-xs max-sm:[&_button]:px-1 max-sm:[&_button]:h-9">
        <div className="contents sm:flex sm:flex-wrap items-center gap-1.5" role="group" aria-label={hi ? 'नक्शे का दृश्य' : 'Map visualization mode'}>
          <span className="text-xs font-semibold text-muted hidden sm:flex items-center gap-1 mr-1">
            <Layers size={14} /> {hi ? 'दृश्य' : 'View:'}
          </span>
          {modeInfo.map((m) => (
            <Button
              key={m.id}
              type="button"
              size="sm"
              aria-pressed={mode === m.id}
              variant={mode === m.id ? 'default' : 'outline'}
              onClick={() => setMode(m.id)}
            >
              {hi ? modesHi[m.id] : m.label}
            </Button>
          ))}
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-pressed={clusterEnabled}
          onClick={() => setClusterEnabled((v) => !v)}
        >
          {hi ? (clusterEnabled ? 'समूह चालू' : 'समूह बंद') : clusterEnabled ? 'Clustering: On' : 'Clustering: Off'}
        </Button>
      </section>

      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : (
        <div className="grid lg:grid-cols-[1fr_340px] gap-5 items-start">
          <div className="grid gap-3">
            <div className="panel">
              <RoadMap
                sites={sites}
                selected={selectedSite}
                onSelect={selectSite}
                mode={mode}
                clusterEnabled={clusterEnabled}
                pickMode={pickMode}
                pickedCoords={pickedCoords}
                onPickCoords={setPickedCoords}
                gpsCoords={gpsCoords}
                fullscreen={fullscreen}
                onToggleFullscreen={() => setFullscreen((f) => !f)}
              />
            </div>

            <section className="panel p-3.5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <span className="font-semibold text-muted">
                {hi ? 'संकेत' : 'Legend'} ({hi ? modesHi[mode] : modeInfo.find((m) => m.id === mode)?.label}):
              </span>
              {legend.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-1.5">
                  <span
                    className="size-3 rounded-full border border-white shadow-xs shrink-0"
                    style={{ background: item.color }}
                  />
                  {roadLabel(item.label)}
                </span>
              ))}
            </section>
          </div>

          <section className="panel">
            <div className="panel-head border-b border-line">
              <h3>{hi ? 'सड़क स्थल' : 'Road sites'}</h3>
              <span className="text-sm text-muted">{sites.length.toLocaleString('en-IN')}</span>
            </div>

            {selectedSite && (
              <div className="p-4 border-b border-line bg-soft/60 grid gap-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-semibold text-sm">
                      {selectedSite.road}, {selectedSite.city}
                    </h4>
                    <p className="text-muted mt-0.5">
                      {selectedSite.landmark || (hi ? 'कोई पहचान चिह्न नहीं' : 'No landmark')}
                      {selectedSite.direction ? ` · ${selectedSite.direction}` : ''}
                    </p>
                  </div>
                  <span className="tag">
                    {severityLabel(selectedSite.severity ?? 'MEDIUM')}
                  </span>
                </div>
                <p className="text-muted">
                  {hi ? 'लंबित' : 'Open:'} {selectedSite.openDefects ?? 0} · {hi ? 'पुष्ट पुनरावृत्तियाँ' : 'Confirmed recurrences:'}{' '}
                  {selectedSite.confirmedRecurrences ?? 0} · {hi ? 'मरम्मत' : 'Repairs:'}{' '}
                  {selectedSite.approvedRepairs ?? 0}
                </p>
                {selectedSite.healthLabel && (
                  <div className="grid gap-1">
                    <p>
                      {hi ? 'सड़क स्वास्थ्य' : 'Road health:'}{' '}
                      <b>
                        {selectedSite.healthScore != null
                          ? `${selectedSite.healthScore}/100 (${healthBandLabel(selectedSite.healthLabel)})`
                          : healthBandLabel(selectedSite.healthLabel)}
                      </b>
                    </p>
                    <p className="text-[11px] text-muted">
                      {hi ? 'यह अंक रिपोर्ट पर आधारित है। यह प्रमाणित इंजीनियरिंग आकलन नहीं है।' : 'This indicator uses submitted reports. It is not a certified engineering assessment.'}
                    </p>
                  </div>
                )}
                {selectedSite.inspectionRisk && (
                  <p className="text-ink">
                    {hi ? 'निरीक्षण जोखिम' : 'Inspection risk:'} <b>{selectedSite.inspectionRisk.score}/100</b> (
                    {roadLabel(selectedSite.inspectionRisk.level)}){' — '}
                    {hi
                      ? selectedSite.inspectionRisk.factors
                          .filter((factor) => factor.points > 0)
                          .sort((a,b) => b.points - a.points)
                          .slice(0, 3)
                          .map((factor) => roadLabel(factor.label) + ' (' + factor.points + '/' + factor.maxPoints + ')')
                          .join(', ') || 'कोई सक्रिय जोखिम कारक नहीं'
                      : selectedSite.inspectionRisk.summary}
                  </p>
                )}
                {selectedSite.priority && (
                  <p className="text-amber-800 dark:text-amber-300 font-medium">
                    {selectedSite.priority.reason}
                  </p>
                )}
                <div className="flex flex-wrap gap-3 pt-1">
                  <Link
                    className="text-link font-semibold inline-flex items-center gap-1"
                    to={'/road-history?site=' + selectedSite.id}
                  >
                    <History size={14} />
                    {hi ? 'सड़क इतिहास देखें →' : 'Open selected road history →'}
                  </Link>
                  <Link
                    className="text-link font-semibold"
                    to={'/roads/' + selectedSite.id}
                  >
                    {hi ? 'सार्वजनिक पासपोर्ट →' : 'Public passport →'}
                  </Link>
                  {isStaff && (
                    <Link
                      className="text-link font-semibold"
                      to={withFilters('/my-reports', filters, { siteId: selectedSite.id })}
                    >
                      {hi ? 'मामले देखें →' : 'Inspect cases →'}
                    </Link>
                  )}
                </div>
              </div>
            )}

            {sites.length ? (
              <div className="p-3 max-h-[52vh] overflow-auto grid gap-1">
                {sites.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={selectedId === s.id}
                    onClick={() => selectSite(s.id)}
                    className="text-left block w-full p-3 rounded-lg text-sm hover:bg-soft aria-pressed:bg-soft border border-transparent aria-pressed:border-blue-300 dark:aria-pressed:border-blue-700"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">
                        {s.road}, {s.city}
                      </span>
                      <span
                        className="size-2.5 rounded-full shrink-0"
                        style={{ background: markerStyle(s, mode).color }}
                      />
                    </div>
                    <span className="block text-xs text-muted mt-1">
                      {s.latitude.toFixed(5)}, {s.longitude.toFixed(5)}
                      {s.origin === 'seeded' ? ' · ' + roadLabel('Demo seed') : ''}
                      {s.confirmedRecurrences ? ` · ${s.confirmedRecurrences} ${hi ? 'पुनरावृत्ति' : 'recurrence(s)'}` : ''}
                    </span>
                    {s.latestObservedAt && (
                      <span className="block text-[11px] text-muted mt-0.5">
                        {hi ? 'नवीनतम रिपोर्ट' : 'Latest report:'} {dateTime(s.latestObservedAt)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <Empty
                title={hi ? 'कोई सड़क नहीं मिली' : 'No matching road sites'}
                icon={<MapPin size={30} />}
                description={hi ? 'फ़िल्टर हटाएँ या नया स्थान दर्ज करने के लिए शिकायत करें।' : 'Try clearing filters or submit a new complaint to record a road location.'}
              >
                {Object.keys(filters).length > 0 && (
                  <Button type="button" size="sm" variant="outline" onClick={resetFilters}>
                    {hi ? 'फ़िल्टर हटाएँ' : 'Reset filters'}
                  </Button>
                )}
              </Empty>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
