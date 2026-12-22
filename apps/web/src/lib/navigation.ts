import {
  ChartNoAxesCombined,
  Map,
  Camera,
  Files,
  History,
  ShieldCheck,
  Repeat2,
  HardHat,
  Shield,
  Settings2,
} from 'lucide-react'
export const groups = [
  {
    label: 'Workspace',
    pages: [
      { title: 'Dashboard', path: '/dashboard', icon: ChartNoAxesCombined },
      { title: 'Live Road Map', path: '/live-map', icon: Map },
      { title: 'Report Damage', path: '/report-damage', icon: Camera },
      { title: 'My Reports', path: '/my-reports', icon: Files },
    ],
  },
  {
    label: 'Infrastructure',
    pages: [
      { title: 'Road History', path: '/road-history', icon: History },
      { title: 'Repair Verification', path: '/repair-verification', icon: ShieldCheck },
      { title: 'Recurrence Analytics', path: '/recurrence-analytics', icon: Repeat2 },
      { title: 'Contractor Analytics', path: '/contractor-analytics', icon: HardHat },
    ],
  },
  {
    label: 'Management',
    pages: [
      { title: 'Admin Panel', path: '/admin', icon: Shield },
      { title: 'Profile & Settings', path: '/settings', icon: Settings2 },
    ],
  },
]
export const pages = groups.flatMap((g) => g.pages)
