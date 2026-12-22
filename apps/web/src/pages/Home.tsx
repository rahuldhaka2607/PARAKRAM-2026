import { workTitle } from '@/lib/navigation'
import { useSession } from '@/lib/session'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  Map,
  Menu,
  History,
  ScanLine,
  ChartNoAxesCombined,
  ChevronDown,
  Route,
  X,
} from 'lucide-react'
import { Brand, Scene } from '@/components/Brand'
import { Button } from '@/components/ui/button'
import './home.css'

const steps = [
  ['Damage reported', 'A photo and location mark the issue.'],
  ['Road repaired', 'The work gets a dated record.'],
  ['Repair verified', 'Inspectors check the evidence.'],
  ['Durability tracked', 'New reports reveal repeat damage.'],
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
    text: 'Compare dated evidence to check whether a reported problem was addressed.',
    to: '/repair-verification',
  },
  {
    icon: ChartNoAxesCombined,
    title: 'Recurrence analytics',
    text: 'Administrators can compare reports and approved repairs by city. Recurrence intervals are planned.',
    to: '/recurrence-analytics',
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
]
function Navigation() {
  const { data: user } = useSession()
  const [open, setOpen] = useState(false)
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
            Home
          </a>
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
          <Link to="/live-map">Live Map</Link>
          <Link className="mobile-login" to={user ? '/settings' : '/login'}>
            {user ? 'My profile' : 'Log in'}
          </Link>
        </nav>
        <div className="flex items-center gap-2 sm:gap-5 lg:gap-7">
          <Link
            className="desktop-login text-[15px] font-semibold hover:text-blue-600"
            to={user ? '/settings' : '/login'}
          >
            {user ? 'My profile' : 'Log in'}
          </Link>
          <Button asChild className="nav-dashboard">
            <Link to="/dashboard">
              Dashboard <ArrowUpRight />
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
                <Route size={17} strokeWidth={2.25} /> Road infrastructure intelligence
              </div>
              <h1>
                Every Repair <br />
                Has a <span>History.</span>
              </h1>
              <p>
                Report road damage, track repairs, and spot recurring issues across Indian cities.
              </p>
              <div className="hero-actions">
                <Button size="lg" asChild>
                  <Link to={staff ? '/my-reports' : '/report-damage'}>
                    {staff ? (
                      <>
                        <History />
                        {workTitle(user.role)}
                      </>
                    ) : (
                      <>
                        <Camera />
                        Report Road Damage
                      </>
                    )}
                  </Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link to="/live-map">
                    <Map />
                    Explore Live Map
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
        <section className="frame lifecycle" aria-labelledby="lifecycle-title">
          <h2 id="lifecycle-title">Road repair lifecycle</h2>
          <ol>
            {steps.map(([title, desc], i) => (
              <li key={title}>
                <Scene index={i} />
                <h3>{title}</h3>
                <p>{desc}</p>
                {i < 3 && (
                  <span className="connector" aria-hidden="true">
                    <ArrowRight size={18} />
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>
        <section id="features" className="frame features">
          <div className="section-kicker">Platform features</div>
          <h2>A clearer picture of every road</h2>
          <div className="grid gap-5 md:grid-cols-3">
            {features.map(({ icon: Icon, title, text, to }) => (
              <Link key={to} to={to} className="feature">
                <Icon size={26} />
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
          <Brand inverse />
          <span>Every Repair Has a History.</span>
          <nav aria-label="Footer">
            <Link to="/live-map">Live Map</Link>
            <Link to="/dashboard">Dashboard</Link>
            <Link to={user ? '/settings' : '/register'}>{user ? 'My profile' : 'Register'}</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
