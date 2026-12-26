import { useI18n } from '@/lib/i18n'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

const prefersReduced = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const chartAnim = () => ({
  isAnimationActive: !prefersReduced(),
  animationDuration: 450,
})

const tooltipStyle = {
  background: 'var(--card)',
  borderColor: 'var(--line)',
  borderRadius: 10,
  fontSize: 12,
}

export function RecurrenceTrendsChart({
  data,
}: {
  data: {
    period: string
    label: string
    reports: number
    confirmedRecurrences: number
    approvedRepairs: number
  }[]
}) {
  const {roadLabel} = useI18n()
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: -12 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
        <XAxis dataKey="label" fontSize={12} stroke="var(--muted)" />
        <YAxis allowDecimals={false} fontSize={12} stroke="var(--muted)" />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="reports" name={roadLabel('Reports')} fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={32} {...chartAnim()} />
        <Bar
          dataKey="confirmedRecurrences"
          name={roadLabel('Confirmed recurrences')}
          fill="#dc2626"
          radius={[4, 4, 0, 0]}
          maxBarSize={32}
          {...chartAnim()}
        />
        <Bar
          dataKey="approvedRepairs"
          name={roadLabel('Verified repairs')}
          fill="#16a34a"
          radius={[4, 4, 0, 0]}
          maxBarSize={32}
          {...chartAnim()}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function MonthlyComplaintRepairChart({
  data,
}: {
  data: {
    period: string
    label: string
    complaints: number
    repairsSubmitted: number
    approvedRepairs: number
    confirmedRecurrences: number
  }[]
}) {
  const {roadLabel} = useI18n()
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: -10 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
        <XAxis dataKey="label" fontSize={12} stroke="var(--muted)" />
        <YAxis allowDecimals={false} fontSize={12} stroke="var(--muted)" />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar
          dataKey="complaints"
          name={roadLabel('Complaints')}
          fill="#2563eb"
          radius={[4, 4, 0, 0]}
          maxBarSize={26}
          {...chartAnim()}
        />
        <Bar
          dataKey="repairsSubmitted"
          name={roadLabel('Repairs submitted')}
          fill="#7c3aed"
          radius={[4, 4, 0, 0]}
          maxBarSize={26}
          {...chartAnim()}
        />
        <Bar
          dataKey="approvedRepairs"
          name={roadLabel('Approved repairs')}
          fill="#16a34a"
          radius={[4, 4, 0, 0]}
          maxBarSize={26}
          {...chartAnim()}
        />
        <Bar
          dataKey="confirmedRecurrences"
          name={roadLabel('Confirmed recurrences')}
          fill="#dc2626"
          radius={[4, 4, 0, 0]}
          maxBarSize={26}
          {...chartAnim()}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function RepairCompletionChart({
  data,
}: {
  data: { status: string; label: string; count: number; sharePct: number }[]
}) {
  const colors: Record<string, string> = {
    APPROVED: '#16a34a',
    SUBMITTED: '#d97706',
    REJECTED: '#dc2626',
  }
  const {roadLabel} = useI18n()
  return (
    <ResponsiveContainer width="100%" height={210}>
      <BarChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: -12 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
        <XAxis dataKey="label" fontSize={12} stroke="var(--muted)" />
        <YAxis allowDecimals={false} fontSize={12} stroke="var(--muted)" />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value, _name, item) => [
            `${value} (${item?.payload?.sharePct ?? 0}%)`,
            'Repairs',
          ]}
        />
        <Bar dataKey="count" name={roadLabel('Repairs')} radius={[5, 5, 0, 0]} maxBarSize={56} {...chartAnim()}>
          {data.map((entry) => (
            <Cell key={entry.status} fill={colors[entry.status] ?? '#2563eb'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function CategoryDistributionChart({
  data,
}: {
  data: { category: string; count: number; openCount: number }[]
}) {
  const {roadLabel} = useI18n()
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: -12 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
        <XAxis dataKey="category" fontSize={11} stroke="var(--muted)" />
        <YAxis allowDecimals={false} fontSize={12} stroke="var(--muted)" />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="count" name={roadLabel('Total unique defects')} fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={36} {...chartAnim()} />
        <Bar dataKey="openCount" name={roadLabel('Unresolved defects')} fill="#ea580c" radius={[4, 4, 0, 0]} maxBarSize={36} {...chartAnim()} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function HealthDistributionChart({
  data,
}: {
  data: { band: string; range: string; count: number; sharePct: number }[]
}) {
  const bandColor: Record<string, string> = {
    Good: '#16a34a',
    Satisfactory: '#0d9488',
    'Needs Attention': '#d97706',
    Poor: '#ea580c',
    Critical: '#dc2626',
    'Insufficient data': '#64748b',
  }
  const {roadLabel} = useI18n()
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: -12 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
        <XAxis dataKey="band" fontSize={11} stroke="var(--muted)" />
        <YAxis allowDecimals={false} fontSize={12} stroke="var(--muted)" />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value, _name, item) => [
            `${value} road(s) (${item?.payload?.sharePct ?? 0}%)`,
            `${item?.payload?.band} (${item?.payload?.range})`,
          ]}
        />
        <Bar dataKey="count" name={roadLabel('Roads')} radius={[4, 4, 0, 0]} maxBarSize={42} {...chartAnim()}>
          {data.map((entry) => (
            <Cell key={entry.band} fill={bandColor[entry.band] ?? '#2563eb'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function ExpenditureChart({
  data,
}: {
  data: { city: string; expenditureInr: number; repairsWithCost: number }[]
}) {
  const {roadLabel} = useI18n()
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
        <XAxis dataKey="city" fontSize={12} stroke="var(--muted)" />
        <YAxis
          fontSize={11}
          stroke="var(--muted)"
          tickFormatter={(v) => '₹' + Number(v).toLocaleString('en-IN')}
        />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value, _name, item) => [
            `₹${Number(value).toLocaleString('en-IN')} (${item?.payload?.repairsWithCost ?? 0} repair(s))`,
            'Recorded expenditure',
          ]}
        />
        <Bar
          dataKey="expenditureInr"
          name={roadLabel('Recorded expenditure (₹)')}
          fill="#0d9488"
          radius={[4, 4, 0, 0]}
          maxBarSize={44}
          {...chartAnim()}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}

export default function StatusChart({ total, pending }: { total: number; pending: number }) {
  const {roadLabel} = useI18n()
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart
        data={[
          { status: roadLabel('Pending'), reports: pending },
          { status: roadLabel('Reviewed'), reports: Math.max(0, total - pending) },
        ]}
        margin={{ right: 24, bottom: 10 }}
      >
        <XAxis dataKey="status" fontSize={13} stroke="var(--muted)" />
        <YAxis allowDecimals={false} stroke="var(--muted)" />
        <Tooltip contentStyle={tooltipStyle} />
        <Bar dataKey="reports" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={68} {...chartAnim()} />
      </BarChart>
    </ResponsiveContainer>
  )
}
