import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Circle,
  ExternalLink,
  FileDown,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  StepForward,
} from 'lucide-react'
import type { DemoStoryState } from '@roadwatch/contracts'
import { api, useAction } from '@/lib/session'
import { useI18n } from '@/lib/i18n'
import { dateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { ErrorText } from '@/components/Forms'
import { Failure, Heading, Loading } from '@/components/Common'
import { useToast } from '@/components/Toast'

export default function DemoGuide() {
  const { t, lang } = useI18n()
  const client = useQueryClient()
  const { toast } = useToast()

  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ['demo-story'],
    queryFn: () => api<DemoStoryState>('/demo/story'),
    retry: false,
  })

  const runAction = useAction(async (action: 'reset' | 'next' | 'complete') => {
    const res = await api<DemoStoryState>('/demo/story', 'POST', { action })
    client.setQueryData(['demo-story'], res)
    toast(
      action === 'reset'
        ? 'Demo story reset cleanly'
        : `Guided demo step ${res.currentStep}/7 active`,
      { description: res.summary, tone: 'info' },
    )
    return res
  })

  const hiStepTitles = [
    'नागरिक ने सड़क क्षति की रिपोर्ट की',
    'अधिकारी ने ठेकेदार नियुक्त किया',
    'मरम्मत साक्ष्य, लागत व वारंटी दर्ज की गई',
    'निरीक्षक ने मरम्मत पूर्णता सत्यापित की',
    '18 दिन बाद फिर से क्षति देखी गई',
    'निरीक्षक ने पुनरावृत्ति की पुष्टि की',
    'जवाबदेही डैशबोर्ड और रोड पासपोर्ट अपडेट हुए',
  ]

  return (
    <div className="grid gap-5 min-w-0">
      <Heading title={t('demo_title')} description={t('demo_desc')} />

      {isPending ? (
        <Loading />
      ) : isError || !data?.available ? (
        <section className="panel p-6 grid gap-3">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold">
            <ShieldAlert size={18} />
            {lang === 'hi'
              ? 'डेमो मोड केवल डेवलपमेंट में उपलब्ध है'
              : 'Demonstration workflow unavailable in live / production mode'}
          </div>
          <p className="text-sm text-muted">
            {error instanceof Error
              ? error.message
              : 'Start the workspace with npm run dev:demo to run the isolated fictional demonstration story.'}
          </p>
          {isError && <Failure retry={refetch} />}
        </section>
      ) : (
        <>
          <section className="panel p-5 border-amber-300 bg-amber-50/75 dark:bg-amber-950/30 grid gap-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid gap-1">
                <span className="tag w-fit !bg-amber-200 !text-amber-950 dark:!bg-amber-900 dark:!text-amber-100">
                  {lang === 'hi'
                    ? 'डेवलपमेंट-ओनली प्रदर्शन · अलग काल्पनिक डेटा'
                    : 'Development-Only Demonstration · Isolated Fictional Records'}
                </span>
                <h3 className="font-semibold text-base mt-1">{data.summary}</h3>
                <p className="text-xs text-muted">
                  {lang === 'hi'
                    ? 'रीप्ले करने से केवल इस कहानी के काल्पनिक रिकॉर्ड रीसेट होते हैं; वास्तविक उपयोगकर्ता शिकायतें और लाइव डेटा सुरक्षित रहते हैं।'
                    : 'Replaying resets only isolated fictional scenario records without modifying or deleting real submitted complaints or live dataset data.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={runAction.isPending}
                  onClick={() => runAction.mutate('complete')}
                >
                  <Play size={15} />
                  {lang === 'hi'
                    ? 'पूरी 18-दिन की कहानी चलाएं'
                    : 'Run full 18-day demo story'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={runAction.isPending || data.currentStep >= 7}
                  onClick={() => runAction.mutate('next')}
                >
                  <StepForward size={15} />
                  {lang === 'hi' ? 'अगला चरण बढ़ाएं' : 'Advance next step'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={runAction.isPending}
                  onClick={() => runAction.mutate('reset')}
                >
                  <RotateCcw size={15} />
                  {lang === 'hi' ? 'कहानी रीसेट करें' : 'Reset demo story'}
                </Button>
              </div>
            </div>
            <ErrorText error={runAction.error} />
          </section>

          <section className="panel p-5 grid gap-4 min-w-0">
            <h3 className="font-semibold text-base flex items-center gap-2">
              <Sparkles size={17} className="text-link" />
              {lang === 'hi'
                ? 'चरणबद्ध 18-दिन की पुनरावृत्ति कहानी'
                : '7-Step Guided 18-Day Recurrence Walkthrough'}
            </h3>
            <ol className="grid gap-3">
              {data.steps.map((s) => (
                <li
                  key={s.step}
                  className={
                    'rounded-xl border p-4 flex flex-wrap items-start justify-between gap-3 ' +
                    (s.done ? 'border-blue-300 bg-soft/60 dark:border-blue-800' : 'border-line bg-surface')
                  }
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {s.done ? (
                      <CheckCircle2 size={18} className="text-blue-600 shrink-0 mt-0.5" />
                    ) : (
                      <Circle size={18} className="text-muted shrink-0 mt-0.5" />
                    )}
                    <div className="grid gap-1">
                      <p className="font-semibold text-sm">
                        {lang === 'hi' ? `चरण ${s.step}: ${hiStepTitles[s.step - 1] ?? s.title}` : `Step ${s.step}: ${s.title}`}
                      </p>
                      <p className="text-xs text-muted">{s.description}</p>
                    </div>
                  </div>
                  {s.timestamp && <span className="tag shrink-0">{dateTime(s.timestamp)}</span>}
                </li>
              ))}
            </ol>

            {data.warrantyNotice && (
              <div className="rounded-lg border border-amber-400 bg-amber-100/75 dark:bg-amber-950/40 px-4 py-3 text-xs font-semibold text-amber-950 dark:text-amber-100 flex items-center gap-2">
                <ShieldAlert size={15} className="shrink-0" />
                <span>
                  {lang === 'hi' ? t('potential_warranty_review') : data.warrantyNotice} ·{' '}
                  {lang === 'hi' ? 'दर्ज अंतराल: 18 दिन' : `Observed interval: ${data.observedDurationLabel}`}
                </span>
              </div>
            )}

            {data.links.passport && (
              <div className="flex flex-wrap gap-2.5 pt-2 border-t border-line">
                <Button size="sm" asChild>
                  <Link to={data.links.passport}>
                    <ExternalLink size={14} />
                    {t('public_passport_btn')}
                  </Link>
                </Button>
                {data.links.track && (
                  <Button size="sm" variant="outline" asChild>
                    <Link to={data.links.track}>{t('track_publicly')}</Link>
                  </Button>
                )}
                {data.links.pdfPublic && (
                  <Button size="sm" variant="outline" asChild>
                    <a href={data.links.pdfPublic} target="_blank" rel="noopener noreferrer">
                      <FileDown size={14} />
                      {t('download_public_pdf')}
                    </a>
                  </Button>
                )}
                <Button size="sm" variant="outline" asChild>
                  <Link to={data.links.accountability}>{t('nav_accountability')}</Link>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link to={data.links.notifications}>{t('nav_notifications')}</Link>
                </Button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
