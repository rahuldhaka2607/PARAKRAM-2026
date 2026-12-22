import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { ArrowUpRight, Layers, MapPin, RefreshCw } from 'lucide-react'
import { severityLabels, type SharedFilters, type Site } from '@roadwatch/contracts'
import { withFilters } from '@/lib/filters'
import { Button } from '@/components/ui/button'

type QuickMode = 'standard' | 'severity' | 'recurrence' | 'health'

const modeTabs: { id: QuickMode; label: string }[] = [
  { id: 'standard', label: 'Status' },
  { id: 'severity', label: 'Severity' },
  { id: 'recurrence', label: 'Recurrence' },
  { id: 'health', label: 'Road health' },
]

function pinStyle(site: Site, mode: QuickMode): { color: string; radius: number } {
  const sev = site.severity ?? 'MEDIUM'
  if (mode === 'severity') {
    const color =
      sev === 'CRITICAL'
        ? '#dc2626'
        : sev === 'HIGH'
          ? '#ea580c'
          : sev === 'MEDIUM'
            ? '#f59e0b'
            : '#2563eb'
    return { color, radius: sev === 'CRITICAL' ? 11 : sev === 'HIGH' ? 9 : 8 }
  }
  if (mode === 'recurrence') {
    if ((site.confirmedRecurrences ?? 0) > 0) return { color: '#dc2626', radius: 11 }
    if ((site.pendingRecurrences ?? 0) > 0) return { color: '#f59e0b', radius: 9 }
    return { color: '#2563eb', radius: 7 }
  }
  if (mode === 'health') {
    const s = site.healthScore
    if (s == null) return { color: '#64748b', radius: 7 }
    if (s >= 85) return { color: '#16a34a', radius: 8 }
    if (s >= 70) return { color: '#0d9488', radius: 8 }
    if (s >= 50) return { color: '#f59e0b', radius: 9 }
    if (s >= 30) return { color: '#ea580c', radius: 10 }
    return { color: '#dc2626', radius: 11 }
  }
  if ((site.confirmedRecurrences ?? 0) > 0 && (site.openDefects ?? 0) > 0)
    return { color: '#dc2626', radius: 10 }
  if ((site.openDefects ?? 0) > 0) return { color: '#2563eb', radius: 9 }
  if ((site.approvedRepairs ?? 0) > 0) return { color: '#16a34a', radius: 8 }
  return { color: '#2563eb', radius: 8 }
}

function buildMiniPopup(site: Site): HTMLElement {
  const wrap = document.createElement('div')
  wrap.className = 'text-xs leading-relaxed min-w-[180px]'
  const title = document.createElement('strong')
  title.className = 'block text-sm font-semibold'
  title.textContent = `${site.road}, ${site.city}`
  wrap.appendChild(title)

  const line = document.createElement('p')
  line.className = 'text-slate-600 mt-1'
  line.textContent = `${severityLabels[site.severity ?? 'MEDIUM']} · ${site.openDefects ?? 0} open · ${site.confirmedRecurrences ?? 0} recurrence(s)`
  wrap.appendChild(line)

  const links = document.createElement('div')
  links.className = 'flex gap-3 mt-2 font-semibold'
  const a = document.createElement('a')
  a.href = `/road-history?site=${site.id}`
  a.textContent = 'Road history →'
  links.appendChild(a)
  wrap.appendChild(links)
  return wrap
}

export function DashboardMap({ sites, filters }: { sites: Site[]; filters: SharedFilters }) {
  const elRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const groupRef = useRef<L.LayerGroup | null>(null)
  const [mode, setMode] = useState<QuickMode>('standard')
  const [offline, setOffline] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!elRef.current) return
    const map = L.map(elRef.current, { scrollWheelZoom: false }).setView([28.62, 77.33], 11)
    mapRef.current = map
    const group = L.layerGroup().addTo(map)
    groupRef.current = group

    let loaded = false
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    })
    tiles.on('loading', () => setOffline(false))
    tiles.on('tileload', () => {
      loaded = true
      setOffline(false)
    })
    tiles.on('tileerror', () => {
      if (!loaded) setOffline(true)
    })
    tiles.addTo(map)

    return () => {
      map.remove()
      mapRef.current = null
      groupRef.current = null
    }
  }, [attempt])

  useEffect(() => {
    const map = mapRef.current
    const group = groupRef.current
    if (!map || !group) return
    group.clearLayers()

    if (!sites.length) return
    const bounds: L.LatLngTuple[] = []
    for (const s of sites) {
      const { color, radius } = pinStyle(s, mode)
      bounds.push([s.latitude, s.longitude])
      L.circleMarker([s.latitude, s.longitude], {
        radius,
        color: '#ffffff',
        weight: 2,
        fillColor: color,
        fillOpacity: 0.92,
      })
        .bindPopup(buildMiniPopup(s))
        .addTo(group)
    }
    if (bounds.length === 1) {
      map.setView(bounds[0], 14)
    } else {
      map.fitBounds(L.latLngBounds(bounds).pad(0.24), { maxZoom: 13 })
    }
  }, [sites, mode])

  return (
    <section className="panel overflow-hidden flex flex-col">
      <div className="panel-head border-b border-line flex-wrap gap-3">
        <div>
          <h3 className="flex items-center gap-2">
            <Layers size={17} className="text-primary" />
            Interactive road network map
          </h3>
          <p className="text-xs text-muted mt-0.5">
            {sites.length} matching corridor(s) plotted from PostgreSQL · click any pin for history
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {modeTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={
                'px-2.5 py-1 rounded-lg text-xs font-semibold transition border ' +
                (mode === tab.id
                  ? 'bg-primary text-white border-primary'
                  : 'bg-surface text-muted border-line hover:text-ink')
              }
            >
              {tab.label}
            </button>
          ))}
          <Link
            to={withFilters('/live-map', filters)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-link ml-1 hover:underline"
          >
            Full map <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>

      <div className="relative min-h-[340px] sm:min-h-[380px] flex-1 bg-surface">
        <div
          ref={elRef}
          aria-label="Dashboard corridor map"
          className="w-full h-[340px] sm:h-[380px] z-0"
        />
        {offline && (
          <div className="absolute inset-0 z-10 bg-card/95 backdrop-blur-xs p-5 flex flex-col justify-between gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm">
                <p className="font-semibold">Basemap tiles unavailable in offline mode</p>
                <p className="text-xs text-muted mt-0.5">
                  Stored coordinates remain accessible below and on the full map page.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => setAttempt((a) => a + 1)}>
                <RefreshCw size={14} />
                Retry tiles
              </Button>
            </div>
            <div className="grid sm:grid-cols-2 gap-2 overflow-auto max-h-[250px] pr-1">
              {sites.slice(0, 6).map((s) => (
                <Link
                  key={s.id}
                  to={'/road-history?site=' + s.id}
                  className="rounded-lg border border-line bg-surface p-2.5 text-xs flex items-center justify-between gap-2 hover:border-blue-400"
                >
                  <span className="truncate font-medium flex items-center gap-1.5">
                    <MapPin size={13} className="text-primary shrink-0" />
                    {s.road}, {s.city}
                  </span>
                  <span className="tag shrink-0">
                    {(s.confirmedRecurrences ?? 0) > 0
                      ? `${s.confirmedRecurrences} rec`
                      : `${s.openDefects ?? 0} open`}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-line bg-surface/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-primary" /> Open / normal
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-warning" /> Early / possible alert
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-critical" /> Critical / confirmed recurrence
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-success" /> Verified repair
          </span>
        </div>
        <span>OpenStreetMap · Click marker for passport &amp; history</span>
      </div>
    </section>
  )
}
