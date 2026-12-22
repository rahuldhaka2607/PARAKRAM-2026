import type { Role } from '@roadwatch/contracts'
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
  CalendarCheck2,
  FileCheck2,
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
      { title: 'Follow-up Inspections', path: '/inspections', icon: CalendarCheck2 },
      { title: 'Accountability', path: '/accountability', icon: FileCheck2 },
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

export function workTitle(role?: Role) {
  return role === 'ADMINISTRATOR'
    ? 'All complaints'
    : role === 'MUNICIPAL_OFFICER'
      ? 'Assigned complaints'
      : role === 'INSPECTOR'
        ? 'Inspections'
        : 'My Reports'
}
export function navigationFor(role?: Role) {
  const admin = ['/admin', '/contractor-analytics', '/recurrence-analytics']
  const staffOnly = ['/inspections', '/accountability']
  const isStaff = role === 'ADMINISTRATOR' || role === 'MUNICIPAL_OFFICER' || role === 'INSPECTOR'
  return groups.map((g) => ({
    ...g,
    pages: g.pages
      .filter((p) => {
        if (admin.includes(p.path)) return role === 'ADMINISTRATOR'
        if (staffOnly.includes(p.path)) return isStaff
        if (p.path === '/report-damage') return !role || role === 'CITIZEN'
        if (p.path === '/repair-verification') return role === 'CITIZEN' || role === 'INSPECTOR'
        return true
      })
      .map((p) => (p.path === '/my-reports' ? { ...p, title: workTitle(role) } : p)),
  }))
}
