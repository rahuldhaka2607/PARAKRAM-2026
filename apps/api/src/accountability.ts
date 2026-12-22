import { randomUUID } from 'node:crypto'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Express } from 'express'
import multer from 'multer'
import sharp from 'sharp'
import { z } from 'zod'
import {
  citizenFeedbackSchema,
  repairDocumentTypes,
  warrantyUpdateSchema,
  type AccountabilityQueueData,
  type InspectionListItem,
  type InspectionsViewData,
} from '@roadwatch/contracts'
import type { PrismaClient } from './generated/client.js'
import { visibleCases, type Protect } from './auth.js'
import type { Config } from './config.js'
import { storePhoto } from './evidence.js'
import { ensure, Problem } from './http.js'
import { computeRoadHealthBreakdown, healthWeightsFromConfig } from './health-risk.js'
import {
  addWarrantyMonths,
  analyzeSiteMemory,
  MS_PER_DAY,
  MS_PER_HOUR,
  POTENTIAL_WARRANTY_REVIEW_NOTICE,
  thresholdsFromConfig,
} from './recurrence.js'

const uploadDocument = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, fieldSize: 2048, parts: 3 },
}).single('document')

const uploadOptionalPhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, fieldSize: 8192, parts: 3 },
}).single('photo')

function sanitizeFileName(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)
  return cleaned || 'supporting-document'
}

export function installAccountability(
  app: Express,
  db: PrismaClient,
  config: Config,
  protect: Protect,
) {
  const dataset = config.DATASET

  // Feature 2: Update recorded warranty / contract terms on an existing repair
  app.patch(
    '/api/repairs/:id/warranty',
    protect(['MUNICIPAL_OFFICER', 'ADMINISTRATOR'], async (req, res, user) => {
      const repairId = z.uuid().parse(req.params.id)
      const body = warrantyUpdateSchema.parse(req.body)
      const existing = await db.repair.findFirst({
        where: { id: repairId, dataset },
        select: {
          id: true,
          defectId: true,
          warrantyStartsAt: true,
          warrantyMonths: true,
          completedAt: true,
        },
      })
      ensure(existing && existing.defectId, 404, 'Repair record not found.')

      const defect = await db.defect.findFirstOrThrow({
        where: { id: existing.defectId, dataset },
        select: { id: true, officerId: true, site: { select: { road: true } } },
      })
      if (user.role === 'MUNICIPAL_OFFICER') {
        ensure(defect.officerId === user.id, 403, 'This complaint is assigned to another officer.')
      }

      const startsAt = body.warrantyStartsAt
        ? new Date(body.warrantyStartsAt)
        : existing.warrantyStartsAt ?? existing.completedAt
      const months = body.warrantyMonths !== undefined ? body.warrantyMonths : existing.warrantyMonths
      const expiresAt =
        body.warrantyExpiresAt !== undefined
          ? body.warrantyExpiresAt
            ? new Date(body.warrantyExpiresAt)
            : null
          : months != null && months > 0
            ? addWarrantyMonths(startsAt, months)
            : null

      const updated = await db.$transaction(async (tx) => {
        const row = await tx.repair.update({
          where: { id: repairId },
          data: {
            ...(body.contractRef !== undefined ? { contractRef: body.contractRef || null } : {}),
            ...(body.warrantyMonths !== undefined ? { warrantyMonths: body.warrantyMonths } : {}),
            warrantyStartsAt: months != null && months > 0 ? startsAt : null,
            warrantyExpiresAt: expiresAt,
            ...(body.expenditureInr !== undefined ? { expenditureInr: body.expenditureInr } : {}),
          },
          select: {
            id: true,
            contractRef: true,
            warrantyMonths: true,
            warrantyStartsAt: true,
            warrantyExpiresAt: true,
            expenditureInr: true,
          },
        })
        await tx.activityLog.create({
          data: {
            dataset,
            actorId: user.id,
            defectId: defect.id,
            action: 'UPDATE_WARRANTY',
            targetId: repairId,
            details: `Contract ${row.contractRef ?? 'unreferenced'} · Warranty ${row.warrantyMonths ?? 0} months`,
          },
        })
        return row
      })

      res.json({
        ...updated,
        warrantyStartsAt: updated.warrantyStartsAt?.toISOString() ?? null,
        warrantyExpiresAt: updated.warrantyExpiresAt?.toISOString() ?? null,
      })
    }),
  )

  // Feature 2: Upload & serve private supporting warranty/contract documents (PDF, JPG, PNG, WebP)
  app.post(
    '/api/repairs/:id/documents',
    protect(['MUNICIPAL_OFFICER', 'ADMINISTRATOR'], async (req, res, user) => {
      const repairId = z.uuid().parse(req.params.id)
      await new Promise<void>((done, fail) =>
        uploadDocument(req, res, (e) => (e ? fail(e) : done())),
      )
      ensure(req.file, 400, 'Choose one PDF, JPG, PNG or WebP supporting document.')

      let docType = 'OTHER'
      if (req.body?.docType) {
        docType = repairDocumentTypes.parse(req.body.docType)
      }

      const repair = await db.repair.findFirst({
        where: { id: repairId, dataset },
        select: { id: true, defectId: true },
      })
      ensure(repair && repair.defectId, 404, 'Repair record not found.')
      const defect = await db.defect.findFirstOrThrow({
        where: { id: repair.defectId, dataset },
        select: { id: true, officerId: true },
      })
      if (user.role === 'MUNICIPAL_OFFICER') {
        ensure(defect.officerId === user.id, 403, 'This complaint is assigned to another officer.')
      }

      const raw = req.file.buffer
      const isPdf = raw.subarray(0, 5).toString('ascii') === '%PDF-'
      let outBytes: Buffer
      let mimeType: string
      let ext: string

      if (isPdf) {
        outBytes = raw
        mimeType = 'application/pdf'
        ext = '.pdf'
      } else {
        try {
          const img = sharp(raw, { limitInputPixels: 24_000_000, failOn: 'error' })
          const meta = await img.metadata()
          if (!['jpeg', 'png', 'webp'].includes(meta.format ?? '') || (meta.pages ?? 1) > 1) {
            throw new Error()
          }
          outBytes = await img
            .rotate()
            .resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
            .jpeg({ quality: 88 })
            .toBuffer()
          mimeType = 'image/jpeg'
          ext = '.jpg'
        } catch {
          throw new Problem(400, 'Upload a valid PDF document or JPG/PNG/WebP image up to 5 MB.')
        }
      }

      const docDir = join(config.UPLOAD_DIR, dataset, 'docs')
      const storageKey = randomUUID() + ext
      await mkdir(docDir, { recursive: true, mode: 0o700 })
      const filePath = join(docDir, storageKey)
      await writeFile(filePath, outBytes, { flag: 'wx', mode: 0o600 })

      try {
        const created = await db.$transaction(async (tx) => {
          const doc = await tx.repairDocument.create({
            data: {
              dataset,
              repairId,
              uploaderId: user.id,
              docType,
              fileName: sanitizeFileName(req.file!.originalname),
              mimeType,
              byteSize: outBytes.length,
              storageKey,
            },
            select: {
              id: true,
              docType: true,
              fileName: true,
              mimeType: true,
              byteSize: true,
              createdAt: true,
            },
          })
          await tx.activityLog.create({
            data: {
              dataset,
              actorId: user.id,
              defectId: defect.id,
              action: 'UPLOAD_REPAIR_DOC',
              targetId: doc.id,
              details: `${doc.docType}: ${doc.fileName}`,
            },
          })
          return doc
        })
        res.status(201).json({
          ...created,
          createdAt: created.createdAt.toISOString(),
        })
      } catch (err) {
        await unlink(filePath).catch(() => {})
        throw err
      }
    }),
  )

  app.get(
    '/api/documents/:id',
    protect([], async (req, res, user) => {
      const id = z.uuid().parse(req.params.id)
      const doc = await db.repairDocument.findFirst({
        where: { id, dataset },
        select: {
          storageKey: true,
          mimeType: true,
          fileName: true,
          repair: { select: { defectId: true } },
        },
      })
      const defectId = doc?.repair?.defectId
      ensure(doc && defectId, 404, 'Document not found.')
      const access = visibleCases(user)
      ensure(
        await db.defect.findFirst({
          where: { id: defectId, dataset, ...access },
          select: { id: true },
        }),
        404,
        'Document not found.',
      )
      ensure(/^[0-9a-f-]+\.(pdf|jpg)$/.test(doc.storageKey), 404, 'Document unavailable.')
      const bytes = await readFile(join(config.UPLOAD_DIR, dataset, 'docs', doc.storageKey)).catch(
        () => null,
      )
      ensure(bytes, 404, 'Document unavailable.')
      res
        .type(doc.mimeType)
        .setHeader('Content-Disposition', `inline; filename="${doc.fileName}"`)
        .send(bytes)
    }),
  )

  // Feature 4: Dedicated upcoming / overdue / completed follow-up inspection views
  app.get(
    '/api/inspections',
    protect(['MUNICIPAL_OFFICER', 'INSPECTOR', 'ADMINISTRATOR'], async (_req, res, user) => {
      const now = new Date()
      const scope = visibleCases(user)
      const rows = await db.inspection.findMany({
        where: {
          dataset,
          defect: scope,
          ...(user.role === 'INSPECTOR' ? { inspectorId: user.id } : {}),
        },
        orderBy: { scheduledAt: 'asc' },
        select: {
          id: true,
          defectId: true,
          scheduledAt: true,
          inspectedAt: true,
          intervalDays: true,
          inspectionKind: true,
          notes: true,
          findings: true,
          inspector: { select: { id: true, name: true } },
          defect: {
            select: {
              category: true,
              severity: true,
              site: { select: { id: true, road: true, city: true } },
            },
          },
        },
      })

      const upcoming: InspectionListItem[] = []
      const overdue: InspectionListItem[] = []
      const completed: InspectionListItem[] = []

      for (const row of rows) {
        const isDone = row.inspectedAt !== null
        const isOverdue = !isDone && row.scheduledAt.getTime() < now.getTime()
        const diffMs = Math.max(0, now.getTime() - row.scheduledAt.getTime())
        const oDays = Math.floor(diffMs / MS_PER_DAY)
        const oHours = Math.max(1, Math.floor(diffMs / MS_PER_HOUR))
        const item: InspectionListItem = {
          id: row.id,
          defectId: row.defectId,
          siteId: row.defect.site.id,
          road: row.defect.site.road,
          city: row.defect.site.city,
          category: row.defect.category,
          severity: row.defect.severity,
          inspector: row.inspector,
          scheduledAt: row.scheduledAt.toISOString(),
          inspectedAt: row.inspectedAt?.toISOString() ?? null,
          intervalDays: row.intervalDays,
          inspectionKind: row.inspectionKind,
          notes: row.notes,
          findings: row.findings,
          status: isDone ? 'COMPLETED' : isOverdue ? 'OVERDUE' : 'UPCOMING',
          overdueLabel: isOverdue
            ? oDays >= 1
              ? `${oDays} day${oDays === 1 ? '' : 's'} overdue`
              : `${oHours} hour${oHours === 1 ? '' : 's'} overdue`
            : null,
        }
        if (isDone) completed.push(item)
        else if (isOverdue) overdue.push(item)
        else upcoming.push(item)
      }

      completed.sort(
        (a, b) => new Date(b.inspectedAt!).getTime() - new Date(a.inspectedAt!).getTime(),
      )

      const payload: InspectionsViewData = {
        upcoming,
        overdue,
        completed,
        counts: {
          upcoming: upcoming.length,
          overdue: overdue.length,
          completed: completed.length,
        },
      }
      res.json(payload)
    }),
  )

  // Feature 5: Extended citizen feedback (separate from official inspector confirmation)
  app.post(
    '/api/cases/:id/citizen-feedback',
    protect(['CITIZEN'], async (req, res, user) => {
      const defectId = z.uuid().parse(req.params.id)
      const contentType = req.headers['content-type'] ?? ''
      let rawDetails: unknown
      let photoBytes: Buffer | null = null

      if (contentType.includes('multipart/form-data')) {
        await new Promise<void>((done, fail) =>
          uploadOptionalPhoto(req, res, (e) => (e ? fail(e) : done())),
        )
        ensure(req.body?.details, 400, 'Include citizen verification details.')
        try {
          rawDetails = JSON.parse(req.body.details) as unknown
        } catch {
          throw new Problem(400, 'Invalid feedback details.')
        }
        photoBytes = req.file ? req.file.buffer : null
      } else {
        rawDetails = req.body
      }

      const { repairId, outcome, notes, requestReinspection } =
        citizenFeedbackSchema.parse(rawDetails)

      const defect = await db.defect.findFirst({
        where: { id: defectId, dataset, ...visibleCases(user) },
        select: { id: true, siteId: true, officerId: true, site: { select: { road: true } } },
      })
      ensure(defect, 403, 'Only case participants can submit citizen feedback.')

      const repair = await db.repair.findFirst({
        where: { id: repairId, defectId, dataset },
        select: { id: true, status: true },
      })
      ensure(repair, 404, 'Repair record not found.')
      ensure(repair.status === 'APPROVED', 409, 'Wait for official inspector approval first.')

      const persistFeedback = async (evidenceImageId: string | null) =>
        db.$transaction(
          async (tx) => {
            const decision = outcome === 'VISIBLE_IMPROVEMENT' ? 'APPROVE' : 'REJECT'
            const verification = await tx.verification.upsert({
              where: { repairId_reviewerId: { repairId, reviewerId: user.id } },
              create: {
                repairId,
                dataset,
                reviewerId: user.id,
                role: 'CITIZEN',
                decision,
                citizenOutcome: outcome,
                requestedReinspection: requestReinspection,
                evidenceImageId,
                notes,
              },
              update: {
                decision,
                citizenOutcome: outcome,
                requestedReinspection: requestReinspection,
                ...(evidenceImageId ? { evidenceImageId } : {}),
                notes,
              },
            })

            const labelMap = {
              VISIBLE_IMPROVEMENT: 'Visible improvement',
              DAMAGE_REMAINS: 'Damage remains',
              DAMAGE_RETURNED: 'Damage returned',
            } as const
            const summaryMsg =
              `Citizen feedback (${labelMap[outcome]})` +
              (requestReinspection ? ' · Reinspection requested' : '') +
              ` on ${defect.site.road}`

            const staffTargets = [defect.officerId]
            if (requestReinspection || outcome === 'DAMAGE_RETURNED') {
              const inspectors = await tx.user.findMany({
                where: { dataset, role: 'INSPECTOR', active: true },
                select: { id: true },
              })
              staffTargets.push(...inspectors.map((i) => i.id))
            }

            await tx.activityLog.create({
              data: {
                dataset,
                actorId: user.id,
                defectId,
                action: requestReinspection ? 'REINSPECTION_REQUESTED' : 'CITIZEN_' + decision,
                targetId: verification.id,
                details: `${labelMap[outcome]}: ${notes}`,
              },
            })

            for (const uid of [...new Set(staffTargets.filter((x): x is string => Boolean(x)))]) {
              await tx.notification.create({
                data: {
                  dataset,
                  userId: uid,
                  defectId,
                  category: requestReinspection
                    ? 'FOLLOW_UP_REMINDER'
                    : outcome === 'DAMAGE_RETURNED'
                      ? 'RECURRENCE_ALERT'
                      : 'REPAIR_COMPLETION',
                  actionUrl: requestReinspection ? '/inspections' : '/my-reports',
                  message: summaryMsg,
                },
              })
            }

            return {
              id: verification.id,
              repairId,
              outcome,
              requestReinspection,
              evidenceImageId,
              createdAt: verification.createdAt.toISOString(),
            }
          },
          { isolationLevel: 'Serializable' },
        )

      if (photoBytes) {
        const saved = await storePhoto(photoBytes, config, db, user.id, async (photo) => {
          return db.$transaction(async (tx) => {
            const reportRow = await tx.report.create({
              data: {
                dataset,
                origin: 'submitted',
                siteId: defect.siteId,
                defectId,
                reporterId: user.id,
                requestId: randomUUID(),
                observedAt: new Date(),
                description: `Citizen post-repair evidence: ${notes}`,
                photoKey: photo.storageKey,
                status: outcome === 'DAMAGE_RETURNED' ? 'PENDING' : 'CONFIRMED',
                possibleRecurrence: outcome === 'DAMAGE_RETURNED',
                recurrenceStatus: outcome === 'DAMAGE_RETURNED' ? 'PENDING_REVIEW' : 'NONE',
                linkedRepairId: outcome === 'DAMAGE_RETURNED' ? repairId : null,
              },
              select: { id: true },
            })
            const img = await tx.image.create({
              data: { ...photo, reportId: reportRow.id },
              select: { id: true },
            })
            return img.id
          })
        })
        const out = await persistFeedback(saved)
        res.status(201).json(out)
        return
      }

      const out = await persistFeedback(null)
      res.status(201).json(out)
    }),
  )

  // Feature 6: Accountability Dashboard unified queue (role-scoped + audit trail)
  app.get(
    '/api/accountability/queue',
    protect(['MUNICIPAL_OFFICER', 'INSPECTOR', 'ADMINISTRATOR'], async (_req, res, user) => {
      const now = new Date()
      const scope = visibleCases(user)
      const thresholds = thresholdsFromConfig(config)
      const weights = healthWeightsFromConfig(config)

      const segments = await db.roadSegment.findMany({
        where: { dataset, defects: { some: scope } },
        select: {
          id: true,
          origin: true,
          road: true,
          city: true,
          landmark: true,
          direction: true,
          latitude: true,
          longitude: true,
          defects: {
            where: { dataset, ...scope },
            select: {
              id: true,
              origin: true,
              category: true,
              severity: true,
              status: true,
              createdAt: true,
              contractor: true,
              inspections: {
                select: {
                  id: true,
                  defectId: true,
                  scheduledAt: true,
                  inspectedAt: true,
                  intervalDays: true,
                  inspectionKind: true,
                  notes: true,
                  findings: true,
                  inspector: { select: { id: true, name: true } },
                },
              },
              logs: {
                select: {
                  id: true,
                  defectId: true,
                  action: true,
                  targetId: true,
                  details: true,
                  createdAt: true,
                  actor: { select: { role: true } },
                },
              },
            },
          },
          reports: {
            where: { dataset, defect: scope },
            orderBy: { observedAt: 'asc' },
            select: {
              id: true,
              origin: true,
              defectId: true,
              observedAt: true,
              createdAt: true,
              description: true,
              gpsAccuracy: true,
              direction: true,
              status: true,
              possibleRecurrence: true,
              recurrenceStatus: true,
              linkedRepairId: true,
              duplicateOfId: true,
              reviewedAt: true,
              reviewNotes: true,
              images: { select: { id: true } },
              supports: { select: { id: true, notes: true, createdAt: true } },
            },
          },
          repairs: {
            where: { dataset, defect: scope },
            orderBy: { completedAt: 'asc' },
            select: {
              id: true,
              origin: true,
              defectId: true,
              startedAt: true,
              completedAt: true,
              createdAt: true,
              notes: true,
              expenditureInr: true,
              contractRef: true,
              warrantyMonths: true,
              warrantyStartsAt: true,
              warrantyExpiresAt: true,
              status: true,
              contractor: true,
              images: { select: { id: true } },
              verifications: {
                select: {
                  reviewerId: true,
                  role: true,
                  decision: true,
                  citizenOutcome: true,
                  requestedReinspection: true,
                  notes: true,
                  createdAt: true,
                },
              },
            },
          },
        },
      })

      const earlyRecurrenceAlerts: AccountabilityQueueData['earlyRecurrenceAlerts'] = []
      const warrantyReviewCases: AccountabilityQueueData['warrantyReviewCases'] = []
      const overdueInspections: AccountabilityQueueData['overdueInspections'] = []
      const repeatedlyRepairedLocations: AccountabilityQueueData['repeatedlyRepairedLocations'] = []
      const unverifiedRepairClaims: AccountabilityQueueData['unverifiedRepairClaims'] = []

      for (const seg of segments) {
        const { defects, reports, repairs, ...site } = seg
        const inspections = defects.flatMap((d) => d.inspections)
        const logs = defects.flatMap((d) =>
          d.logs.map((l) => ({
            id: l.id,
            defectId: l.defectId,
            action: l.action,
            targetId: l.targetId,
            details: l.details,
            createdAt: l.createdAt,
            actorRole: l.actor.role,
          })),
        )
        const mem = analyzeSiteMemory({
          site,
          defects,
          reports,
          repairs,
          inspections,
          logs,
          thresholds,
          authorizedDefectIds: new Set(defects.map((d) => d.id)),
        })

        for (const a of mem.recurrenceAlerts) {
          if (a.elapsedDays <= thresholds.earlyDays) {
            earlyRecurrenceAlerts.push({
              reportId: a.reportId,
              defectId: a.defectId,
              siteId: seg.id,
              road: seg.road,
              city: seg.city,
              cycleNumber: a.cycleNumber,
              status: a.status,
              durationLabel: a.durationLabel,
              priorityBand: a.priorityBand,
              priorityLabel: a.priorityLabel,
              contractorName: a.previousContractor?.name ?? null,
              observedAt: a.newObservationDate,
            })
          }
        }

        for (const cyc of mem.cycles) {
          if (cyc.warrantyReviewRequired && cyc.warrantyExpiresAt && cyc.firstObservedAt) {
            warrantyReviewCases.push({
              repairId: cyc.repairId,
              defectId:
                repairs.find((r) => r.id === cyc.repairId)?.defectId ?? null,
              siteId: seg.id,
              road: seg.road,
              city: seg.city,
              cycleNumber: cyc.cycleNumber,
              contractorName: cyc.contractor?.name ?? null,
              contractRef: cyc.contractRef ?? null,
              completedAt: cyc.completedAt,
              warrantyExpiresAt: cyc.warrantyExpiresAt,
              confirmedAt: cyc.firstObservedAt,
              expenditureInr: cyc.expenditureInr ?? null,
              notice: cyc.warrantyNotice ?? POTENTIAL_WARRANTY_REVIEW_NOTICE,
            })
          }
        }

        for (const def of defects) {
          for (const ins of def.inspections) {
            if (ins.inspectedAt === null && ins.scheduledAt.getTime() < now.getTime()) {
              const diffMs = Math.max(0, now.getTime() - ins.scheduledAt.getTime())
              const oDays = Math.floor(diffMs / MS_PER_DAY)
              const oHours = Math.max(1, Math.floor(diffMs / MS_PER_HOUR))
              overdueInspections.push({
                id: ins.id,
                defectId: ins.defectId,
                siteId: seg.id,
                road: seg.road,
                city: seg.city,
                category: def.category,
                severity: def.severity,
                inspector: ins.inspector,
                scheduledAt: ins.scheduledAt.toISOString(),
                inspectedAt: null,
                intervalDays: ins.intervalDays,
                inspectionKind: ins.inspectionKind,
                notes: ins.notes,
                findings: ins.findings,
                status: 'OVERDUE',
                overdueLabel:
                  oDays >= 1
                    ? `${oDays} day${oDays === 1 ? '' : 's'} overdue`
                    : `${oHours} hour${oHours === 1 ? '' : 's'} overdue`,
              })
            }
          }
        }

        for (const rep of repairs) {
          if (rep.status === 'SUBMITTED') {
            unverifiedRepairClaims.push({
              repairId: rep.id,
              defectId: rep.defectId,
              siteId: seg.id,
              road: seg.road,
              city: seg.city,
              contractorName: rep.contractor?.name ?? null,
              completedAt: rep.completedAt.toISOString(),
              expenditureInr: rep.expenditureInr ?? null,
              contractRef: rep.contractRef ?? null,
              notes: rep.notes,
              waitingHours: Math.max(
                0,
                Math.floor((now.getTime() - rep.completedAt.getTime()) / MS_PER_HOUR),
              ),
            })
          }
        }

        const approvedCount = repairs.filter((r) => r.status === 'APPROVED').length
        if (repairs.length >= 2 || mem.summary.confirmedRecurringCount >= 1) {
          const hb = computeRoadHealthBreakdown({
            now,
            weights,
            defects,
            reports,
            repairs,
            inspections,
            confirmedRecurrences: mem.summary.confirmedRecurringCount,
            pendingRecurrences: mem.summary.pendingRecurrenceCount,
          })
          repeatedlyRepairedLocations.push({
            siteId: seg.id,
            road: seg.road,
            city: seg.city,
            approvedRepairs: approvedCount,
            totalRepairs: repairs.length,
            confirmedRecurrences: mem.summary.confirmedRecurringCount,
            totalExpenditureInr: mem.summary.recordedExpenditureInr ?? 0,
            repeatedExpenditureInr: mem.summary.repeatedRepairExpenditureInr ?? 0,
            healthScore: hb.score,
            healthLabel: hb.label,
          })
        }
      }

      const rawLogs = await db.activityLog.findMany({
        where: { dataset, OR: [{ defect: scope }, { defectId: null }] },
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: {
          id: true,
          action: true,
          createdAt: true,
          details: true,
          defectId: true,
          actor: { select: { role: true } },
          defect: { select: { site: { select: { road: true, city: true } } } },
        },
      })

      const payload: AccountabilityQueueData = {
        dataset,
        generatedAt: now.toISOString(),
        earlyRecurrenceAlerts,
        warrantyReviewCases,
        overdueInspections,
        repeatedlyRepairedLocations,
        unverifiedRepairClaims,
        auditHistory: rawLogs.map((l) => ({
          id: l.id,
          action: l.action,
          time: l.createdAt.toISOString(),
          actorRole: l.actor.role,
          road: l.defect?.site.road ?? null,
          city: l.defect?.site.city ?? null,
          defectId: l.defectId,
          details: l.details,
        })),
      }
      res.json(payload)
    }),
  )
}
