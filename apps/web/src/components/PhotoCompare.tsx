import { useEffect, useState, type PointerEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  AlertTriangle,
  Columns2,
  Expand,
  Info,
  Layers,
  Minimize2,
  RefreshCw,
  RotateCcw,
  SplitSquareHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import type { PhotoComparisonResult } from '@roadwatch/contracts'
import { api } from '@/lib/session'
import { dateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'

export type ComparablePhoto = {
  id: string
  label: string
  kind: 'ORIGINAL' | 'REPAIR' | 'RECURRENCE' | 'EVIDENCE'
  capturedAt: string
}

type ViewMode = 'slider' | 'side-by-side' | 'diff'

export function PhotoCompare({
  caseId,
  photos,
  initialBeforeId,
  initialAfterId,
  onClose,
}: {
  caseId: string
  photos: ComparablePhoto[]
  initialBeforeId?: string
  initialAfterId?: string
  onClose?: () => void
}) {
  const [beforeId, setBeforeId] = useState(initialBeforeId ?? photos[0]?.id ?? '')
  const [afterId, setAfterId] = useState(
    initialAfterId ?? photos.find((p) => p.id !== (initialBeforeId ?? photos[0]?.id))?.id ?? '',
  )
  const [mode, setMode] = useState<ViewMode>('slider')
  const [slider, setSlider] = useState(50)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [draggingPan, setDraggingPan] = useState<{ x: number; y: number } | null>(null)
  const [fullscreen, setFullscreen] = useState(false)

  const compare = useMutation({
    mutationFn: ({ beforeImageId, afterImageId }: { beforeImageId: string; afterImageId: string }) =>
      api<PhotoComparisonResult>('/cases/' + caseId + '/compare', 'POST', {
        beforeImageId,
        afterImageId,
      }),
  })

  useEffect(() => {
    if (beforeId && afterId && beforeId !== afterId) {
      compare.mutate({ beforeImageId: beforeId, afterImageId: afterId })
    }
    // Only re-run automatically when selected photo pair changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseId, beforeId, afterId])

  useEffect(() => {
    if (!fullscreen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fullscreen])

  if (photos.length < 2) {
    return null
  }

  const beforePhoto = photos.find((p) => p.id === beforeId) ?? photos[0]
  const afterPhoto = photos.find((p) => p.id === afterId) ?? photos[1]
  const compData = compare.data

  function resetViewport() {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }

  function startPan(e: PointerEvent<HTMLDivElement>) {
    if (zoom <= 1) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDraggingPan({ x: e.clientX - pan.x, y: e.clientY - pan.y })
  }

  function movePan(e: PointerEvent<HTMLDivElement>) {
    if (!draggingPan || zoom <= 1) return
    setPan({ x: e.clientX - draggingPan.x, y: e.clientY - draggingPan.y })
  }

  function endPan() {
    setDraggingPan(null)
  }

  const transformStyle = {
    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
    transformOrigin: 'center center',
    transition: draggingPan ? 'none' : 'transform 120ms ease-out',
  }

  const containerClass = fullscreen
    ? 'fixed inset-0 z-50 bg-card p-4 sm:p-6 overflow-y-auto grid gap-4 content-start'
    : 'rounded-xl border border-line bg-surface p-4 grid gap-4'

  return (
    <section
      aria-label="Before and after photograph comparison"
      role={fullscreen ? 'dialog' : undefined}
      aria-modal={fullscreen || undefined}
      className={containerClass}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-semibold text-sm sm:text-base">Before &amp; after photo comparison</h4>
          <p className="text-xs text-muted">
            Inspect original, repair completion, and recurrence photographs with OpenCV alignment.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setFullscreen((v) => !v)}
          >
            {fullscreen ? <Minimize2 size={14} /> : <Expand size={14} />}
            {fullscreen ? 'Exit full screen' : 'Full screen'}
          </Button>
          {onClose && (
            <Button type="button" size="sm" variant="ghost" onClick={onClose}>
              Close
            </Button>
          )}
        </div>
      </div>

      <div className="form-grid">
        <label className="grid gap-1 text-xs">
          <span className="text-muted font-medium">Before / baseline photo</span>
          <select
            className="control"
            value={beforeId}
            onChange={(e) => {
              const next = e.target.value
              setBeforeId(next)
              if (next === afterId) {
                const alt = photos.find((p) => p.id !== next)
                if (alt) setAfterId(alt.id)
              }
            }}
          >
            {photos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} ({dateTime(p.capturedAt)})
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs">
          <span className="text-muted font-medium">After / comparison photo</span>
          <select
            className="control"
            value={afterId}
            onChange={(e) => {
              const next = e.target.value
              setAfterId(next)
              if (next === beforeId) {
                const alt = photos.find((p) => p.id !== next)
                if (alt) setBeforeId(alt.id)
              }
            }}
          >
            {photos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} ({dateTime(p.capturedAt)})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Comparison view mode">
          <Button
            type="button"
            size="sm"
            variant={mode === 'slider' ? 'default' : 'outline'}
            onClick={() => setMode('slider')}
          >
            <SplitSquareHorizontal size={14} />
            Slider
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === 'side-by-side' ? 'default' : 'outline'}
            onClick={() => setMode('side-by-side')}
          >
            <Columns2 size={14} />
            Side by side
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === 'diff' ? 'default' : 'outline'}
            disabled={!compData?.aligned || !compData?.diffOverlayDataUrl}
            onClick={() => setMode('diff')}
          >
            <Layers size={14} />
            Aligned change highlight
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Zoom and pan">
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Zoom out"
            disabled={zoom <= 1}
            onClick={() => {
              const next = Math.max(1, Number((zoom - 0.5).toFixed(1)))
              setZoom(next)
              if (next === 1) setPan({ x: 0, y: 0 })
            }}
          >
            <ZoomOut size={14} />
          </Button>
          <span className="text-xs font-medium px-1.5 min-w-12 text-center">{zoom.toFixed(1)}×</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Zoom in"
            disabled={zoom >= 3.5}
            onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.5).toFixed(1))))}
          >
            <ZoomIn size={14} />
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={resetViewport}>
            <RotateCcw size={13} />
            Reset
          </Button>
        </div>
      </div>

      {mode === 'slider' && (
        <div className="grid gap-2">
          <div
            onPointerDown={startPan}
            onPointerMove={movePan}
            onPointerUp={endPan}
            onPointerCancel={endPan}
            className={
              'relative w-full overflow-hidden rounded-lg border border-line bg-black/90 select-none ' +
              (fullscreen ? 'h-[62vh] min-h-72' : 'h-72 sm:h-96') +
              (zoom > 1 ? ' cursor-grab active:cursor-grabbing' : '')
            }
          >
            <img
              src={'/api/images/' + beforePhoto.id}
              alt={beforePhoto.label}
              draggable={false}
              style={transformStyle}
              className="absolute inset-0 w-full h-full object-contain"
            />
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 0 0 ${slider}%)` }}
            >
              <img
                src={'/api/images/' + afterPhoto.id}
                alt={afterPhoto.label}
                draggable={false}
                style={transformStyle}
                className="absolute inset-0 w-full h-full object-contain"
              />
            </div>
            <div
              aria-hidden="true"
              className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)] pointer-events-none"
              style={{ left: `${slider}%` }}
            >
              <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white text-slate-900 px-2 py-1 text-[11px] font-bold shadow">
                ⇆
              </span>
            </div>
            <span className="absolute left-2 top-2 rounded bg-black/70 px-2 py-0.5 text-[11px] text-white">
              Before: {beforePhoto.label}
            </span>
            <span className="absolute right-2 top-2 rounded bg-black/70 px-2 py-0.5 text-[11px] text-white">
              After: {afterPhoto.label}
            </span>
          </div>
          <label className="flex items-center gap-3 text-xs">
            <span className="text-muted shrink-0">Comparison slider ({slider}%)</span>
            <input
              type="range"
              min={0}
              max={100}
              value={slider}
              aria-label="Draggable comparison slider"
              onChange={(e) => setSlider(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </label>
        </div>
      )}

      {mode === 'side-by-side' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { caption: `Before · ${beforePhoto.label}`, photo: beforePhoto },
            { caption: `After · ${afterPhoto.label}`, photo: afterPhoto },
          ].map((panel) => (
            <figure
              key={panel.photo.id + panel.caption}
              className="rounded-lg border border-line bg-card overflow-hidden grid"
            >
              <div
                onPointerDown={startPan}
                onPointerMove={movePan}
                onPointerUp={endPan}
                onPointerCancel={endPan}
                className={
                  'relative overflow-hidden bg-black/90 ' +
                  (fullscreen ? 'h-[55vh] min-h-64' : 'h-64 sm:h-80') +
                  (zoom > 1 ? ' cursor-grab active:cursor-grabbing' : '')
                }
              >
                <img
                  src={'/api/images/' + panel.photo.id}
                  alt={panel.caption}
                  draggable={false}
                  style={transformStyle}
                  className="w-full h-full object-contain"
                />
              </div>
              <figcaption className="px-3 py-2 text-xs font-medium border-t border-line">
                {panel.caption} · {dateTime(panel.photo.capturedAt)}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {mode === 'diff' && compData?.aligned && compData.diffOverlayDataUrl && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <figure className="rounded-lg border border-line bg-card overflow-hidden grid">
            <div className="relative overflow-hidden bg-black/90 h-64 sm:h-80">
              <img
                src={'/api/images/' + beforePhoto.id}
                alt={`Reference: ${beforePhoto.label}`}
                style={transformStyle}
                className="w-full h-full object-contain"
              />
            </div>
            <figcaption className="px-3 py-2 text-xs font-medium border-t border-line">
              Reference before frame · {beforePhoto.label}
            </figcaption>
          </figure>
          <figure className="rounded-lg border border-line bg-card overflow-hidden grid">
            <div className="relative overflow-hidden bg-black/90 h-64 sm:h-80">
              <img
                src={compData.diffOverlayDataUrl}
                alt="Aligned surface appearance differences"
                style={transformStyle}
                className="w-full h-full object-contain"
              />
            </div>
            <figcaption className="px-3 py-2 text-xs font-medium border-t border-line">
              Warped alignment + visible appearance diff ({compData.changedAreaPercent ?? 0}%)
            </figcaption>
          </figure>
        </div>
      )}

      <div className="rounded-lg border border-line bg-card p-3 text-xs grid gap-1.5">
        {compare.isPending ? (
          <p className="text-muted flex items-center gap-2">
            <RefreshCw size={13} className="animate-spin" />
            Running OpenCV feature matching and viewpoint compatibility check…
          </p>
        ) : compare.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-amber-800 dark:text-amber-300">
            <span className="flex items-center gap-1.5">
              <AlertTriangle size={14} className="shrink-0" />
              {compare.error instanceof Error
                ? compare.error.message
                : 'Automatic alignment is unavailable. Manual slider and side-by-side comparison remain ready.'}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => compare.mutate({ beforeImageId: beforeId, afterImageId: afterId })}
            >
              <RefreshCw size={12} />
              Retry alignment
            </Button>
          </div>
        ) : compData ? (
          <>
            <p className="font-medium text-ink">
              {compData.aligned
                ? 'Geometric alignment ready'
                : 'Manual comparison recommended (' + compData.alignmentStatus.toLowerCase().replace(/_/g, ' ') + ')'}
            </p>
            <p className="text-muted">{compData.compatibilityNote}</p>
            <p className="text-muted">
              Matches: {compData.metrics.goodMatches} · Inliers: {compData.metrics.inliers} (
              {Math.round(compData.metrics.inlierRatio * 100)}%) · Brightness delta:{' '}
              {compData.metrics.brightnessDelta}
              {compData.aligned ? ` · Overlap: ${compData.metrics.overlapPercent}%` : ''}
            </p>
            <p className="text-muted flex items-start gap-1.5 pt-1 border-t border-line">
              <Info size={13} className="shrink-0 mt-0.5" />
              <span>{compData.disclaimer}</span>
            </p>
          </>
        ) : null}
      </div>
    </section>
  )
}
