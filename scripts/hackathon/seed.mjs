import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import bcrypt from 'bcrypt'
import sharp from 'sharp'
import { cities, locations, departments, firms, inspectors } from './places.mjs'
import { passwordSchema, categories } from '@roadwatch/contracts'
import { addWarrantyMonths } from '../../apps/api/dist/recurrence.js'

const demo = { dataset: 'demo', origin: 'seeded' }
const id = (kind, i) => 'deaf0000-0000-4000-8000-' + String(1000 * kind + i).padStart(12, '0')
export const accounts = ['citizen', 'admin', 'contractor', 'inspector']
export const passwordKey = (name) => 'DEMO_' + name.toUpperCase() + '_PASSWORD'
const issues = [
  [
    'An open cavity with loose aggregate near the kerb',
    'Rebuilt the base and compacted a rectangular hot mix patch.',
    'A cavity has reopened at the patch edge',
  ],
  [
    'Branching cracks across the wheel path',
    'Milled the damaged strip and sealed the joints.',
    'New cracks cross the resurfaced strip',
  ],
  [
    'Standing water around the drain after rainfall',
    'Cleared the drain and restored the crossfall.',
    'Ponding has returned at the drain inlet',
  ],
]
export async function artwork() {
  const sheet = sharp(new URL('./evidence.png', import.meta.url).pathname)
  const { width, height } = await sheet.metadata()
  return Promise.all(
    Array.from({ length: 9 }, (_, i) =>
      sheet
        .clone()
        .extract({
          left: Math.floor(((i % 3) * width) / 3) + 3,
          top: Math.floor((Math.floor(i / 3) * height) / 3) + 3,
          width: Math.floor(width / 3) - 6,
          height: Math.floor(height / 3) - 6,
        })
        .jpeg({ quality: 82 })
        .toBuffer(),
    ),
  )
}

export async function seedHackathon(db, env) {
  const [scope] = await db.$queryRaw`SELECT current_database() AS name,current_user AS login`
  assert.equal(scope.name, 'roadwatch_hackathon')
  assert.match(scope.login, /^rw_demo_[a-f0-9]{16}$/)
  const secrets = accounts.map((name) => passwordSchema.parse(env[passwordKey(name)]))
  assert.equal(new Set(secrets).size, 4)
  // Changing an individual Render secret invalidates that account's old sessions.
  if (await db.user.count()) {
    for (const [i, name] of accounts.entries()) {
      const user = await db.user.findFirstOrThrow({
        where: { ...demo, id: id(1, i), email: name + '@roadwatch.test' },
      })
      if (!(await bcrypt.compare(secrets[i], user.passwordHash))) {
        await db.$transaction([
          db.user.update({
            where: { id: user.id },
            data: { passwordHash: await bcrypt.hash(secrets[i], 11) },
          }),
          db.session.updateMany({
            where: { userId: user.id, revokedAt: null },
            data: { revokedAt: new Date() },
          }),
        ])
      }
    }
    return
  }
  assert.equal(await db.roadSegment.count(), 0)
  const art = await artwork()
  const start = new Date()
  start.setUTCHours(4, 30, 0, 0)
  const ago = (days, hours = 0) => new Date(start.getTime() - days * 86400000 + hours * 3600000)
  const tables = {
    user: [],
    demoDepartment: [],
    contractor: [],
    demoFirmAccess: [],
    roadSegment: [],
    defect: [],
    repair: [],
    report: [],
    inspection: [],
    verification: [],
    activityLog: [],
    notification: [],
    image: [],
    imageContent: [],
  }
  const disabled = await bcrypt.hash(randomBytes(32).toString('hex'), 11)
  async function person(i, name, role, city) {
    tables.user.push({
      ...demo,
      id: id(1, i),
      name,
      city,
      role,
      createdAt: ago(320),
      email: (accounts[i] ?? 'roster' + i) + '@roadwatch.test',
      passwordHash: accounts[i] ? await bcrypt.hash(secrets[i], 11) : disabled,
    })
  }
  await person(0, 'Aditi Mehra', 'CITIZEN', cities[0])
  await person(1, 'Sonal Kapoor', 'ADMINISTRATOR', cities[2])
  await person(2, firms[0] + ' Works', 'CONTRACTOR', cities[0])
  for (const [i, name] of inspectors.entries())
    await person(3 + i, name, 'INSPECTOR', cities[i % 3])
  for (const [i, [name, city, officer]] of departments.entries()) {
    await person(20 + i, officer, 'MUNICIPAL_OFFICER', cities[city])
    tables.demoDepartment.push({ officerId: id(1, 20 + i), name })
  }
  for (const [i, name] of [
    'Sana Malhotra',
    'Vijay Negi',
    'Reena Nair',
    'Aman Dutt',
    'Madhav Rao',
    'Simar Gill',
    'Shreya Paul',
    'Arun Khanna',
    'Uma Sethi',
    'Ria Kohli',
    'Zoya Roy',
    'Karim Shah',
  ].entries())
    await person(30 + i, name, 'CITIZEN', cities[i % 3])
  firms.forEach((name, i) =>
    tables.contractor.push({
      ...demo,
      id: id(2, i),
      name: name + ' Works (Demo)',
      city: cities[i % 3],
      createdAt: ago(320),
    }),
  )
  tables.demoFirmAccess.push({ userId: id(1, 2), contractorId: id(2, 0) })
  locations.forEach(([road, landmark, latitude, longitude], i) =>
    tables.roadSegment.push({
      ...demo,
      id: id(3, i),
      road,
      city: cities[i % 3],
      landmark,
      latitude,
      longitude,
      createdAt: ago(300),
    }),
  )
  function image(i, variant, parent, uploaderId, createdAt) {
    const storageKey = id(8, i) + '.jpg',
      bytes = art[variant]
    tables.image.push({
      id: id(7, i),
      dataset: 'demo',
      storageKey,
      uploaderId,
      createdAt,
      ...parent,
      mimeType: 'image/jpeg',
      width: Math.floor(1254 / 3) - 6,
      height: Math.floor(1254 / 3) - 6,
      byteSize: bytes.length,
    })
    tables.imageContent.push({ storageKey, bytes })
    return storageKey
  }
  for (let i = 0; i < 100; i++) {
    // 40 initial repairs, 10 separate work orders, 20 confirmed returns and 30 new issues.
    const repeat = i >= 50 && i < 70,
      second = i >= 40 && i < 50,
      work = i < 50
    const n = i < 40 ? i : second ? i - 20 : repeat ? i - 50 : i - 60
    const siteId = id(3, n),
      defectId = id(4, i),
      reportId = id(5, i),
      repairId = id(6, i)
    const dept = n % 3 === 1 ? 1 : n % 3 === 0 ? (n % 2 ? 3 : 0) : n % 2 ? 4 : 2
    const officerId = id(1, 20 + dept),
      inspectorId = id(1, 3 + (i % 10))
    const reporterId = id(1, n % 6 === 0 ? 0 : 30 + (n % 12))
    const firm = (n + (second ? 3 : 0)) % 15
    const pending = i >= 90,
      submitted = i >= 45 && i < 50
    const contractorId = pending ? null : id(2, firm)
    const type = (n + Math.floor(n / 3) + (second ? 1 : i >= 70 ? 2 : 0)) % 3
    const severity =
      repeat && n < 10 ? 'CRITICAL' : ['HIGH', 'MEDIUM', 'LOW', 'HIGH', 'MEDIUM'][i % 5]
    const status = work
      ? submitted
        ? 'AWAITING_REVIEW'
        : 'REPAIRED'
      : pending
        ? 'OPEN'
        : i % 3
          ? 'ASSIGNED'
          : 'IN_PROGRESS'
    const delay = 5 + (n % 6)
    const age = work
      ? (second ? (submitted ? 2 + (i % 3) : 20 + (i % 9)) : n < 15 ? 35 + n * 5 : 145 + n) + delay
      : repeat
        ? 15 + (n % 6)
        : pending
          ? 1 + (i % 3)
          : 4 + (i % 9)
    const createdAt = ago(age),
      completedAt = ago(age - delay),
      reviewedAt = ago(age, 4)
    const category = categories[type],
      label = locations[n][1]
    const description =
      issues[type][repeat ? 2 : 0] +
      ' near ' +
      label +
      '. ' +
      [
        'Please check the left lane.',
        'Visible from the junction.',
        'Along the service lane.',
        'Close to the crossing.',
      ][i % 4]
    tables.defect.push({
      ...demo,
      id: defectId,
      siteId,
      officerId,
      contractorId,
      severity,
      status,
      category,
      createdAt,
    })
    const prior = repeat ? id(6, n) : null
    tables.report.push({
      ...demo,
      id: reportId,
      siteId,
      defectId,
      reporterId,
      createdAt,
      observedAt: ago(age, -1),
      description,
      severity,
      photoKey: image(i, type * 3 + (repeat ? 2 : 0), { reportId }, reporterId, createdAt),
      gpsAccuracy: 4 + (i % 12),
      status: pending ? 'PENDING' : 'CONFIRMED',
      possibleRecurrence: repeat,
      linkedRepairId: prior,
      recurrenceStatus: repeat ? 'CONFIRMED' : i >= 40 && !pending ? 'UNRELATED' : 'NONE',
      reviewedById: pending ? null : inspectorId,
      reviewedAt: pending ? null : reviewedAt,
      reviewNotes: pending
        ? null
        : repeat
          ? 'Same location and defect pattern confirmed against the patch photograph.'
          : 'Distinct issue at this location.',
    })
    function event(actorId, action, at, targetId, details) {
      tables.activityLog.push({
        dataset: 'demo',
        actorId,
        defectId,
        action,
        createdAt: at,
        targetId,
        details,
      })
    }
    event(reporterId, 'REPORT', createdAt, reportId, description)
    if (!pending)
      event(officerId, 'ASSIGN_CONTRACTOR', ago(age, 5), contractorId, firms[firm] + ' Works')
    if (work) {
      const months = i < 15 ? 12 : i < 40 ? 1 : null
      tables.repair.push({
        ...demo,
        id: repairId,
        siteId,
        defectId,
        officerId,
        contractorId,
        startedAt: ago(age - 2),
        completedAt,
        createdAt: completedAt,
        notes: issues[type][1],
        photoKey: image(100 + i, type * 3 + 1, { repairId }, officerId, completedAt),
        expenditureInr: [18000, 33000, 52000][type] + ((i * 7300) % 34000),
        contractRef: 'DEMO-WORK-' + (1001 + i),
        warrantyMonths: months,
        warrantyStartsAt: months ? completedAt : null,
        warrantyExpiresAt: months ? addWarrantyMonths(completedAt, months) : null,
        status: submitted ? 'SUBMITTED' : 'APPROVED',
      })
      event(officerId, 'SUBMIT_REPAIR', completedAt, repairId, issues[type][1])
      const check = submitted ? ago(-1 - (i % 3)) : ago(age - delay - 1)
      const findings = [
        'Patch is level with the surrounding road.',
        'Seams closed and surface even.',
        'Drain clear after water flow test.',
      ][type]
      tables.inspection.push({
        dataset: 'demo',
        inspectorId,
        defectId,
        createdAt: ago(age - delay, 1),
        scheduledAt: check,
        inspectedAt: submitted ? null : check,
        findings: submitted ? null : findings,
      })
      if (!submitted) {
        const decisionAt = new Date(check.getTime() + 3600000)
        tables.verification.push({
          dataset: 'demo',
          repairId,
          reviewerId: inspectorId,
          role: 'INSPECTOR',
          decision: 'APPROVE',
          createdAt: decisionAt,
          notes: findings,
        })
        event(inspectorId, 'INSPECTOR_APPROVE', decisionAt, repairId, findings)
      }
    }
    if (repeat) {
      event(
        inspectorId,
        'CONFIRM_RECURRENCE',
        reviewedAt,
        reportId,
        'Repeat damage confirmed at the original repair.',
      )
      tables.inspection.push({
        dataset: 'demo',
        inspectorId,
        defectId,
        createdAt: ago(age, 1),
        scheduledAt: ago(age, 3),
        inspectedAt: ago(age, 3),
        findings: description,
      })
      if (n < 15) {
        event(
          inspectorId,
          'WARRANTY_REVIEW',
          ago(age - 1),
          prior,
          'Inspect and remedy under the simulated warranty.',
        )
        tables.notification.push({
          dataset: 'demo',
          userId: id(1, 1),
          category: 'WARRANTY_REVIEW',
          defectId,
          actionUrl: '/accountability',
          createdAt: ago(age - 1),
          message: 'Warranty review requested at ' + label,
        })
      }
      if (n < 10) {
        if (n < 6)
          event(
            officerId,
            'WARRANTY_VIOLATION',
            ago(age - 9),
            prior,
            'Simulated seven-day response deadline missed.',
          )
        event(
          officerId,
          'ESCALATED',
          ago(age - 10),
          defectId,
          'Escalated to ' + departments[dept][0] + ' for priority review.',
        )
      }
    }
  }
  await db.$transaction(
    async (tx) => {
      for (const [name, data] of Object.entries(tables)) {
        for (let i = 0; i < data.length; i += 25)
          await tx[name].createMany({ data: data.slice(i, i + 25) })
      }
    },
    { timeout: 90000 },
  )
  console.log('Hackathon records created')
}
