import { useSession } from '@/lib/session'
import { Profile } from './Profile'
import { useTheme } from '@/lib/theme'
import { useI18n } from '@/lib/i18n'
import { useHealth } from '@/lib/queries'
import { Button } from '@/components/ui/button'
import { Check, Languages, Moon, Sun, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Heading } from '@/components/Common'
export default function Settings() {
  const { data: user } = useSession()
  const { dark, toggle } = useTheme()
  const { lang, setLang, t } = useI18n()
  const { data, isPending, refetch, isFetching } = useHealth()
  return (
    <>
      <Heading
        title={t('nav_settings')}
        description={
          lang === 'hi'
            ? 'अपनी भाषा, दिखावट और सेवा उपलब्धता प्रबंधित करें।'
            : 'Manage your display preferences and check service availability.'
        }
      />
      <div className="grid gap-5 max-w-3xl">
        {user ? (
          <Profile key={user.id} user={user} />
        ) : (
          <div className="panel p-6 flex gap-4 items-start">
            <span className="bg-soft p-3 rounded-full text-link">
              <UserRound />
            </span>
            <div>
              <h3 className="font-semibold">{t('guest_profile')}</h3>
              <p className="text-muted text-sm mt-1 mb-3">{t('guest_profile_desc')}</p>
              <Link to="/login" className="text-link font-semibold text-sm">
                {t('view_signin')}
              </Link>
            </div>
          </div>
        )}
        <section className="panel p-6">
          <h3 className="font-semibold flex items-center gap-2">
            <Languages size={17} className="text-link" />
            {t('language_heading')}
          </h3>
          <p className="text-muted text-sm mt-1 mb-4">{t('language_desc')}</p>
          <div className="flex flex-wrap gap-3">
            {[
              { code: 'en' as const, label: 'English' },
              { code: 'hi' as const, label: 'हिन्दी (Hindi)' },
            ].map((opt) => (
              <Button
                key={opt.code}
                type="button"
                aria-pressed={lang === opt.code}
                variant={lang === opt.code ? 'default' : 'outline'}
                onClick={() => setLang(opt.code)}
              >
                {opt.label}
                {lang === opt.code && <Check />}
              </Button>
            ))}
          </div>
        </section>
        <section className="panel p-6">
          <h3 className="font-semibold">{t('appearance')}</h3>
          <p className="text-muted text-sm mt-1 mb-4">{t('appearance_desc')}</p>
          <div className="flex gap-3">
            {[false, true].map((d) => (
              <Button
                key={String(d)}
                aria-pressed={d === dark}
                variant={d === dark ? 'default' : 'outline'}
                onClick={() => {
                  if (d !== dark) toggle()
                }}
              >
                {d ? <Moon /> : <Sun />}
                {d ? t('dark') : t('light')}
                {d === dark && <Check />}
              </Button>
            ))}
          </div>
        </section>
        <section className="panel p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">{t('service_status')}</h3>
            <Button variant="ghost" size="sm" disabled={isFetching} onClick={() => void refetch()}>
              {isFetching ? t('checking') : t('refresh')}
            </Button>
          </div>
          {(['database', 'storage', 'vision'] as const).map((key, i) => (
            <div className="flex gap-3 justify-between text-sm mt-4" key={key}>
              <span>
                {lang === 'hi'
                  ? ['सड़क डेटाबेस', 'इमेज स्टोरेज', 'विज़न सेवा'][i]
                  : ['Road database', 'Image storage', 'Vision service'][i]}
              </span>
              <span className="flex items-center gap-2">
                <span
                  className={'size-2 rounded-full ' + (data?.[key] ? 'bg-success' : 'bg-warning')}
                />
                {isPending ? t('checking') : data?.[key] ? t('available') : t('unavailable')}
              </span>
            </div>
          ))}
          <div className="mt-5 text-xs sm:text-sm text-muted grid gap-1.5 border-t border-line pt-4">
            <p>
              Image quality, visual alignment &amp; reuse hashing:{' '}
              <strong className="text-ink">
                {data?.visionDetails?.ready
                  ? `Active (OpenCV ${data.visionDetails.opencv ?? 'enabled'})`
                  : data?.vision
                    ? 'Active'
                    : 'Unavailable (manual reporting remains active)'}
              </strong>
            </p>
            <p>
              Automated road-damage detector:{' '}
              <strong className="text-ink">
                {data?.visionDetails?.detectorLoaded && data.visionDetails.model
                  ? `${data.visionDetails.model.name} v${data.visionDetails.model.version} (${data.visionDetails.model.licence})`
                  : 'Not configured (detection unavailable; manual selection active)'}
              </strong>
            </p>
          </div>
        </section>
      </div>
    </>
  )
}
