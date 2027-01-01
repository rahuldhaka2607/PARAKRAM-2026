import { readMedia } from './media.js'
import type { Express, Request } from 'express'
import PDFDocument from 'pdfkit'
import QRCode from 'qrcode'
import sharp from 'sharp'
import { z } from 'zod'
import { severityLabels, workLabels, type Severity } from '@roadwatch/contracts'
import type { Protect } from './auth.js'
import { visibleCases } from './auth.js'
import type { Config } from './config.js'
import type { PrismaClient } from './generated/client.js'
import { ensure } from './http.js'
import {
  analyzeSiteMemory,
  POTENTIAL_WARRANTY_REVIEW_NOTICE,
  thresholdsFromConfig,
} from './recurrence.js'
import { computeRoadHealthBreakdown, healthWeightsFromConfig } from './health-risk.js'

const SAFE_HOST_RE = /^[a-zA-Z0-9.:-]+$/
const SAFE_IMG_KEY_RE = /^[0-9a-f-]+\.jpg$/

const istDateTime = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata',
})

const istDateOnly = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeZone: 'Asia/Kolkata',
})

function fmtIst(value: Date | string | null | undefined, dateOnly = false): string {
  if (!value) return 'Not recorded'
  const d = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(d.getTime())) return 'Not recorded'
  return (dateOnly ? istDateOnly : istDateTime).format(d) + ' IST'
}

function fmtInrPdf(amount: number | null | undefined): string {
  if (amount == null) return 'Not recorded'
  return `INR ${amount.toLocaleString('en-IN')}`
}

function shortCode(prefix: string, id: string): string {
  return `${prefix}-${id.slice(-8).toUpperCase()}`
}

function buildPassportUrl(req: Request, config: Config, siteId: string): string {
  if (config.APP_ORIGIN) return `${config.APP_ORIGIN}/roads/${siteId}`
  const hostRaw = String(req.get('x-forwarded-host') || req.get('host') || '').trim()
  if (hostRaw && SAFE_HOST_RE.test(hostRaw)) {
    const proto = req.protocol === 'https' ? 'https' : 'http'
    return `${proto}://${hostRaw}/roads/${siteId}`
  }
  return `http://localhost:3000/roads/${siteId}`
}

async function readSafeJpeg(db: PrismaClient, config: Config, storageKey: string): Promise<Buffer | null> {
  if (!SAFE_IMG_KEY_RE.test(storageKey)) return null
  try {
    const raw = await readMedia(db, config, 'photo', storageKey)
    if (!raw) return null
    return await sharp(raw)
      .resize({ width: 420, height: 280, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer()
  } catch {
    return null
  }
}

function ensureSpace(doc: PDFKit.PDFDocument, neededHeight: number) {
  const bottomLimit = doc.page.height - doc.page.margins.bottom - 34
  if (doc.y + neededHeight > bottomLimit) {
    doc.addPage()
  }
}

function drawSectionHeading(doc: PDFKit.PDFDocument, title: string) {
  ensureSpace(doc, 46)
  doc.moveDown(0.55)
  const x = doc.page.margins.left
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right
  const y = doc.y
  doc.rect(x, y, 4, 15).fill('#1d4ed8')
  doc
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .fontSize(11.5)
    .text(title, x + 10, y + 1, { width: width - 10 })
  doc
    .moveTo(x, doc.y + 3)
    .lineTo(x + width, doc.y + 3)
    .strokeColor('#cbd5e1')
    .lineWidth(0.6)
    .stroke()
  doc.moveDown(0.45)
  doc.font('Helvetica').fontSize(9.5).fillColor('#1e293b')
}

function drawKeyValueGrid(
  doc: PDFKit.PDFDocument,
  rows: Array<[string, string]>,
) {
  const left = doc.page.margins.left
  const totalWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right
  const labelWidth = 148
  const valWidth = totalWidth - labelWidth

  for (const [k, v] of rows) {
    const valHeight = doc.heightOfString(v || 'Not recorded', { width: valWidth })
    const rowHeight = Math.max(15, valHeight + 3)
    ensureSpace(doc, rowHeight)
    const y = doc.y
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#475569').text(k, left, y, {
      width: labelWidth - 8,
    })
    doc.font('Helvetica').fontSize(9.2).fillColor('#0f172a').text(v || 'Not recorded', left + labelWidth, y, {
      width: valWidth,
    })
    doc.y = y + rowHeight
  }
}

function finalizeFooters(doc: PDFKit.PDFDocument, visibilityLabel: string, generatedAt: Date) {
  const range = doc.bufferedPageRange()
  const genText = fmtIst(generatedAt)
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i)
    const left = doc.page.margins.left
    const right = doc.page.width - doc.page.margins.right
    const y = doc.page.height - doc.page.margins.bottom + 8
    // PDFKit flows text beyond the body margin onto a new page.
    const margin = doc.page.margins.bottom
    doc.page.margins.bottom = 0
    doc
      .moveTo(left, y - 5)
      .lineTo(right, y - 5)
      .strokeColor('#cbd5e1')
      .lineWidth(0.5)
      .stroke()
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#64748b')
      .text(
        `RoadWatch AI · ${visibilityLabel} | Generated ${genText}`,
        left,
        y,
        { width: right - left - 80 },
      )
    doc.text(`Page ${i + 1} of ${range.count}`, right - 80, y, {
      width: 80,
      align: 'right',
    })
    doc.page.margins.bottom = margin
  }
}

async function renderPdfBuffer(build: (doc: PDFKit.PDFDocument) => Promise<void>): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 44, bottom: 52, left: 44, right: 44 },
    bufferPages: true,
    info: {
      Title: 'RoadWatch AI Inspection Report',
      Author: 'RoadWatch AI Infrastructure Accountability Platform',
    },
  })
  const chunks: Buffer[] = []
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
  })
  await build(doc)
  doc.end()
  return finished
}

export function installPdfReports(
  app: Express,
  db: PrismaClient,
  config: Config,
  protect: Protect,
) {
  const dataset = config.DATASET
  const publicWhere = dataset === 'live' ? { dataset, origin: 'submitted' as const } : { dataset }
  const thresholds = thresholdsFromConfig(config)
  const weights = healthWeightsFromConfig(config)

  async function buildRoadInspectionPdf(
    req: Request,
    options: {
      siteId: string
      staffCase?: boolean
      authorizedDefect: {
        id: string
        category: string
        severity: Severity
        status: keyof typeof workLabels
        createdAt: Date
        officerName: string | null
        contractorName: string | null
        reportIds: string[]
        authorizedPhotos: Array<{ label: string; capturedAt: Date; buffer: Buffer }>
      } | null
    },
  ) {
    const road = await db.roadSegment.findFirstOrThrow({
      where: { id: options.siteId, ...publicWhere },
      select: {
        id: true,
        city: true,
        road: true,
        landmark: true,
        direction: true,
        latitude: true,
        longitude: true,
        origin: true,
        defects: {
          where: publicWhere,
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            origin: true,
            category: true,
            severity: true,
            status: true,
            createdAt: true,
            contractor: { select: { id: true, name: true, city: true, active: true, origin: true } },
            inspections: {
              orderBy: { scheduledAt: 'asc' },
              select: {
                id: true,
                defectId: true,
                scheduledAt: true,
                inspectedAt: true,
                intervalDays: true,
                inspectionKind: true,
                findings: true,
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
          where: publicWhere,
          orderBy: { observedAt: 'asc' },
          select: {
            id: true,
            origin: true,
            defectId: true,
            reporterId: true,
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
          where: publicWhere,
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
            contractor: { select: { id: true, name: true, city: true, active: true, origin: true } },
            images: { select: { id: true } },
            documents: {
              select: { docType: true, fileName: true },
            },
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

    const isAuthorizedCase = Boolean(options.authorizedDefect)
    const authorizedDefectIds = isAuthorizedCase
      ? new Set([options.authorizedDefect!.id])
      : new Set<string>()
    const { defects, reports, repairs, ...site } = road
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
      authorizedDefectIds,
    })

    const nowRef = new Date()
    const approvedRepairs = repairs.filter((r) => r.status === 'APPROVED')
    const earlyConfirmed = mem.cycles.filter(
      (c) => c.recurrenceCount === 1 && c.elapsedDays !== null && c.elapsedDays <= thresholds.veryEarlyDays,
    ).length
    const pendingRec = reports.filter(
      (r) => r.recurrenceStatus === 'PENDING_REVIEW' && r.status !== 'DUPLICATE' && r.status !== 'REJECTED',
    ).length
    const overdueIns = inspections.filter(
      (ins) => ins.inspectedAt === null && ins.scheduledAt.getTime() < nowRef.getTime(),
    ).length
    const activeDefects = defects.filter((d) => d.status !== 'REPAIRED')

    const health = computeRoadHealthBreakdown({
      now: nowRef,
      weights,
      defects,
      reports,
      repairs,
      inspections,
      confirmedRecurrences: mem.summary.confirmedRecurringCount,
      pendingRecurrences: pendingRec,
      earlyConfirmedRecurrences: earlyConfirmed,
    })

    const passportUrl = buildPassportUrl(req, config, road.id)
    const qrBuffer = await QRCode.toBuffer(passportUrl, {
      width: 140,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })

    const categoriesSeen = [...new Set(defects.map((d) => d.category))].join(', ') || 'Road surface defect'
    const highestSev = options.authorizedDefect
      ? severityLabels[options.authorizedDefect.severity]
      : defects.some((d) => d.severity === 'CRITICAL')
        ? severityLabels.CRITICAL
        : defects.some((d) => d.severity === 'HIGH')
          ? severityLabels.HIGH
          : defects.some((d) => d.severity === 'MEDIUM')
            ? severityLabels.MEDIUM
            : severityLabels.LOW

    const primaryReportId = options.authorizedDefect
      ? shortCode('RW-CASE', options.authorizedDefect.id)
      : shortCode('RW-ROAD', road.id)

    const durabilityLabel =
      mem.summary.medianDurabilityDays == null
        ? mem.summary.cyclesUnderObservation && mem.summary.cyclesUnderObservation > 0
          ? `Under observation (${mem.summary.cyclesUnderObservation} active cycle)`
          : 'No confirmed recurrence interval recorded'
        : mem.summary.medianDurabilityDays < 1 && mem.summary.medianDurabilityHours != null
          ? `${mem.summary.medianDurabilityHours} hours (median across ${mem.summary.durabilitySampleSize ?? 0} cycle(s))`
          : `${mem.summary.medianDurabilityDays} days (median across ${mem.summary.durabilitySampleSize ?? 0} cycle(s))`

    const warrantyFlagged = mem.cycles.some((c) => c.warrantyReviewRequired)
    const pdfTitle = isAuthorizedCase
      ? 'AUTHORIZED CASE & INSPECTION REPORT'
      : 'PUBLIC DIGITAL ROAD INSPECTION REPORT'

    return renderPdfBuffer(async (doc) => {
      const left = doc.page.margins.left
      const right = doc.page.width - doc.page.margins.right
      const contentWidth = right - left

      // Banner header + Passport QR Code
      const topY = doc.y
      doc.rect(left, topY, contentWidth - 104, 78).fill('#0f172a')
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(17)
        .text('RoadWatch AI', left + 14, topY + 11, { width: contentWidth - 125 })
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#cbd5e1')
        .text('Every Repair Has a History.', left + 14, topY + 32, { width: contentWidth - 125 })
      doc
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .fillColor('#93c5fd')
        .text(pdfTitle, left + 14, topY + 47, { width: contentWidth - 125 })
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#e2e8f0')
        .text(
          `Report Ref: ${primaryReportId} · Generated: ${fmtIst(nowRef)}`,
          left + 14,
          topY + 60,
          { width: contentWidth - 125 },
        )

      doc.image(qrBuffer, right - 92, topY, { width: 88, height: 88 })
      doc
        .font('Helvetica')
        .fontSize(7)
        .fillColor('#475569')
        .text('Scan for Public Road Passport', right - 96, topY + 89, {
          width: 96,
          align: 'center',
        })

      doc.y = topY + 105
      if (!isAuthorizedCase) {
        doc
          .roundedRect(left, doc.y, contentWidth, 24, 4)
          .fillAndStroke('#eff6ff', '#bfdbfe')
        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor('#1e3a8a')
          .text(
            'Public Redacted Edition: Reporter identities, emails, internal staff notes, uploaded evidence photos, and private repair documents are excluded.',
            left + 8,
            doc.y + 7,
            { width: contentWidth - 16 },
          )
        doc.y += 32
      }

      drawSectionHeading(doc, '1. Road Identity, Coordinates & Defect Profile')
      drawKeyValueGrid(doc, [
        ['Report ID', isAuthorizedCase ? `${options.authorizedDefect!.id} (Reports: ${options.authorizedDefect!.reportIds.join(', ')})` : `${primaryReportId} (Public Road Profile)`],
        ['Road Segment ID', `${shortCode('RW', road.id)} (${road.id})`],
        ['Road & City', `${road.road}, ${road.city}`],
        ['Landmark / Direction', [road.landmark, road.direction].filter(Boolean).join(' · ') || 'Not specified'],
        ['GPS Coordinates', `${road.latitude.toFixed(5)}, ${road.longitude.toFixed(5)} (WGS84)`],
        ['Damage Category', options.authorizedDefect ? options.authorizedDefect.category : categoriesSeen],
        ['Severity / Status', options.authorizedDefect ? `${highestSev} · ${workLabels[options.authorizedDefect.status]}` : `${highestSev} · ${mem.summary.currentCondition}`],
        ['Dataset Record Type', road.origin === 'seeded' ? 'Demonstration synthetic record' : 'Submitted citizen/municipal record'],
        ['Public Passport Link', passportUrl],
      ])

      drawSectionHeading(doc, '2. Contractor, Warranty Review & Recorded Expenditure')
      const contractorNames = mem.summary.contractors.map((c) => `${c.name} (${c.city})`).join(', ') || 'None recorded'
      drawKeyValueGrid(doc, [
        ['Assigned Contractor(s)', contractorNames],
        ...(options.staffCase && options.authorizedDefect?.officerName
          ? ([['Assigned Municipal Officer', options.authorizedDefect.officerName]] as [
              string,
              string,
            ][])
          : []),
        [
          'Warranty Review Status',
          warrantyFlagged
            ? POTENTIAL_WARRANTY_REVIEW_NOTICE +
              ' (Advisory only; does not establish legal liability.)'
            : 'No recurrence confirmed within a recorded warranty window',
        ],
        ['Total Recorded Expenditure', fmtInrPdf(mem.summary.recordedExpenditureInr)],
        ['Repeated Repair Expenditure', fmtInrPdf(mem.summary.repeatedRepairExpenditureInr ?? 0)],
        [
          'Recurrence-Associated Cost',
          fmtInrPdf(mem.summary.recurrenceAssociatedExpenditureInr ?? 0),
        ],
      ])

      if (mem.cycles.length > 0) {
        doc.moveDown(0.3)
        for (const cyc of mem.cycles) {
          ensureSpace(doc, 48)
          doc
            .font('Helvetica-Bold')
            .fontSize(9)
            .fillColor('#0f172a')
            .text(
              `Cycle #${cyc.cycleNumber} · ${cyc.contractor?.name ?? 'Recorded contractor'} · Completed ${fmtIst(cyc.completedAt)}`,
            )
          doc
            .font('Helvetica')
            .fontSize(8.5)
            .fillColor('#334155')
            .text(
              `Contract: ${cyc.contractRef ?? 'Not recorded'} · Cost: ${fmtInrPdf(cyc.expenditureInr)} · Warranty: ${cyc.warrantyMonths != null ? `${cyc.warrantyMonths} month(s)` : 'Not recorded'}${cyc.warrantyExpiresAt ? ` (Expires ${fmtIst(cyc.warrantyExpiresAt, true)})` : ''}`,
            )
          if (cyc.warrantyReviewRequired) {
            doc
              .font('Helvetica-Bold')
              .fontSize(8.5)
              .fillColor('#b45309')
              .text(`Notice: ${cyc.warrantyNotice ?? POTENTIAL_WARRANTY_REVIEW_NOTICE}`)
          }
          if (cyc.firstObservedAt) {
            doc
              .font('Helvetica')
              .fontSize(8.5)
              .fillColor('#b91c1c')
              .text(`Confirmed recurrence observed ${fmtIst(cyc.firstObservedAt)} (${cyc.durationLabel} · ${cyc.priorityLabel})`)
          }
          doc.moveDown(0.25)
        }
      }

      drawSectionHeading(doc, '3. Observed Durability, Recurrence & Road Health Explanation')
      drawKeyValueGrid(doc, [
        ['Verified Repairs / Open Defects', `${approvedRepairs.length} approved repair(s) · ${activeDefects.length} open defect(s) · ${overdueIns} overdue inspection(s)`],
        ['Confirmed Recurrences', `${mem.summary.confirmedRecurringCount} (${mem.summary.pendingRecurrenceCount} pending inspection)`],
        ['Observed Repair Durability', durabilityLabel],
        [
          'Prototype Road Health Score',
          health.score !== null
            ? `${health.score} / 100 · ${health.label} (Coverage: ${health.coverageStatus})`
            : `${health.label} (${health.coverageStatus})`,
        ],
        ['Indicator Disclaimer', health.disclaimer],
      ])
      doc.moveDown(0.2)
      for (const f of health.factors) {
        ensureSpace(doc, 24)
        doc
          .font('Helvetica')
          .fontSize(8.5)
          .fillColor('#334155')
          .text(
            `- ${f.label} (Weight ${f.effectiveWeight}%): ${f.available && f.rawScore !== null ? `${f.rawScore}/100` : 'Unavailable'} — ${f.summary}`,
          )
      }

      if (mem.recurrenceAlerts.length > 0) {
        drawSectionHeading(doc, '4. Recurrence Alerts')
        for (const alert of mem.recurrenceAlerts) {
          ensureSpace(doc, 40)
          doc
            .font('Helvetica-Bold')
            .fontSize(9)
            .fillColor(alert.status === 'CONFIRMED' ? '#991b1b' : '#92400e')
            .text(
              `Cycle #${alert.cycleNumber} · ${alert.status === 'CONFIRMED' ? 'Confirmed Recurrence' : 'Possible Recurrence Pending Review'} (${alert.priorityLabel} · ${alert.durationLabel})`,
            )
          doc
            .font('Helvetica')
            .fontSize(8.5)
            .fillColor('#334155')
            .text(
              `Repair: ${fmtIst(alert.previousRepairDate)} -> Observation: ${fmtIst(alert.newObservationDate)} | ${alert.priorityReason}`,
            )
          doc.moveDown(0.2)
        }
      }

      drawSectionHeading(doc, mem.recurrenceAlerts.length > 0 ? '5. Inspection Findings & Repair Timeline' : '4. Inspection Findings & Repair Timeline')
      if (inspections.length > 0) {
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a').text('Recorded Inspections:')
        for (const ins of inspections) {
          ensureSpace(doc, 26)
          doc
            .font('Helvetica')
            .fontSize(8.5)
            .fillColor('#334155')
            .text(
              `- ${(ins.inspectionKind || 'Inspection').replace(/_/g, ' ')}${ins.intervalDays ? ` (${ins.intervalDays}d)` : ''} · Scheduled ${fmtIst(ins.scheduledAt)} · ${ins.inspectedAt ? `Completed ${fmtIst(ins.inspectedAt)}: ${(options.staffCase && ins.defectId === options.authorizedDefect?.id && ins.findings) || 'Recorded'}` : 'Pending inspection visit'}`,
            )
        }
        doc.moveDown(0.3)
      }

      doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a').text('Chronological Repair History:')
      const timelineSlice = mem.timeline.slice(0, 35)
      for (const ev of timelineSlice) {
        ensureSpace(doc, 24)
        const line = `- ${fmtIst(ev.time)} | ${ev.title} (${ev.status})${options.staffCase && ev.defectId === options.authorizedDefect?.id && ev.details ? ` — ${ev.details}` : ''}`
        doc.font('Helvetica').fontSize(8.4).fillColor('#1e293b').text(line, { width: contentWidth })
      }
      if (!timelineSlice.length) {
        doc.font('Helvetica').fontSize(8.5).fillColor('#64748b').text('No timeline events recorded yet.')
      }

      if (isAuthorizedCase && options.authorizedDefect && options.authorizedDefect.authorizedPhotos.length > 0) {
        drawSectionHeading(doc, 'Authorized Inspection & Evidence Photographs')
        const imgW = (contentWidth - 16) / 2
        let col = 0
        let rowStartY = doc.y
        for (const photo of options.authorizedDefect.authorizedPhotos) {
          if (col === 0) ensureSpace(doc, 165)
          const x = left + col * (imgW + 16)
          const y = col === 0 ? (rowStartY = doc.y) : rowStartY
          doc.image(photo.buffer, x, y, { fit: [imgW, 130], align: 'center', valign: 'center' })
          doc
            .font('Helvetica')
            .fontSize(7.8)
            .fillColor('#475569')
            .text(`${photo.label} · ${fmtIst(photo.capturedAt)}`, x, y + 134, { width: imgW })
          if (col === 1) {
            doc.y = y + 154
            col = 0
          } else {
            col = 1
          }
        }
        if (col === 1) doc.y = rowStartY + 154
      }

      finalizeFooters(
        doc,
        config.HACKATHON ? 'Hackathon Demo Data' : isAuthorizedCase ? 'Authorized Case Inspection Record' : 'Public Redacted Road Report',
        nowRef,
      )
    })
  }

  // Public Redacted Road Inspection Report PDF (strictly excludes PII & private photos)
  app.get('/api/sites/:id/report.pdf', async (req, res) => {
    const id = z.uuid().parse(req.params.id)
    const buffer = await buildRoadInspectionPdf(req, { siteId: id, authorizedDefect: null })
    res
      .type('application/pdf')
      .setHeader('Content-Disposition', `attachment; filename="roadwatch-road-${id.slice(-8)}.pdf"`)
      .send(buffer)
  })

  // Authorized Case Inspection PDF (enforces visibleCases(user) + embeds authorized photos)
  app.get(
    '/api/cases/:id/report.pdf',
    protect([], async (req, res, user) => {
      const id = z.uuid().parse(req.params.id)
      const defect = await db.defect.findFirst({
        where: { id, dataset, ...visibleCases(user) },
        select: {
          id: true,
          siteId: true,
          category: true,
          severity: true,
          status: true,
          createdAt: true,
          officer: { select: { name: true } },
          contractor: { select: { name: true } },
          reports: {
            orderBy: { observedAt: 'asc' },
            select: {
              id: true,
              observedAt: true,
              possibleRecurrence: true,
              images: { select: { storageKey: true, createdAt: true } },
            },
          },
          repairs: {
            orderBy: { completedAt: 'asc' },
            select: {
              id: true,
              completedAt: true,
              images: { select: { storageKey: true, createdAt: true } },
            },
          },
        },
      })
      ensure(defect, 404, 'Complaint not found.')

      const photoCandidates: Array<{ label: string; capturedAt: Date; storageKey: string }> = []
      for (const rep of defect.reports) {
        for (const img of rep.images) {
          photoCandidates.push({
            label: rep.possibleRecurrence ? 'Possible Recurrence Evidence' : 'Reported Damage Evidence',
            capturedAt: rep.observedAt,
            storageKey: img.storageKey,
          })
        }
      }
      for (const repair of defect.repairs) {
        for (const img of repair.images) {
          photoCandidates.push({
            label: 'Repair Completion Evidence',
            capturedAt: repair.completedAt,
            storageKey: img.storageKey,
          })
        }
      }

      const authorizedPhotos: Array<{ label: string; capturedAt: Date; buffer: Buffer }> = []
      for (const candidate of photoCandidates.slice(0, 4)) {
        const buffer = await readSafeJpeg(db, config, candidate.storageKey)
        if (buffer) {
          authorizedPhotos.push({
            label: candidate.label,
            capturedAt: candidate.capturedAt,
            buffer,
          })
        }
      }

      const buffer = await buildRoadInspectionPdf(req, {
        siteId: defect.siteId,
        staffCase: user.role !== 'CITIZEN' && user.role !== 'CONTRACTOR',
        authorizedDefect: {
          id: defect.id,
          category: defect.category,
          severity: defect.severity,
          status: defect.status,
          createdAt: defect.createdAt,
          officerName: defect.officer?.name ?? null,
          contractorName: defect.contractor?.name ?? null,
          reportIds: defect.reports.map((r) => shortCode('RPT', r.id)),
          authorizedPhotos,
        },
      })
      res
        .type('application/pdf')
        .setHeader('Content-Disposition', `attachment; filename="roadwatch-case-${defect.id.slice(-8)}.pdf"`)
        .send(buffer)
    }),
  )
}
