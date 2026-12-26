import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  FileDown,
  MapPin,
  Search,
  Shield,
  ShieldAlert,
  Clock,
  ExternalLink,
  Route,
} from 'lucide-react'
import type { PublicTrackResponse } from '@roadwatch/contracts'
import { api } from '@/lib/session'
import { useI18n } from '@/lib/i18n'
import { dateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Empty, Failure, Heading, Loading } from '@/components/Common'
import { formatInr, healthToneClass } from '@/components/HealthAndRiskCard'

export default function Track() {
  const { t, lang, statusLabel, severityLabel, categoryLabel, healthBandLabel } = useI18n()
  const [params, setParams] = useSearchParams()
  const urlQ = params.get('q') ?? ''
  const [input, setInput] = useState(urlQ)

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['public-track', urlQ],
    queryFn: () =>
      api<PublicTrackResponse>(
        urlQ ? '/track?q=' + encodeURIComponent(urlQ) : '/track',
      ),
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    const clean = input.trim()
    setParams(clean ? { q: clean } : {})
  }

  return (
    <div className="grid gap-5 min-w-0">
      <Heading title={t('track_title')} description={t('track_desc')}>
        <Button variant="outline" size="sm" asChild>
          <Link to="/road-history">{t('nav_road_history')}</Link>
        </Button>
      </Heading>

      <section className="panel p-4 sm:p-5 min-w-0">
        <form onSubmit={submit} className="flex flex-wrap gap-3 items-center">
          <label className="relative flex-1 min-w-[200px] max-sm:basis-full">
            <span className="sr-only">{t('track_placeholder')}</span>
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
            />
            <input
              aria-label={t('track_placeholder')}
              className="control !pl-9"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={lang === 'hi' ? 'शिकायत आईडी या सड़क' : 'Complaint ID or road'}
            />
          </label>
          <Button type="submit">{t('track_search_btn')}</Button>
          {urlQ && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setInput('')
                setParams({})
              }}
            >
              {t('reset_filters')}
            </Button>
          )}
        </form>
        <p className="text-xs text-muted mt-3">
          {lang === 'hi'
            ? 'सार्वजनिक दृश्य: शिकायतकर्ता की व्यक्तिगत पहचान, ईमेल, आंतरिक टिप्पणियाँ और निजी साक्ष्य फ़ोटो गोपनीय रखे जाते हैं।'
            : 'Public notice: Reporter names, emails, private photographs, and internal staff notes are omitted.'}
        </p>
      </section>

      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : !data?.results.length ? (
        <section className="panel">
          <Empty
            icon={<Route size={34} />}
            title={lang === 'hi' ? 'कोई सार्वजनिक रिकॉर्ड नहीं मिला' : 'No matching public record found'}
            description={
              lang === 'hi'
                ? 'कृपया शिकायत आईडी, सड़क आईडी (RW-…) या सड़क के नाम से पुनः प्रयास करें।'
                : 'Check your Complaint ID, Road Segment ID (RW-…), or road name and try again.'
            }
          />
        </section>
      ) : (
        <div className="grid gap-4 min-w-0">
          {data.results.map((item) => (
            <article key={item.complaintId} className="panel p-5 grid gap-4 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="grid gap-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tag font-mono">{item.trackingCode}</span>
                    <span className="tag font-mono">{item.roadCode}</span>
                    {item.origin === 'seeded' && (
                      <span className="tag">{lang === 'hi' ? 'डेमो नमूना' : 'Demo seed'}</span>
                    )}
                  </div>
                  <h3 className="font-semibold text-base sm:text-lg mt-1">
                    {item.road}, {item.city}
                  </h3>
                  <p className="text-xs text-muted flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={13} />
                      {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
                    </span>
                    {item.landmark && <span>· {item.landmark}</span>}
                    {item.direction && <span>· {item.direction}</span>}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 items-center">
                  <span className="tag">{categoryLabel(item.category)}</span>
                  <span className="tag">{severityLabel(item.severity)}</span>
                  <span className="tag">{statusLabel(item.status)}</span>
                  <span className={'tag ' + healthToneClass(item.healthScore)}>
                    <Shield size={12} className="mr-1" />
                    {item.healthScore !== null
                      ? `${item.healthScore}/100 · ${healthBandLabel(item.healthLabel)}`
                      : healthBandLabel(item.healthLabel)}
                  </span>
                </div>
              </div>

              {item.warrantyReviewRequired && (
                <div className="rounded-lg border border-amber-400 bg-amber-50/85 dark:bg-amber-950/40 dark:border-amber-700 px-3.5 py-2.5 text-xs font-semibold text-amber-950 dark:text-amber-100 flex items-center gap-2">
                  <ShieldAlert size={15} className="shrink-0" />
                  <span>{t('potential_warranty_review')}</span>
                </div>
              )}

              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-surface rounded-xl border border-line p-3.5">
                <div>
                  <dt className="text-muted">{lang === 'hi' ? 'दर्ज तिथि' : 'Reported date'}</dt>
                  <dd className="font-medium mt-0.5">{dateTime(item.reportedAt)}</dd>
                </div>
                <div>
                  <dt className="text-muted">{lang === 'hi' ? 'ठेकेदार' : 'Assigned contractor'}</dt>
                  <dd className="font-medium mt-0.5">
                    {item.contractorName ?? (lang === 'hi' ? 'नियुक्त नहीं' : 'Not yet assigned')}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">{lang === 'hi' ? 'दर्ज टिकाऊपन' : 'Observed durability'}</dt>
                  <dd className="font-medium mt-0.5">
                    {item.observedDurabilityLabel ??
                      (item.confirmedRecurrence
                        ? lang === 'hi'
                          ? 'पुनरावृत्ति पुष्ट'
                          : 'Confirmed recurrence'
                        : lang === 'hi'
                          ? 'कोई पुनरावृत्ति नहीं'
                          : 'No recurrence recorded')}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">{lang === 'hi' ? 'शिकायत पर दर्ज व्यय' : 'Case expenditure'}</dt>
                  <dd className="font-medium mt-0.5">
                    {item.recordedExpenditureInr > 0
                      ? formatInr(item.recordedExpenditureInr)
                      : lang === 'hi'
                        ? 'उपलब्ध नहीं'
                        : 'Not recorded'}
                  </dd>
                </div>
              </dl>

              {item.milestones.length > 0 && (
                <div className="grid gap-1.5">
                  <h4 className="text-xs font-semibold text-muted uppercase tracking-wider flex items-center gap-1.5">
                    <Clock size={12} />
                    {lang === 'hi' ? 'सार्वजनिक प्रगति चरण' : 'Public milestones'}
                  </h4>
                  <ul className="grid sm:grid-cols-2 gap-2 text-xs">
                    {item.milestones.map((m, idx) => (
                      <li
                        key={idx}
                        className="rounded-lg border border-line bg-card px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <span className="font-medium">{m.title}</span>
                        <span className="text-muted shrink-0">{dateTime(m.time)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap gap-2.5 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="max-w-full whitespace-normal h-auto py-1.5"
                  asChild
                >
                  <Link to={item.passportPath}>
                    <ExternalLink size={14} />
                    {t('public_passport_btn')}
                  </Link>
                </Button>
                <Button
                  size="sm"
                  className="max-w-full whitespace-normal h-auto py-1.5"
                  asChild
                >
                  <a href={item.publicPdfPath} target="_blank" rel="noopener noreferrer">
                    <FileDown size={14} />
                    {t('download_public_pdf')}
                  </a>
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
