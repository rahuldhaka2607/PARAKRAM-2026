import { useSession } from '@/lib/session'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileDown,
  History,
  IndianRupee,
  Map,
  MapPinned,
  Menu,
  QrCode,
  Repeat2,
  Route,
  ScanEye,
  ScanLine,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react'
import { Brand, Scene } from '@/components/Brand'
import { Button } from '@/components/ui/button'
import { LanguageSwitcher, useI18n } from '@/lib/i18n'
import './home.css'

const lifecycleSteps = [
  {
    title: 'Damage reported',
    shortDesc: 'A photo and location mark the issue.',
    role: 'Citizen / Civic Reporter',
    record: 'GPS coordinate + 25 m corridor match + OpenCV photo usability check',
    detail:
      'Reports attach to an existing persistent road segment or create a new geotagged site. Duplicate observations near active defects let citizens add evidence without overwriting records.',
    to: '/report-damage',
    cta: 'Open report form',
  },
  {
    title: 'Road repaired',
    shortDesc: 'The work gets a dated record.',
    role: 'Municipal Officer & Contractor',
    record: 'Cycle number + completion photos + contract ID + INR expenditure & warranty',
    detail:
      'Assigned officers log completion evidence, firm details, optional INR work expenditure, and warranty months so every repair cycle starts an accountable durability timeline.',
    to: '/dashboard',
    cta: 'View active repairs',
  },
  {
    title: 'Repair verified',
    shortDesc: 'Inspectors check the evidence.',
    role: 'Authorised Inspector',
    record: 'Independent visual review + before/after ORB alignment + 7/30/90 follow-ups',
    detail:
      'Inspectors review uploaded work against initial defect evidence using side-by-side sliders and schedule post-repair follow-ups while keeping citizen feedback separate.',
    to: '/live-map',
    cta: 'Inspect live sites',
  },
  {
    title: 'Durability tracked',
    shortDesc: 'New reports reveal repeat damage.',
    role: 'Recurrence Engine & Passport Ledger',
    record: 'Repair-to-recurrence day count + priority band + warranty review notice',
    detail:
      'Even after a case closes, later confirmed defects on the same corridor calculate observed repair durability automatically and flag active warranty review windows.',
    to: '/road-history',
    cta: 'Inspect road histories',
  },
]

const features = [
  {
    icon: History,
    title: 'Road history',
    text: 'Follow reports and repairs at one location, even after the original issue is closed.',
    to: '/road-history',
  },
  {
    icon: ScanLine,
    title: 'Repair verification',
    text: 'Compare dated evidence with aligned overlays to verify completion claims.',
    to: '/repair-verification',
  },
  {
    icon: ChartNoAxesCombined,
    title: 'Recurrence analytics',
    text: 'Compare repair durability, priority bands, and corridor reliability across cities.',
    to: '/recurrence-analytics',
  },
  {
    icon: QrCode,
    title: 'Digital Road Passports',
    text: 'Generate scannable public road passbooks and redacted PDF inspection dossiers.',
    to: '/track',
  },
  {
    icon: ShieldCheck,
    title: 'Warranty & cost accountability',
    text: 'Track contract durations, INR expenditures, and advisory warranty review queues.',
    to: '/accountability',
  },
  {
    icon: ScanEye,
    title: 'OpenCV evidence checks',
    text: 'Measure photo blur, brightness, exposure usability, and perceptual reuse locally.',
    to: '/settings',
  },
]

const questions = [
  [
    'How do I flag a damaged road?',
    'Log in as a citizen and choose Report Road Damage. Select a road or enter its coordinates, add a clear photo and describe the damage. Follow updates in My Reports.',
  ],
  [
    'What happens after a repair?',
    'The repair stays in the history of that location. Inspectors can review later reports against the same record, even if the original report is closed.',
  ],
  [
    'How is repair durability measured?',
    'For a repair with confirmed repeat damage, the interval runs from the repair date to the first confirmed observation of new damage. The exact date the road failed may be earlier.',
  ],
  [
    'What remains private on public Road Passports and PDFs?',
    'Reporter names, emails, user accounts, raw inspection files, and unverified photos remain restricted. Public passports show verified road timelines, costs, and metrics.',
  ],
]

function Navigation() {
  const { data: user } = useSession()
  const [open, setOpen] = useState(false)
  const { t, lang } = useI18n()
  return (
    <header className="landing-nav">
      <div className="frame flex items-center justify-between h-full">
        <Brand />
        <nav
          id="home-nav"
          aria-label="Main"
          className={open ? 'expanded' : ''}
          onClick={() => setOpen(false)}
        >
          <a className="current" aria-current="page" href="#top">
            {lang === 'hi' ? 'होम' : 'Home'}
          </a>
          <a href="#features">{t('home_features')}</a>
          <a href="#how-it-works">{t('home_how_it_works')}</a>
          <Link to="/live-map">{t('live_map')}</Link>
          <Link to="/track">{t('nav_track_report')}</Link>
          <Link className="mobile-login" to={user ? '/settings' : '/login'}>
            {user ? (lang === 'hi' ? 'मेरी प्रोफ़ाइल' : 'My profile') : t('login')}
          </Link>
        </nav>
        <div className="flex items-center gap-1.5 sm:gap-4 lg:gap-6 shrink-0">
          <LanguageSwitcher compact />
          <Link
            className="desktop-login text-[15px] font-semibold hover:text-blue-600"
            to={user ? '/settings' : '/login'}
          >
            {user ? (lang === 'hi' ? 'मेरी प्रोफ़ाइल' : 'My profile') : t('login')}
          </Link>
          <Button asChild className="nav-dashboard">
            <Link to="/dashboard">
              {t('nav_dashboard')} <ArrowUpRight />
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="menu-toggle"
            aria-label="Navigation menu"
            aria-controls="home-nav"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </Button>
        </div>
      </div>
    </header>
  )
}

export default function Home() {
  const { data: user } = useSession()
  const staff = user && user.role !== 'CITIZEN'
  const { t, lang, workTitleLabel } = useI18n()
  const [activeStep, setActiveStep] = useState(0)
  const [simMode, setSimMode] = useState<'recurrence' | 'durable'>('recurrence')
  const currentStep = lifecycleSteps[activeStep]

  return (
    <div className="landing" id="top">
      <Navigation />
      <main>
        <section className="hero">
          <div className="hero-art">
            <img
              src="/city.webp"
              alt="Illustration of a location pin above a tree-lined city road in India"
              fetchPriority="high"
            />
          </div>
          <div className="frame">
            <div className="hero-copy">
              <div className="eyebrow">
                <Route size={16} strokeWidth={2.25} />{' '}
                {lang === 'hi'
                  ? 'सड़क अवसंरचना जवाबदेही मंच'
                  : 'Indian Civic Road Infrastructure Intelligence'}
              </div>
              {lang === 'hi' ? (
                <h1>
                  हर मरम्मत का <br />
                  एक <span>इतिहास है।</span>
                </h1>
              ) : (
                <h1>
                  Every Repair <br />
                  Has a <span>History.</span>
                </h1>
              )}
              <p>{t('home_hero_sub')}</p>
              <div className="hero-actions">
                <Button size="lg" asChild>
                  <Link to={staff ? '/my-reports' : '/report-damage'}>
                    {staff ? (
                      <>
                        <History />
                        {workTitleLabel(user.role)}
                      </>
                    ) : (
                      <>
                        <Camera />
                        {lang === 'hi' ? 'सड़क क्षति की रिपोर्ट करें' : 'Report Road Damage'}
                      </>
                    )}
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link to="/live-map">
                    <Map />
                    {lang === 'hi' ? 'लाइव मानचित्र देखें' : 'Explore Live Map'}
                  </Link>
                </Button>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-center md:justify-start gap-x-5 gap-y-2 text-xs sm:text-sm font-medium text-muted">
                <Link to="/track" className="text-link hover:underline inline-flex items-center gap-1">
                  {t('nav_track_report')} <ArrowRight size={14} />
                </Link>
                <span aria-hidden="true">·</span>
                <Link to="/road-history" className="hover:text-ink inline-flex items-center gap-1">
                  <QrCode size={14} className="text-link" />
                  Digital Road Passports
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="frame lifecycle" aria-labelledby="lifecycle-title">
          <h2 id="lifecycle-title">Interactive road repair lifecycle</h2>
          <ol role="tablist" aria-label="Road repair lifecycle stages">
            {lifecycleSteps.map((step, i) => {
              const selected = activeStep === i
              return (
                <li key={step.title}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveStep(i)}
                    className={'lifecycle-btn ' + (selected ? 'is-active' : '')}
                  >
                    <Scene index={i} />
                    <h3>{step.title}</h3>
                    <p>{step.shortDesc}</p>
                  </button>
                  {i < 3 && (
                    <span className="connector" aria-hidden="true">
                      <ArrowRight size={18} />
                    </span>
                  )}
                </li>
              )
            })}
          </ol>

          <div
            role="tabpanel"
            aria-label={currentStep.title}
            className="mt-5 rounded-xl border border-line bg-surface p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition"
          >
            <div className="grid gap-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="tag font-semibold">
                  Step {activeStep + 1} of 4 · {currentStep.role}
                </span>
                <span className="text-muted">{currentStep.record}</span>
              </div>
              <p className="text-sm text-ink leading-relaxed max-w-3xl">{currentStep.detail}</p>
            </div>
            <Button variant="outline" size="sm" asChild className="shrink-0 self-start lg:self-center">
              <Link to={currentStep.to}>
                {currentStep.cta} <ArrowUpRight size={15} />
              </Link>
            </Button>
          </div>
        </section>

        <section className="frame py-14 sm:py-16 grid gap-6 lg:grid-cols-2 items-stretch">
          <div className="panel p-6 sm:p-7 flex flex-col justify-between gap-5">
            <div className="grid gap-3">
              <div className="section-kicker flex items-center gap-2">
                <QrCode size={15} />
                Digital Road Passport
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                A permanent public passbook for every road segment
              </h2>
              <p className="text-sm sm:text-base text-muted leading-relaxed">
                Each geotagged carriageway segment preserves its full complaint, repair, contractor,
                inspection, and INR expenditure history behind a shareable URL, scannable QR code,
                and printable redacted PDF inspection report.
              </p>
              <div className="grid sm:grid-cols-2 gap-3 pt-2 text-xs">
                <div className="rounded-xl border border-line bg-surface p-3.5 grid gap-1">
                  <span className="font-semibold text-ink flex items-center gap-1.5">
                    <MapPinned size={14} className="text-primary" />
                    Stable Road Identity
                  </span>
                  <span className="text-muted">
                    Carriageway direction, landmark, GPS anchor, and cycle counter stay intact even
                    after complaints are closed.
                  </span>
                </div>
                <div className="rounded-xl border border-line bg-surface p-3.5 grid gap-1">
                  <span className="font-semibold text-ink flex items-center gap-1.5">
                    <FileDown size={14} className="text-success" />
                    PII-Redacted PDF &amp; QR
                  </span>
                  <span className="text-muted">
                    Citizen identities and unapproved files stay private while audit timelines remain
                    publicly verifiable.
                  </span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <Button asChild size="sm">
                <Link to="/road-history">
                  Browse road passports <ArrowRight size={15} />
                </Link>
              </Button>
              <Button variant="outline" asChild size="sm">
                <Link to="/track">Public report lookup</Link>
              </Button>
            </div>
          </div>

          <div className="panel p-6 sm:p-7 flex flex-col justify-between gap-5">
            <div className="grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="section-kicker flex items-center gap-2">
                  <Repeat2 size={15} />
                  Recurrence intelligence
                </span>
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={simMode === 'recurrence' ? 'default' : 'outline'}
                    className="h-8 px-3 text-xs"
                    onClick={() => setSimMode('recurrence')}
                  >
                    18-day recurrence rule
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={simMode === 'durable' ? 'default' : 'outline'}
                    className="h-8 px-3 text-xs"
                    onClick={() => setSimMode('durable')}
                  >
                    Clean observation
                  </Button>
                </div>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {simMode === 'recurrence'
                  ? 'Worked example: 18-day repeat failure detection'
                  : 'Cycles under clean observation stay out of medians'}
              </h2>
              <p className="text-sm text-muted leading-relaxed">
                {simMode === 'recurrence'
                  ? 'Durability is measured from repair completion to the earliest inspector-confirmed damage observation before the next repair—never inflated by late reviews or duplicate citizen reports.'
                  : 'Repairs with no confirmed follow-up damage are marked “Under observation” rather than guessing longevity, keeping median durability statistics honest.'}
              </p>

              {simMode === 'recurrence' ? (
                <div className="grid gap-2.5 pt-1 text-xs">
                  <div className="rounded-lg border border-line bg-surface p-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium">
                      <Wrench size={14} className="text-success" />
                      04 Jun · Inspector approves Cycle #1 repair
                    </span>
                    <span className="tag">Clock starts</span>
                  </div>
                  <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium">
                      <Clock size={14} className="text-warning" />
                      22 Jun · New damage observed (before late inspection)
                    </span>
                    <span className="tag">Very Early (0–30d)</span>
                  </div>
                  <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 p-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-semibold text-red-800 dark:text-red-200">
                      <CheckCircle2 size={14} className="text-critical" />
                      23 Jun · Confirmed recurrence + duplicate held at 1 cycle
                    </span>
                    <span className="tag bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200">
                      Observed: 18 days
                    </span>
                  </div>
                </div>
              ) : (
                <div className="grid gap-2.5 pt-1 text-xs">
                  <div className="rounded-lg border border-line bg-surface p-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium">
                      <ShieldCheck size={14} className="text-success" />
                      Completed repair verified · 7 / 30 / 90-day checks scheduled
                    </span>
                    <span className="tag">Under observation</span>
                  </div>
                  <div className="rounded-lg border border-line bg-surface p-3 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 font-medium">
                      <IndianRupee size={14} className="text-primary" />
                      Contract warranty window tracked transparently
                    </span>
                    <span className="tag">Median excluded until failure</span>
                  </div>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button variant="outline" size="sm" asChild>
                <Link to="/demo">
                  Launch interactive guided demo <ArrowUpRight size={15} />
                </Link>
              </Button>
              <span className="text-[11px] text-muted">
                Configurable prototype thresholds (not a structural rating)
              </span>
            </div>
          </div>
        </section>

        <section id="features" className="frame features">
          <div className="section-kicker">Platform features</div>
          <h2>A clearer picture of every road</h2>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: Icon, title, text, to }) => (
              <Link key={to + title} to={to} className="feature">
                <span className="inline-flex size-11 items-center justify-center rounded-xl bg-soft text-primary">
                  <Icon size={22} />
                </span>
                <h3>
                  {title} <ArrowUpRight size={18} />
                </h3>
                <p>{text}</p>
              </Link>
            ))}
          </div>
        </section>

        <section id="how-it-works" className="how">
          <div className="frame">
            <div>
              <div className="section-kicker">From report to repair</div>
              <h2>How it works</h2>
            </div>
            <div>
              {questions.map(([q, a], i) => (
                <details key={q} open={i === 0}>
                  <summary>
                    {q}
                    <ChevronDown size={18} />
                  </summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer>
        <div className="frame">
          <div className="grid gap-1">
            <Brand inverse />
            <span className="text-xs text-slate-400">
              Every Repair Has a History · Civic road repair accountability platform
            </span>
          </div>
          <nav aria-label="Footer">
            <Link to="/live-map">Live Map</Link>
            <Link to="/dashboard">Dashboard</Link>
            <Link to="/road-history">Road History</Link>
            <Link to="/track">Track Report</Link>
            <Link to={user ? '/settings' : '/register'}>{user ? 'My profile' : 'Register'}</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
