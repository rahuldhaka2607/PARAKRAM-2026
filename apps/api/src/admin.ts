import type { Express } from 'express'
import { z } from 'zod'
import { roles, contractorSchema } from '@roadwatch/contracts'
import type { PrismaClient, Dataset } from './generated/client.js'
import { safeUser, type Protect } from './auth.js'
import { ensure } from './http.js'

export function installAdmin(app: Express, db: PrismaClient, dataset: Dataset, protect: Protect) {
  const admin = ['ADMINISTRATOR' as const]
  app.get(
    '/api/admin/users',
    protect(admin, async (_req, res) => {
      res.json(
        await db.user.findMany({ where: { dataset }, select: safeUser, orderBy: { name: 'asc' } }),
      )
    }),
  )
  app.patch(
    '/api/admin/users/:id',
    protect(admin, async (req, res, user) => {
      const id = z.uuid().parse(req.params.id)
      ensure(id !== user.id, 409, 'You cannot change your own access.')
      const change = z
        .union([z.strictObject({ role: roles }), z.strictObject({ active: z.boolean() })])
        .parse(req.body)
      const updated = await db.$transaction(
        async (tx) => {
          const target = await tx.user.findFirstOrThrow({ where: { id, dataset } })
          ensure(
            target.origin !== 'seeded' || !('role' in change),
            409,
            'Demo account roles are fixed.',
          )
          if (target.role === 'MUNICIPAL_OFFICER' && ('role' in change || !change.active)) {
            ensure(
              !(await tx.defect.count({
                where: { officerId: id, dataset, status: { not: 'REPAIRED' } },
              })),
              409,
              'Reassign open complaints first.',
            )
          }
          if (target.role === 'INSPECTOR' && ('role' in change || !change.active)) {
            ensure(
              !(await tx.inspection.count({
                where: { inspectorId: id, dataset, inspectedAt: null },
              })),
              409,
              'Complete scheduled inspections first.',
            )
          }
          const updated = await tx.user.update({
            where: { id, dataset },
            data: change,
            select: safeUser,
          })
          await tx.session.updateMany({
            where: { userId: id, dataset, revokedAt: null },
            data: { revokedAt: new Date() },
          })
          await tx.activityLog.create({
            data: { dataset, actorId: user.id, action: 'UPDATE_USER_ACCESS', targetId: id },
          })
          return updated
        },
        { isolationLevel: 'Serializable' },
      )
      res.json(updated)
    }),
  )
  app.post(
    '/api/admin/contractors',
    protect(admin, async (req, res, user) => {
      const fields = contractorSchema.parse(req.body)
      const created = await db.$transaction(async (tx) => {
        const row = await tx.contractor.create({ data: { dataset, ...fields } })
        await tx.activityLog.create({
          data: { dataset, actorId: user.id, action: 'CREATE_CONTRACTOR', targetId: row.id },
        })
        return row
      })
      res.status(201).json(created)
    }),
  )
  app.patch(
    '/api/admin/contractors/:id',
    protect(admin, async (req, res, user) => {
      const id = z.uuid().parse(req.params.id)
      const change = z
        .union([contractorSchema, z.strictObject({ active: z.boolean() })])
        .parse(req.body)
      const [updated] = await db.$transaction([
        db.contractor.update({ where: { id, dataset }, data: change }),
        db.activityLog.create({
          data: { dataset, actorId: user.id, action: 'UPDATE_CONTRACTOR', targetId: id },
        }),
      ])
      res.json(updated)
    }),
  )
  app.get(
    '/api/admin/analytics',
    protect(admin, async (_req, res) => {
      const contractors = await db.contractor.findMany({
        where: { dataset },
        orderBy: { name: 'asc' },
        select: {
          name: true,
          id: true,
          city: true,
          origin: true,
          _count: { select: { defects: true, repairs: { where: { status: 'APPROVED' } } } },
        },
      })
      const cities = await db.roadSegment.findMany({
        where: { dataset },
        select: {
          city: true,
          _count: { select: { reports: true, repairs: { where: { status: 'APPROVED' } } } },
        },
      })
      const counts = new Map<string, { city: string; reports: number; approved: number }>()
      for (const s of cities) {
        const item = counts.get(s.city) ?? { city: s.city, reports: 0, approved: 0 }
        item.reports += s._count.reports
        item.approved += s._count.repairs
        counts.set(s.city, item)
      }
      res.json({ contractors, cities: [...counts.values()] })
    }),
  )
}
