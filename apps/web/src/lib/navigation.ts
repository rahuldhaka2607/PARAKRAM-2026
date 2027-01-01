import type { LucideIcon } from 'lucide-react'
import type { Role } from '@roadwatch/contracts'
import type { MsgKey } from '@/lib/i18n'
import {
  Bell,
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
  Route,
  Sparkles,
} from 'lucide-react'

export type NavPage = {
  title: string
  titleKey: MsgKey
  path: string
  icon: LucideIcon
}

export type NavGroup = {
  label: string
  labelKey: MsgKey
  pages: NavPage[]
}

export const groups: NavGroup[] = [
  {
    label: 'Workspace',
    labelKey: 'nav_workspace',
    pages: [
      { title: 'Dashboard', titleKey: 'nav_dashboard', path: '/dashboard', icon: ChartNoAxesCombined },
      { title: 'Live Road Map', titleKey: 'nav_live_map', path: '/live-map', icon: Map },
      { title: 'Report Damage', titleKey: 'nav_report_damage', path: '/report-damage', icon: Camera },
      { title: 'My Reports', titleKey: 'nav_my_reports', path: '/my-reports', icon: Files },
      { title: 'Track Report', titleKey: 'nav_track_report', path: '/track', icon: Route },
    ],
  },
  {
    label: 'Infrastructure',
    labelKey: 'nav_infrastructure',
    pages: [
      { title: 'Road History', titleKey: 'nav_road_history', path: '/road-history', icon: History },
      { title: 'Repair Verification', titleKey: 'nav_repair_verification', path: '/repair-verification', icon: ShieldCheck },
      { title: 'Follow-up Inspections', titleKey: 'nav_follow_up_inspections', path: '/inspections', icon: CalendarCheck2 },
      { title: 'Accountability', titleKey: 'nav_accountability', path: '/accountability', icon: FileCheck2 },
      { title: 'Recurrence Analytics', titleKey: 'nav_recurrence_analytics', path: '/recurrence-analytics', icon: Repeat2 },
      { title: 'Contractor Analytics', titleKey: 'nav_contractor_analytics', path: '/contractor-analytics', icon: HardHat },
    ],
  },
  {
    label: 'Management',
    labelKey: 'nav_management',
    pages: [
      { title: 'Notification Centre', titleKey: 'nav_notifications', path: '/notifications', icon: Bell },
      { title: 'Guided Demo', titleKey: 'nav_demo_mode', path: '/demo', icon: Sparkles },
      { title: 'Admin Panel', titleKey: 'nav_admin', path: '/admin', icon: Shield },
      { title: 'Profile & Settings', titleKey: 'nav_settings', path: '/settings', icon: Settings2 },
    ],
  },
]
export const pages: NavPage[] = groups.flatMap((g) => g.pages)

export function workTitle(role?: Role) {
  return role === 'ADMINISTRATOR'
    ? 'All complaints'
    : (role === 'MUNICIPAL_OFFICER' || role === 'CONTRACTOR')
      ? 'Assigned complaints'
      : role === 'INSPECTOR'
        ? 'Inspections'
        : 'My Reports'
}
export function navigationFor(role?: Role, demoMode = false): NavGroup[] {
  const admin = ['/admin', '/contractor-analytics', '/recurrence-analytics']
  const staffOnly = ['/inspections', '/accountability']
  const isStaff = role === 'ADMINISTRATOR' || role === 'MUNICIPAL_OFFICER' || role === 'INSPECTOR'
  return groups.map((g) => ({
    ...g,
    pages: g.pages
      .filter((p) => {
        if (admin.includes(p.path)) return role === 'ADMINISTRATOR'
        if (staffOnly.includes(p.path)) return isStaff
        if (p.path === '/notifications') return Boolean(role)
        if (p.path === '/demo') return demoMode
        if (p.path === '/report-damage') return !role || role === 'CITIZEN'
        if (p.path === '/repair-verification') return role === 'CITIZEN' || role === 'INSPECTOR'
        return true
      })
      .map((p): NavPage =>
        p.path === '/my-reports'
          ? {
              ...p,
              title: workTitle(role),
              titleKey:
                role === 'ADMINISTRATOR'
                  ? 'nav_all_complaints'
                  : (role === 'MUNICIPAL_OFFICER' || role === 'CONTRACTOR')
                    ? 'nav_assigned_complaints'
                    : role === 'INSPECTOR'
                      ? 'nav_inspections_queue'
                      : 'nav_my_reports',
            }
          : p,
      ),
  }))
}
