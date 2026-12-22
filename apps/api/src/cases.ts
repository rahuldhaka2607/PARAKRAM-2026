import type { Express } from 'express'
import { z } from 'zod'
import { decisionSchema, reportSchema } from '@roadwatch/contracts'
import type { PrismaClient, Prisma, Role } from './generated/client.js'
import type { Config } from './config.js'
import { visibleCases, type Protect } from './auth.js'
import { ensure } from './http.js'
import { receive, storePhoto } from './evidence.js'

const staff = { id: true, name: true }
const site = {
  id: true,
  city: true,
  road: true,
  landmark: true,
  latitude: true,
  longitude: true,
  origin: true,
}
const images = { select: { id: true } }
const note = z.string().trim().min(3).max(1000)
const commands = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('officer'), officerId: z.uuid() }),
  z.strictObject({ action: z.literal('contractor'), contractorId: z.uuid() }),
  z.strictObject({
    action: z.literal('schedule'),
    inspectorId: z.uuid(),
    scheduledAt: z.iso.datetime(),
  }),
  z.strictObject({ action: z.literal('inspect'), inspectionId: z.uuid(), findings: note }),
  z.strictObject({ action: z.literal('verify'), repairId: z.uuid(), ...decisionSchema.shape }),
])
const permissions: Record<z.infer<typeof commands>['action'], Role[]> = {
  officer: ['ADMINISTRATOR'],
  contractor: ['MUNICIPAL_OFFICER'],
  schedule: ['MUNICIPAL_OFFICER'],
  inspect: ['INSPECTOR'],
  verify: ['INSPECTOR', 'CITIZEN'],
}
export function installCases(app: Express, db: PrismaClient, config: Config, protect: Protect) {
  const dataset = config.DATASET
  // Keep related reads on the transaction's single PostgreSQL connection sequential.
  async function caseDetails(tx: Prisma.TransactionClient, id: string, officerId?: string) {
    const item = await tx.defect.findFirstOrThrow({
      where: { id, dataset, officerId },
      include: { site: { select: { road: true } } },
    })
    const reports = await tx.report.findMany({
      where: { defectId: id, dataset },
      select: { reporterId: true },
    })
    return { ...item, owners: reports.map((r) => r.reporterId) }
  }
  async function log(
    tx: Prisma.TransactionClient,
    actorId: string,
    defectId: string,
    action: string,
    message: string,
    recipients: (string | null | undefined)[],
  ) {
    await tx.activityLog.create({ data: { actorId, defectId, action, dataset } })
    for (const userId of new Set(recipients))
      if (userId) await tx.notification.create({ data: { userId, dataset, defectId, message } })
  }
  app.get('/api/sites/:id/history', async (req, res) => {
    const id = z.uuid().parse(req.params.id)
    const record = await db.roadSegment.findFirstOrThrow({
      where: { id, dataset },
      select: {
        ...site,
        reports: { select: { origin: true, observedAt: true, status: true } },
        repairs: { select: { origin: true, completedAt: true, status: true } },
      },
    })
    const { reports, repairs, ...road } = record
    const events = [
      ...reports.map((r) => ({
        origin: r.origin,
        time: r.observedAt,
        title: r.status === 'REJECTED' ? 'Report rejected' : 'Road damage reported',
      })),
      ...repairs.map((r) => ({
        origin: r.origin,
        time: r.completedAt,
        title:
          r.status === 'APPROVED'
            ? 'Repair completed · Approved'
            : r.status === 'REJECTED'
              ? 'Repair submitted · Rejected'
              : 'Repair submitted for review',
      })),
    ]
    res.json({ site: road, events: events.sort((a, b) => b.time.getTime() - a.time.getTime()) })
  })
  app.get(
    '/api/cases',
    protect([], async (_req, res, user) => {
      const admin = user.role === 'ADMINISTRATOR',
        officer = user.role === 'MUNICIPAL_OFFICER'
      const scope = visibleCases(user)
      const [cases, contractors, inspectors, officers] = await Promise.all([
        db.defect.findMany({
          where: { dataset, ...scope },
          orderBy: { updatedAt: 'desc' },
          select: {
            id: true,
            createdAt: true,
            origin: true,
            category: true,
            status: true,
            site: { select: site },
            officer: { select: staff },
            contractor: true,
            reports: { select: { id: true, description: true, observedAt: true, images } },
            inspections: {
              orderBy: { scheduledAt: 'desc' },
              select: {
                id: true,
                inspector: { select: staff },
                scheduledAt: true,
                inspectedAt: true,
                findings: true,
              },
            },
            repairs: {
              orderBy: { completedAt: 'desc' },
              select: {
                id: true,
                origin: true,
                status: true,
                completedAt: true,
                notes: true,
                contractor: true,
                images,
                verifications: {
                  select: {
                    reviewerId: true,
                    decision: true,
                    notes: true,
                    role: true,
                    createdAt: true,
                  },
                },
              },
            },
          },
        }),
        admin || officer
          ? db.contractor.findMany({
              where: { dataset, ...(!admin && { active: true }) },
              orderBy: { name: 'asc' },
            })
          : [],
        officer
          ? db.user.findMany({ where: { dataset, active: true, role: 'INSPECTOR' }, select: staff })
          : [],
        admin
          ? db.user.findMany({
              where: { dataset, active: true, role: 'MUNICIPAL_OFFICER' },
              select: staff,
            })
          : [],
      ])
      res.json({ cases, contractors, officers, inspectors })
    }),
  )
  app.post(
    '/api/reports',
    protect(['CITIZEN'], async (req, res, user) => {
      const { bytes, details } = await receive(req, res)
      const { requestId, location, description, category } = reportSchema.parse(details)
      const where = { requestId, reporterId: user.id, dataset }
      const select = { id: true, defectId: true, siteId: true }
      const prior = await db.report.findFirst({ where, select })
      if (prior) {
        res.json(prior)
        return
      }
      const receipt = await storePhoto(bytes, config, user.id, (photo) =>
        db.$transaction(async (tx) => {
          const origin = 'submitted' as const
          const segment =
            'siteId' in location
              ? await tx.roadSegment.findFirstOrThrow({ where: { dataset, id: location.siteId } })
              : await tx.roadSegment.create({ data: { ...location, origin, dataset } })
          const officer =
            (await tx.user.findFirst({
              where: { role: 'MUNICIPAL_OFFICER', dataset, active: true, city: segment.city },
              orderBy: { id: 'asc' },
            })) ??
            (await tx.user.findFirst({
              where: { role: 'MUNICIPAL_OFFICER', dataset, active: true },
              orderBy: { id: 'asc' },
            }))
          const defect = await tx.defect.create({
            data: { siteId: segment.id, category, dataset, origin, officerId: officer?.id },
          })
          const report = await tx.report.create({
            data: {
              ...where,
              siteId: segment.id,
              defectId: defect.id,
              description,
              origin,
              observedAt: new Date(),
              photoKey: photo.storageKey,
            },
            select,
          })
          await tx.image.create({ data: { ...photo, reportId: report.id } })
          await log(tx, user.id, defect.id, 'REPORT', 'New complaint on ' + segment.road, [
            user.id,
            officer?.id,
          ])
          return report
        }),
      ).catch(async (err) => {
        if (err.code === 'P2002') {
          const existing = await db.report.findFirst({ where, select })
          if (existing) return existing
        }
        throw err
      })
      res.status(201).json(receipt)
    }),
  )
  app.post(
    '/api/cases/:id/repairs',
    protect(['MUNICIPAL_OFFICER'], async (req, res, user) => {
      const id = z.uuid().parse(req.params.id)
      const { bytes, details } = await receive(req, res)
      const { notes } = z.strictObject({ notes: note }).parse(details)
      const repair = await storePhoto(bytes, config, user.id, (photo) =>
        db.$transaction(
          async (tx) => {
            const item = await caseDetails(tx, id, user.id)
            const contractor =
              item.contractorId &&
              (await tx.contractor.findFirst({
                where: { id: item.contractorId, dataset, active: true },
                select: { id: true },
              }))
            ensure(
              contractor && ['ASSIGNED', 'REWORK'].includes(item.status),
              409,
              'Assign an active contractor before submitting evidence.',
            )
            const row = await tx.repair.create({
              data: {
                siteId: item.siteId,
                dataset,
                origin: 'submitted',
                defectId: id,
                officerId: user.id,
                contractorId: contractor.id,
                notes,
                completedAt: new Date(),
                photoKey: photo.storageKey,
              },
              select: { id: true },
            })
            await tx.image.create({ data: { ...photo, repairId: row.id } })
            await tx.defect.update({ where: { id }, data: { status: 'AWAITING_REVIEW' } })
            await log(
              tx,
              user.id,
              id,
              'CLAIM',
              'Repair awaiting review on ' + item.site.road,
              item.owners,
            )
            return row
          },
          { isolationLevel: 'Serializable' },
        ),
      )
      res.status(201).json(repair)
    }),
  )
  app.post(
    '/api/cases/:id/actions',
    protect([], async (req, res, user) => {
      const id = z.uuid().parse(req.params.id)
      const input = commands.parse(req.body)
      ensure(
        permissions[input.action].includes(user.role),
        403,
        'Your role cannot perform this action.',
      )
      await db.$transaction(
        async (tx) => {
          const item = await caseDetails(tx, id)
          if (user.role === 'MUNICIPAL_OFFICER')
            ensure(
              item.officerId === user.id,
              403,
              'This complaint is assigned to another officer.',
            )
          const { owners } = item
          const road = item.site.road
          switch (input.action) {
            case 'officer': {
              const { officerId } = input
              await tx.user.findFirstOrThrow({
                where: { id: officerId, dataset, active: true, role: 'MUNICIPAL_OFFICER' },
              })
              await tx.defect.update({ where: { id }, data: { officerId } })
              await log(tx, user.id, id, 'ASSIGN_OFFICER', 'Complaint assigned on ' + road, [
                officerId,
              ])
              break
            }
            case 'contractor': {
              ensure(
                !['REPAIRED', 'AWAITING_REVIEW'].includes(item.status),
                409,
                'This complaint is already submitted or completed.',
              )
              const { contractorId } = input
              await tx.contractor.findFirstOrThrow({
                where: { id: contractorId, dataset, active: true },
              })
              await tx.defect.update({ where: { id }, data: { contractorId, status: 'ASSIGNED' } })
              await tx.report.updateMany({
                where: { dataset, defectId: id, status: 'PENDING' },
                data: { status: 'CONFIRMED' },
              })
              await log(
                tx,
                user.id,
                id,
                'ASSIGN_CONTRACTOR',
                'Contractor assigned on ' + road,
                owners,
              )
              break
            }
            case 'schedule': {
              const { inspectorId } = input
              const scheduledAt = new Date(input.scheduledAt)
              ensure(scheduledAt.getTime() > Date.now(), 400, 'Choose a future inspection time.')
              await tx.user.findFirstOrThrow({
                where: { id: inspectorId, dataset, role: 'INSPECTOR', active: true },
              })
              await tx.inspection.create({
                data: { defectId: id, dataset, scheduledAt, inspectorId },
              })
              await log(tx, user.id, id, 'SCHEDULE', 'Inspection scheduled on ' + road, [
                inspectorId,
                ...owners,
              ])
              break
            }
            case 'inspect': {
              await tx.inspection.update({
                where: {
                  id: input.inspectionId,
                  dataset,
                  defectId: id,
                  inspectorId: user.id,
                  inspectedAt: null,
                },
                data: { findings: input.findings, inspectedAt: new Date() },
              })
              await log(tx, user.id, id, 'INSPECT', 'Inspection recorded on ' + road, [
                item.officerId,
                ...owners,
              ])
              break
            }
            case 'verify': {
              const { repairId, decision, notes } = input
              const claim = await tx.repair.findFirstOrThrow({
                where: { id: repairId, dataset, defectId: id },
              })
              if (user.role === 'INSPECTOR') {
                ensure(
                  item.status === 'AWAITING_REVIEW' && claim.status === 'SUBMITTED',
                  409,
                  'This claim is no longer pending.',
                )
                ensure(claim.officerId !== user.id, 403, 'You cannot approve your own evidence.')
                await tx.repair.update({
                  where: { id: repairId, status: 'SUBMITTED' },
                  data: { status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED' },
                })
                await tx.defect.update({
                  where: { id },
                  data: { status: decision === 'APPROVE' ? 'REPAIRED' : 'REWORK' },
                })
              } else {
                ensure(
                  owners.includes(user.id),
                  403,
                  'Only the reporting citizen can give feedback.',
                )
                ensure(claim.status === 'APPROVED', 409, 'Wait for inspector approval first.')
              }
              await tx.verification.create({
                data: { repairId, dataset, reviewerId: user.id, role: user.role, decision, notes },
              })
              await log(
                tx,
                user.id,
                id,
                user.role + '_' + decision,
                (user.role === 'INSPECTOR' ? 'Inspector decision' : 'Citizen feedback') +
                  ' recorded on ' +
                  road,
                [item.officerId, ...owners],
              )
            }
          }
        },
        { isolationLevel: 'Serializable' },
      )
      res.status(204).end()
    }),
  )
}
