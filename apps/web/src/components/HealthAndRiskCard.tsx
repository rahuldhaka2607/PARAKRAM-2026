import { useI18n } from '@/lib/i18n'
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
  const { lang, roadLabel, healthBandLabel } = useI18n()
  return (
    <section
      aria-label={lang === 'hi' ? 'सड़क स्वास्थ्य अंक का विवरण' : 'Road health score explanation'}
      className="rounded-xl border border-line bg-surface p-3.5 sm:p-4 grid gap-3 text-xs sm:text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp size={16} className="text-link shrink-0" />
          <span className="font-semibold">
            {lang === 'hi' ? 'रिपोर्ट आधारित सड़क स्वास्थ्य अंक' : 'Report-based road health score:'}{' '}
            {breakdown.score !== null
              ? `${breakdown.score}/100`
              : lang === 'hi'
                ? 'अपर्याप्त डेटा'
                : 'Insufficient data'}
          </span>
        </div>
        <span className={'tag ' + healthToneClass(breakdown.score)}>
          {healthBandLabel(breakdown.label)}
        </span>
      </div>

      <p className="text-xs text-muted">
        {lang === 'hi' ? 'डेटा उपलब्धता' : 'Coverage:'}{' '}
        <b>
          {lang === 'hi'
            ? roadLabel(breakdown.coverageStatus)
            : breakdown.coverageStatus.toLowerCase()}
        </b>{' '}
        · {lang === 'hi' ? 'सक्रिय भार' : 'Active factor weight:'} {breakdown.activeWeightTotal}% ·{' '}
        {lang === 'hi' ? 'हटाई गई डुप्लिकेट रिपोर्ट' : 'Duplicate reports excluded:'}{' '}
        {breakdown.duplicateReportsExcluded}
      </p>

      {!compact && (
        <div className="grid gap-2 border-t border-line pt-2.5">
          {breakdown.factors.map((f) => (
            <div key={f.key} className="grid gap-1 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-ink">
                  {roadLabel(f.label)} ({lang === 'hi' ? 'निर्धारित' : 'config'} {f.configuredWeight}
                  %
                  {f.available
                    ? f.effectiveWeight !== f.configuredWeight
                      ? `, ${lang === 'hi' ? 'प्रभावी' : 'effective'} ${f.effectiveWeight}%`
                      : ''
                    : lang === 'hi'
                      ? ', डेटा नहीं'
                      : ', missing data'}
                  )
                </span>
                <span className="font-semibold">
                  {f.available && f.rawScore !== null
                    ? `${f.rawScore}/100 (+${f.contribution ?? 0} ${lang === 'hi' ? 'अंक' : 'pts'})`
                    : lang === 'hi'
                      ? 'अंक उपलब्ध नहीं'
                      : 'Not scored'}
                </span>
              </div>
              <p className="text-muted">
                {lang === 'hi' && breakdown.coverageStatus === 'INSUFFICIENT'
                  ? 'अंक देने के लिए पर्याप्त प्रमाण नहीं हैं।'
                  : roadLabel(f.summary)}
              </p>
            </div>
          ))}
        </div>
      )}

      <p className="text-[11px] text-muted flex items-start gap-1.5 border-t border-line pt-2">
        <Info size={13} className="shrink-0 mt-0.5" />
        <span>
          {lang === 'hi'
            ? 'यह रिपोर्ट पर आधारित प्रारंभिक संकेतक है। यह प्रमाणित इंजीनियरिंग आकलन नहीं है।'
            : breakdown.disclaimer}
        </span>
      </p>
    </section>
  )
}

export function InspectionRiskExplainCard({ risk }: { risk: InspectionRiskInfo }) {
  const { lang, roadLabel } = useI18n()
  return (
    <section
      aria-label={lang === 'hi' ? 'निरीक्षण जोखिम का विवरण' : 'Inspection risk explanation'}
      className="rounded-xl border border-line bg-surface p-3.5 sm:p-4 grid gap-3 text-xs sm:text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert size={16} className="text-amber-700 dark:text-amber-300 shrink-0" />
          <span className="font-semibold">
            {lang === 'hi' ? 'निरीक्षण जोखिम अंक' : 'Inspection risk score:'} {risk.score}/100
          </span>
        </div>
        <span className={'tag ' + riskToneClass(risk.level)}>{roadLabel(risk.level)}</span>
      </div>

      <p className="text-xs text-ink">
        {lang === 'hi'
          ? risk.score > 0
            ? 'मुख्य कारक · ' +
              risk.factors
                .filter((f) => f.points > 0)
                .sort((a, b) => b.points - a.points)
                .slice(0, 3)
                .map((f) => roadLabel(f.label))
                .join(', ')
            : 'कोई सक्रिय क्षति, लंबित पुनरावृत्ति या विलंबित कार्य नहीं है।'
          : risk.summary}
      </p>

      <div className="grid gap-2 border-t border-line pt-2.5">
        {risk.factors.map((f) => (
          <div key={f.key} className="grid gap-0.5 text-xs">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="font-medium text-ink">{roadLabel(f.label)}</span>
              <span className="font-semibold">
                {f.points}/{f.maxPoints} {lang === 'hi' ? 'अंक' : 'pts'}
              </span>
            </div>
            <p className="text-muted">{roadLabel(f.evidence)}</p>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-muted flex items-start gap-1.5 border-t border-line pt-2">
        <Info size={13} className="shrink-0 mt-0.5" />
        <span>
          {lang === 'hi'
            ? 'यह छह कारकों पर आधारित नियमों से निकला जोखिम अंक है। यह मशीन लर्निंग का पूर्वानुमान नहीं है।'
            : risk.methodologyNote}
        </span>
      </p>
    </section>
  )
}
