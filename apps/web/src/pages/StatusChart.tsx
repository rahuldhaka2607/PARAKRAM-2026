import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

export function RecurrenceTrendsChart({
  data,
}: {
  data: { period: string; label: string; reports: number; confirmedRecurrences: number; approvedRepairs: number }[]
}) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: -12 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
        <XAxis dataKey="label" fontSize={12} stroke="var(--muted)" />
        <YAxis allowDecimals={false} fontSize={12} stroke="var(--muted)" />
        <Tooltip
          contentStyle={{
            background: 'var(--card)',
            borderColor: 'var(--line)',
            borderRadius: 10,
            fontSize: 12,
          }}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="reports" name="Reports" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={32} />
        <Bar
          dataKey="confirmedRecurrences"
          name="Confirmed recurrences"
          fill="#dc2626"
          radius={[4, 4, 0, 0]}
          maxBarSize={32}
        />
        <Bar
          dataKey="approvedRepairs"
          name="Verified repairs"
          fill="#16a34a"
          radius={[4, 4, 0, 0]}
          maxBarSize={32}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}

export default function StatusChart({ total, pending }: { total: number; pending: number }) {
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart
        data={[
          { status: 'Pending', reports: pending },
          { status: 'Reviewed', reports: Math.max(0, total - pending) },
        ]}
        margin={{ right: 24, bottom: 10 }}
      >
        <XAxis dataKey="status" fontSize={13} stroke="var(--muted)" />
        <YAxis allowDecimals={false} stroke="var(--muted)" />
        <Tooltip contentStyle={{ background: 'var(--card)', borderColor: 'var(--line)' }} />
        <Bar dataKey="reports" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={68} />
      </BarChart>
    </ResponsiveContainer>
  )
}
