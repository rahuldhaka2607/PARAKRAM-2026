import type { Express } from 'express'
import type { PrismaClient } from './generated/client.js'

// Installed only on the separate hackathon host. Never expose user uploads here.
export function installHackathon(app: Express, db: PrismaClient) {
  app.get('/api/hackathon/summary', async (_req, res) => {
    const scope = { dataset: 'demo', origin: 'seeded' } as const
    const [departments, cases, inspections, inspectors, contractors] = await Promise.all([
      db.demoDepartment.findMany({ orderBy: { name: 'asc' } }),
      db.defect.findMany({
        where: scope,
        orderBy: { createdAt: 'asc' },
        select: {
          status: true,
          category: true,
          officerId: true,
          contractor: { select: { name: true } },
          site: { select: { id: true, road: true, city: true } },
          logs: {
            where: { action: { in: ['WARRANTY_VIOLATION', 'ESCALATED', 'WARRANTY_REVIEW'] } },
            select: { action: true },
          },
          repairs: {
            where: scope,
            select: { expenditureInr: true, warrantyExpiresAt: true, completedAt: true },
          },
          reports: {
            where: scope,
            select: {
              recurrenceStatus: true,
              observedAt: true,
              linkedRepair: { select: { completedAt: true, warrantyExpiresAt: true } },
            },
          },
        },
      }),
      db.inspection.count({
        where: { dataset: 'demo', inspectedAt: { not: null }, defect: scope },
      }),
      db.user.count({ where: { ...scope, role: 'INSPECTOR' } }),
      db.contractor.count({ where: scope }),
    ])
    const resolved = cases.filter((c) => c.status === 'REPAIRED').length
    const flagged = (action: string) => cases.filter((c) => c.logs.some((l) => l.action === action))
    const repairs = cases.flatMap((c) => c.repairs)
    const returns = cases
      .flatMap((c) =>
        c.reports.flatMap((r) => {
          const repair = r.linkedRepair
          if (!repair || r.recurrenceStatus !== 'CONFIRMED') return []
          return [
            {
              ...c.site,
              category: c.category,
              days: Math.floor((+r.observedAt - +repair.completedAt) / 86400000),
              active:
                !!repair.warrantyExpiresAt &&
                +repair.warrantyExpiresAt > Date.now() &&
                c.status !== 'REPAIRED',
              escalated: c.logs.some((l) => l.action === 'ESCALATED'),
              violation: c.logs.some((l) => l.action === 'WARRANTY_VIOLATION'),
              contractor: c.contractor?.name ?? null,
            },
          ]
        }),
      )
      .sort((a, b) => a.days - b.days)
    res.json({
      label: 'Hackathon Demo Data',
      resolved,
      pending: cases.length - resolved,
      completion: cases.length ? Math.round((100 * resolved) / cases.length) : 0,
      repairs: repairs.length,
      estimate: repairs.reduce((sum, r) => sum + (r.expenditureInr ?? 0), 0),
      escalated: flagged('ESCALATED').length,
      violations: flagged('WARRANTY_VIOLATION').length,
      warranties: returns.filter((r) => r.active).length,
      inspections,
      inspectors,
      contractors,
      returns,
      departments: departments.map((d) => {
        const assigned = cases.filter((c) => c.officerId === d.officerId)
        return {
          name: d.name,
          total: assigned.length,
          resolved: assigned.filter((c) => c.status === 'REPAIRED').length,
        }
      }),
    })
  })
}
