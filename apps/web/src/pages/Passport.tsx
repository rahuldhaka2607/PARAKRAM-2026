import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, FileDown, Shield } from 'lucide-react'
import type { PublicHistory } from '@roadwatch/contracts'
import { api } from '@/lib/session'
import { useI18n } from '@/lib/i18n'
import { Heading, Failure, Loading, Empty } from '@/components/Common'
import { RoadPassportPanel } from '@/components/PassportPanel'
import { Button } from '@/components/ui/button'
import { dateTime } from '@/lib/utils'

export default function Passport() {
  const { id } = useParams<{ id: string }>()
  const { t, lang, roadLabel } = useI18n()
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['passport', id],
    enabled: Boolean(id),
    queryFn: () => api<PublicHistory>('/sites/' + id + '/passport'),
  })

  return (
    <div className="grid gap-5">
      <Heading
        title={
          data
            ? `${lang === 'hi' ? 'डिजिटल रोड पासपोर्ट' : 'Digital Road Passport'} · ${data.summary.road}`
            : lang === 'hi'
              ? 'डिजिटल रोड पासपोर्ट'
              : 'Digital Road Passport'
        }
        description={
          lang === 'hi'
            ? 'नागरिक व्यक्तिगत पहचान और निजी साक्ष्य फ़ाइलों की सुरक्षा करते हुए सार्वजनिक पारदर्शिता रिकॉर्ड।'
            : 'Public road history protecting citizen PII and private inspection files.'
        }
      >
        <div className="flex flex-wrap gap-2">
          {id && (
            <Button size="sm" className="max-w-full whitespace-normal h-auto py-1.5" asChild>
              <a href={`/api/sites/${id}/report.pdf`} target="_blank" rel="noopener noreferrer">
                <FileDown size={15} />
                {t('download_public_pdf')}
              </a>
            </Button>
          )}
          <Button variant="outline" size="sm" asChild>
            <Link to={id ? '/road-history?site=' + id : '/road-history'}>
              <ArrowLeft size={15} />
              {lang === 'hi' ? 'पूर्ण समयरेखा देखें' : 'Full timeline view'}
            </Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to={'/live-map?site=' + id}>{t('live_map')}</Link>
          </Button>
        </div>
      </Heading>

      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : !data ? (
        <Empty
          icon={<Shield size={32} />}
          title="Road passport unavailable"
          description="Select a tracked road segment from the map or road history."
        />
      ) : (
        <>
          <RoadPassportPanel data={data} standalone />
          <section className="panel p-5 sm:p-6 grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-base">
                {lang === 'hi'
                  ? 'मरम्मत और निरीक्षण का घटनाक्रम'
                  : 'Chronological repair & inspection log'}
              </h3>
              <span className="text-xs text-muted">
                {data.timeline.length} {lang === 'hi' ? 'सार्वजनिक घटनाएँ' : 'public event(s)'}
              </span>
            </div>
            {data.timeline.length ? (
              <ol>
                {data.timeline.map((event) => (
                  <li
                    key={event.id}
                    className="ml-2 pl-6 relative border-l border-line pb-5 last:pb-1 last:border-transparent"
                  >
                    <span
                      className={
                        'absolute -left-1.5 top-1.5 size-3 rounded-full ring-4 ring-soft ' +
                        (event.kind === 'RECURRENCE_CONFIRMATION'
                          ? 'bg-red-500'
                          : event.kind === 'INSPECTION_RESULT'
                            ? 'bg-emerald-500'
                            : 'bg-primary')
                      }
                    />
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold">{roadLabel(event.title)}</h4>
                        <p className="text-muted text-xs mt-0.5">
                          {dateTime(event.time)} ·{' '}
                          {lang === 'hi' ? 'जिम्मेदार भूमिका' : 'Responsible role:'}{' '}
                          <b className="text-ink">{roadLabel(event.role)}</b>
                        </p>
                      </div>
                      <span className="tag">{roadLabel(event.status)}</span>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-muted">No recorded events yet.</p>
            )}
          </section>
        </>
      )}
    </div>
  )
}
