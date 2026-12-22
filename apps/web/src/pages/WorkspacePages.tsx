import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Map,
  Camera,
  MapPin,
  Text,
  Info,
  ShieldCheck,
  HardHat,
  History,
  Files,
  Repeat2,
  Lock,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Heading, Empty } from '@/components/Common'
import { Scene } from '@/components/Brand'

export const waitingPages = [
  {
    path: '/my-reports',
    title: 'My Reports',
    lead: 'Follow the progress of reports you submit.',
    icon: Files,
    empty: 'No personal reports to show',
    message:
      'You’re browsing as a guest. Your reports will be available once sign-in and submissions open.',
    link: '/report-damage',
    action: 'View reporting guide',
  },
  {
    path: '/road-history',
    title: 'Road History',
    lead: 'See damage and repairs in chronological order for a single location.',
    icon: History,
    empty: 'Road timelines aren’t available yet',
    message:
      'Each timeline will bring reports, review decisions and completed repairs together by location.',
    link: '/live-map',
    action: 'Explore the map',
  },
  {
    path: '/repair-verification',
    title: 'Repair Verification',
    lead: 'Review dated evidence from before and after a repair.',
    icon: ShieldCheck,
    empty: 'Verification is not open yet',
    message:
      'Once inspector accounts are enabled, authorised reviewers will be able to check evidence and record a decision.',
    link: '/road-history',
    action: 'View road history',
  },
  {
    path: '/recurrence-analytics',
    title: 'Recurrence Analytics',
    lead: 'Identify locations where damage returns after repair.',
    icon: Repeat2,
    empty: 'No recurrence analysis available',
    message:
      'This analysis needs completed repairs and confirmed later observations. Review tools are still in development.',
    link: '/road-history',
    action: 'View road history',
  },
  {
    path: '/contractor-analytics',
    title: 'Contractor Analytics',
    lead: 'Explore observed repair outcomes by contractor.',
    icon: HardHat,
    empty: 'Contractor records aren’t connected',
    message:
      'Comparisons will require verified repair records linked to contractors and a sufficient observation period.',
    link: '/dashboard',
    action: 'Back to dashboard',
  },
  {
    path: '/admin',
    title: 'Admin Panel',
    lead: 'Manage RoadWatch access and permissions.',
    icon: Lock,
    empty: 'Administrator access required',
    message:
      'You’re using guest access. Administrative tools are unavailable until secure sign-in and role checks are enabled.',
    link: '/settings',
    action: 'View profile settings',
  },
]
export function WaitingPage({ page }: { page: (typeof waitingPages)[number] }) {
  const Icon = page.icon
  return (
    <>
      <Heading title={page.title} description={page.lead} />
      <section className="panel py-10">
        <Empty
          icon={
            <div className="rounded-2xl p-4 bg-soft">
              <Icon size={32} />
            </div>
          }
          title={page.empty}
          description={page.message}
        >
          <Button asChild variant="outline">
            <Link to={page.link}>
              {page.action}
              <ArrowRight />
            </Link>
          </Button>
        </Empty>
      </section>
    </>
  )
}
export function ReportGuide() {
  return (
    <>
      <Heading title="Report Damage" description="Get ready to report a damaged stretch of road." />
      <div className="panel max-w-3xl p-5 sm:p-8">
        <div className="flex items-center gap-5">
          <Scene index={0} />
          <h3 className="font-semibold text-lg tracking-tight">What you’ll need</h3>
        </div>
        <ul className="divide-y divide-line my-4">
          {[
            {
              icon: MapPin,
              name: 'Location',
              detail: 'Note the road, direction of travel and nearest landmark.',
            },
            {
              icon: Camera,
              name: 'A clear photo',
              detail: 'Take a photo from a safe place, away from moving traffic.',
            },
            {
              icon: Text,
              name: 'A short description',
              detail: 'Describe the damage and when you first saw it.',
            },
          ].map(({ icon: Icon, name, detail }) => (
            <li key={name} className="flex gap-4 items-start text-sm py-5">
              <Icon className="text-link shrink-0" size={20} />
              <div>
                <b className="font-semibold">{name}</b>
                <p className="text-muted mt-1">{detail}</p>
              </div>
            </li>
          ))}
        </ul>
        <p id="report-notice" className="p-4 bg-soft rounded-xl text-sm leading-relaxed flex gap-3">
          <Info size={18} className="text-link shrink-0 mt-0.5" />
          Submissions are not open yet. Photo uploads and saving reports will be available with
          account access.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button disabled aria-describedby="report-notice">
            Submit report
          </Button>
          <Button variant="outline" asChild>
            <Link to="/live-map">
              <Map />
              Explore Live Map
            </Link>
          </Button>
        </div>
      </div>
    </>
  )
}
