import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
export function Brand({
  compact = false,
  inverse = false,
}: {
  compact?: boolean
  inverse?: boolean
}) {
  return (
    <Link to="/" aria-label="RoadWatch AI home" className={cn('brand', inverse && 'brand-inverse')}>
      <img src="/road.svg" width="40" height="40" alt="" />
      {!compact && (
        <span>
          RoadWatch <strong>AI</strong>
        </span>
      )}
    </Link>
  )
}
export function Scene({ index }: { index: number }) {
  return (
    <div
      aria-hidden="true"
      className="scene"
      style={{ backgroundPosition: (index % 2 ? '100%' : '0') + ' ' + (index > 1 ? '100%' : '0') }}
    />
  )
}
