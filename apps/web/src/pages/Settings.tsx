import { useSession } from '@/lib/session'
import { Profile } from './Profile'
import { useTheme } from '@/lib/theme'
import { useHealth } from '@/lib/queries'
import { Button } from '@/components/ui/button'
import { Check, Moon, Sun, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Heading } from '@/components/Common'
export default function Settings() {
  const { data: user } = useSession()
  const { dark, toggle } = useTheme()
  const { data, isPending, refetch, isFetching } = useHealth()
  return (
    <>
      <Heading
        title="Profile & Settings"
        description="Manage your display preferences and check service availability."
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
              <h3 className="font-semibold">Guest profile</h3>
              <p className="text-muted text-sm mt-1 mb-3">
                Log in to edit your personal details and track complaints.
              </p>
              <Link to="/login" className="text-link font-semibold text-sm">
                View sign-in options
              </Link>
            </div>
          </div>
        )}
        <section className="panel p-6">
          <h3 className="font-semibold">Appearance</h3>
          <p className="text-muted text-sm mt-1 mb-4">Your choice is saved on this browser.</p>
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
                {d ? 'Dark' : 'Light'}
                {d === dark && <Check />}
              </Button>
            ))}
          </div>
        </section>
        <section className="panel p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Service status</h3>
            <Button variant="ghost" size="sm" disabled={isFetching} onClick={() => void refetch()}>
              {isFetching ? 'Checking…' : 'Refresh'}
            </Button>
          </div>
          {(['database', 'storage', 'vision'] as const).map((key, i) => (
            <div className="flex gap-3 justify-between text-sm mt-4" key={key}>
              <span>{['Road database', 'Image storage', 'Vision service'][i]}</span>
              <span className="flex items-center gap-2">
                <span
                  className={'size-2 rounded-full ' + (data?.[key] ? 'bg-success' : 'bg-warning')}
                />
                {isPending ? 'Checking…' : data?.[key] ? 'Available' : 'Unavailable'}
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
