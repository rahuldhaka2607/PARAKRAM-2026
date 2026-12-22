import { useSession } from '@/lib/session'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MapPin, Camera, RefreshCw } from 'lucide-react'
import { useSites } from '@/lib/queries'
import { Empty, Failure, Heading, Loading } from '@/components/Common'
import { Scene } from '@/components/Brand'
import { Button } from '@/components/ui/button'

type Sites = NonNullable<ReturnType<typeof useSites>['data']>['sites']
const city: L.LatLngTuple = [12.9716, 77.5946]
function RoadMap({ sites, selected }: { sites: Sites; selected?: Sites[number] }) {
  const element = useRef<HTMLDivElement>(null)
  const [offline, setOffline] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!element.current) return
    const map = L.map(element.current, { scrollWheelZoom: false }).setView(
      selected ? [selected.latitude, selected.longitude] : city,
      selected ? 16 : 12,
    )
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
    const bounds = L.latLngBounds([])
    for (const s of sites) {
      const point: L.LatLngTuple = [s.latitude, s.longitude]
      bounds.extend(point)
      const label = document.createElement('span')
      label.textContent = s.road + ', ' + s.city + (s.origin === 'seeded' ? ' · Demo seed' : '')
      L.circleMarker(point, {
        color: '#fff',
        fillColor: '#2563eb',
        weight: 3,
        fillOpacity: 1,
        radius: s.id === selected?.id ? 12 : 8,
      })
        .addTo(map)
        .bindTooltip(label)
    }
    if (!selected && bounds.isValid()) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 })
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(element.current)
    return () => {
      observer.disconnect()
      clearTimeout(wait)
      layer.off()
      map.remove()
    }
  }, [attempt, sites, selected])
  return (
    <div className="relative min-h-80 lg:min-h-[58vh] overflow-hidden rounded-[14px] isolate">
      <div ref={element} inert={offline} className="absolute inset-0" aria-label="Road sites map" />
      {offline && (
        <div className="absolute inset-0 bg-card z-[1001] grid place-items-center">
          <Empty
            title="Map tiles unavailable"
            icon={<Scene index={3} />}
            description="OpenStreetMap could not load. You can still browse recorded sites and coordinates in the list."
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
              Retry map
            </Button>
          </Empty>
        </div>
      )}
    </div>
  )
}
export default function MapPage() {
  const { data, isPending, isError, refetch } = useSites()
  const { data: user } = useSession()
  const [selected, setSelected] = useState<string | undefined>(
    () => new URLSearchParams(window.location.search).get('site') ?? undefined,
  )
  const [query, setQuery] = useState('')
  const sites = data?.sites ?? []
  const filtered = sites.filter((s) =>
    [s.road, s.city, s.landmark].join(' ').toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <>
      <Heading
        title="Live Road Map"
        description="Select a road from the list to centre the map or open its history."
      >
        {(!user || user.role === 'CITIZEN') && (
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
        <div className="grid lg:grid-cols-[1fr_300px] gap-5">
          <div className="panel">
            <RoadMap sites={sites} selected={sites.find((s) => s.id === selected)} />
          </div>
          <section className="panel">
            <div className="panel-head border-b border-line">
              <h3>Road sites</h3>
              <span className="text-sm text-muted">{sites.length.toLocaleString('en-IN')}</span>
            </div>
            {sites.length ? (
              <div className="p-4">
                <input
                  aria-label="Filter road sites"
                  className="border border-line rounded-lg w-full p-2 text-sm mb-3"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Road, city or landmark"
                />
                {!filtered.length && <p className="text-sm text-muted">No matching sites.</p>}
                {selected && (
                  <Link
                    className="text-link text-sm font-medium block p-2"
                    to={'/road-history?site=' + selected}
                  >
                    Open selected road history →
                  </Link>
                )}
                {filtered.map((s) => (
                  <button
                    key={s.id}
                    aria-pressed={selected === s.id}
                    onClick={() => setSelected(selected === s.id ? undefined : s.id)}
                    className="text-left block w-full p-3 rounded-lg text-sm hover:bg-soft aria-pressed:bg-soft"
                  >
                    {s.road}, {s.city}
                    <span className="block text-muted">
                      {s.latitude.toFixed(5)}, {s.longitude.toFixed(5)}
                      {s.origin === 'seeded' && ' · Demo seed'}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <Empty
                title="No sites recorded"
                icon={<MapPin size={30} />}
                description="Locations will appear here when road reports are available."
              />
            )}
          </section>
        </div>
      )}
    </>
  )
}
