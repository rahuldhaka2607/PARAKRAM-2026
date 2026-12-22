import { Info, ShieldAlert, TrendingUp } from 'lucide-react'
import type { HealthBreakdown, InspectionRiskInfo } from '@roadwatch/contracts'

export function formatInr(amount: number): string {
  return '₹' + Math.round(amount).toLocaleString('en-IN')
}

export function healthToneClass(score: number | null): string {
  if (score === null) return 'whitespace-nowrap !bg-slate-100 !text-slate-700 dark:!bg-slate-800 dark:!text-slate-200'
  if (score >= 85) return 'whitespace-nowrap !bg-green-100 !text-green-800 dark:!bg-green-950/70 dark:!text-green-200'
  if (score >= 70) return 'whitespace-nowrap !bg-teal-100 !text-teal-800 dark:!bg-teal-950/70 dark:!text-teal-200'
  if (score >= 50) return 'whitespace-nowrap !bg-amber-100 !text-amber-900 dark:!bg-amber-950/70 dark:!text-amber-200'
  if (score >= 30) return 'whitespace-nowrap !bg-orange-100 !text-orange-900 dark:!bg-orange-950/70 dark:!text-orange-200'
  return 'whitespace-nowrap !bg-red-100 !text-red-800 dark:!bg-red-950/70 dark:!text-red-200'
}

export function riskToneClass(level: InspectionRiskInfo['level']): string {
  switch (level) {
    case 'CRITICAL':
      return 'whitespace-nowrap !bg-red-100 !text-red-800 dark:!bg-red-950/70 dark:!text-red-200'
    case 'HIGH':
      return 'whitespace-nowrap !bg-orange-100 !text-orange-900 dark:!bg-orange-950/70 dark:!text-orange-200'
    case 'MODERATE':
      return 'whitespace-nowrap !bg-amber-100 !text-amber-900 dark:!bg-amber-950/70 dark:!text-amber-200'
    case 'LOW':
    default:
      return 'whitespace-nowrap !bg-blue-50 !text-blue-800 dark:!bg-blue-950/70 dark:!text-blue-200'
  }
}

export function RoadHealthExplainCard({
  breakdown,
  compact = false,
}: {
  breakdown: HealthBreakdown
  compact?: boolean
}) {
  return (
    <section
      aria-label="Road health score explanation"
      className="rounded-xl border border-line bg-surface p-3.5 sm:p-4 grid gap-3 text-xs sm:text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp size={16} className="text-link shrink-0" />
          <span className="font-semibold">
            Report-based road health score:{' '}
            {breakdown.score !== null ? `${breakdown.score}/100` : 'Insufficient data'}
          </span>
        </div>
        <span className={'tag ' + healthToneClass(breakdown.score)}>{breakdown.label}</span>
      </div>

      <p className="text-xs text-muted">
        Coverage: <b>{breakdown.coverageStatus.toLowerCase()}</b> · Active factor weight:{' '}
        {breakdown.activeWeightTotal}% · Duplicate reports excluded:{' '}
        {breakdown.duplicateReportsExcluded}
      </p>

      {!compact && (
        <div className="grid gap-2 border-t border-line pt-2.5">
          {breakdown.factors.map((f) => (
            <div key={f.key} className="grid gap-1 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink">
                  {f.label} (config {f.configuredWeight}%
                  {f.available
                    ? f.effectiveWeight !== f.configuredWeight
                      ? `, effective ${f.effectiveWeight}%`
                      : ''
                    : ', missing data'}
                  )
                </span>
                <span className="font-semibold">
                  {f.available && f.rawScore !== null
                    ? `${f.rawScore}/100 (+${f.contribution ?? 0} pts)`
                    : 'Not scored'}
                </span>
              </div>
              <p className="text-muted">{f.summary}</p>
            </div>
          ))}
        </div>
      )}

      <p className="text-[11px] text-muted flex items-start gap-1.5 border-t border-line pt-2">
        <Info size={13} className="shrink-0 mt-0.5" />
        <span>{breakdown.disclaimer}</span>
      </p>
    </section>
  )
}

export function InspectionRiskExplainCard({ risk }: { risk: InspectionRiskInfo }) {
  return (
    <section
      aria-label="Inspection risk explanation"
      className="rounded-xl border border-line bg-surface p-3.5 sm:p-4 grid gap-3 text-xs sm:text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert size={16} className="text-amber-700 dark:text-amber-300 shrink-0" />
          <span className="font-semibold">Inspection risk score: {risk.score}/100</span>
        </div>
        <span className={'tag ' + riskToneClass(risk.level)}>{risk.level}</span>
      </div>

      <p className="text-xs text-ink">{risk.summary}</p>

      <div className="grid gap-2 border-t border-line pt-2.5">
        {risk.factors.map((f) => (
          <div key={f.key} className="grid gap-0.5 text-xs">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-medium text-ink">{f.label}</span>
              <span className="font-semibold">
                {f.points}/{f.maxPoints} pts
              </span>
            </div>
            <p className="text-muted">{f.evidence}</p>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-muted flex items-start gap-1.5 border-t border-line pt-2">
        <Info size={13} className="shrink-0 mt-0.5" />
        <span>{risk.methodologyNote}</span>
      </p>
    </section>
  )
}
