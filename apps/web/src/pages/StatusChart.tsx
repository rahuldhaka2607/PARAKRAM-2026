import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'

export default function StatusChart({ total, pending }: { total: number; pending: number }) {
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart
        data={[
          { status: 'Pending', reports: pending },
          { status: 'Reviewed', reports: total - pending },
        ]}
        margin={{ right: 24, bottom: 10 }}
      >
        <XAxis dataKey="status" fontSize={13} stroke="var(--muted)" />
        <YAxis allowDecimals={false} stroke="var(--muted)" />
        <Tooltip contentStyle={{ background: 'var(--card)' }} />
        <Bar dataKey="reports" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={68} />
      </BarChart>
    </ResponsiveContainer>
  )
}
