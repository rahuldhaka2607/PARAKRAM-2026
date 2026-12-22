import bcrypt from 'bcrypt'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient, type Role } from './generated/client.js'
import { passwordSchema, registerSchema } from '@roadwatch/contracts'

const accounts: [string, string, Role, string][] = [
  ['citizen', 'Aditi Verma', 'CITIZEN', 'Ghaziabad'],
  ['officer', 'Kunal Singh', 'MUNICIPAL_OFFICER', 'Noida'],
  ['inspector', 'Meera Saxena', 'INSPECTOR', 'Delhi'],
  ['admin', 'Arjun Rao', 'ADMINISTRATOR', 'Delhi'],
]
const roads = [
  {
    city: 'Ghaziabad',
    road: 'Mohan Nagar Link Road',
    landmark: 'Near the metro approach',
    latitude: 28.6792,
    longitude: 77.3843,
    category: 'Pothole',
    description: 'Deep pothole in the left lane near the metro approach, visible after rain.',
  },
  {
    city: 'Noida',
    road: 'Captain Shashi Kant Marg',
    landmark: 'Sector 18 crossing',
    latitude: 28.5702,
    longitude: 77.3261,
    category: 'Surface cracking',
    description: 'A long crack runs across the approach to the pedestrian crossing.',
  },
  {
    city: 'Delhi',
    road: 'Vikas Marg',
    landmark: 'Laxmi Nagar',
    latitude: 28.6306,
    longitude: 77.2772,
    category: 'Broken edge',
    description: 'The outer asphalt edge has broken away alongside the bus stop.',
  },
  {
    city: 'Ghaziabad',
    road: 'Indirapuram Main Road',
    landmark: 'Shipra Suncity',
    latitude: 28.6389,
    longitude: 77.3697,
    category: 'Pothole',
    description: 'Two small cavities have opened next to the median.',
  },
  {
    city: 'Noida',
    road: 'Dadri Main Road',
    landmark: 'Sector 49',
    latitude: 28.5624,
    longitude: 77.3699,
    category: 'Pothole',
    description: 'Asphalt has come loose along the service lane.',
  },
  {
    city: 'Delhi',
    road: 'Outer Ring Road',
    landmark: 'Nehru Place',
    latitude: 28.5477,
    longitude: 77.2524,
    category: 'Surface cracking',
    description: 'Cracks are spreading along the slip road towards the flyover.',
  },
]
const fixedId = (kind: number, index: number) =>
  `dddee000-0000-4000-a000-${String(kind * 100 + index).padStart(12, '0')}`
const demo = { dataset: 'demo', origin: 'seeded' } as const
const firms = ['Hindon Paving (Demo)', 'Yamuna Roadworks (Demo)', 'Capital Streets (Demo)']
const day = (ago: number) => new Date(Date.now() - ago * 86400000)

async function illustration(repair: boolean) {
  const path = resolve(import.meta.dirname, '../../web/public/lifecycle.webp')
  const sprite = sharp(path)
  const { width } = await sprite.metadata()
  const size = Math.floor(width / 2)
  const data = await sprite
    .extract({ left: repair ? size : 0, top: 0, width: size, height: size })
    .jpeg()
    .toBuffer()
  return data
}
async function seed(db: PrismaClient, password: string, dir: string) {
  const users = await Promise.all(
    accounts.map(async ([alias, name, role, city], index) => ({
      id: fixedId(1, index),
      email: alias + '@roadwatch.test',
      name,
      city,
      role,
      passwordHash: await bcrypt.hash(password, 11),
      ...demo,
    })),
  )
  const [citizen, officer, inspector] = users
  const [before, after] = await Promise.all([illustration(false), illustration(true)])
  const dirDemo = join(dir, 'demo')
  await mkdir(dirDemo, { recursive: true, mode: 0o700 })
  await db.$transaction(
    async (tx) => {
      for (const data of users) {
        const existing = await tx.user.findUnique({ where: { email: data.email } })
        if (!existing) await tx.user.create({ data })
        else {
          if (
            existing.id !== data.id ||
            existing.dataset !== 'demo' ||
            existing.origin !== 'seeded'
          )
            throw new Error('Unexpected demo identity')
          if (!(await bcrypt.compare(password, existing.passwordHash))) {
            await tx.user.update({
              where: { id: data.id },
              data: { passwordHash: data.passwordHash },
            })
            await tx.session.deleteMany({ where: { userId: data.id } })
          }
        }
      }
      for (const [i, name] of firms.entries()) {
        const id = fixedId(2, i)
        await tx.contractor.upsert({
          where: { id },
          create: { id, name, city: roads[i].city, ...demo },
          update: {},
        })
      }
      for (const [i, roadData] of roads.entries()) {
        const { category, description, ...place } = roadData
        const siteId = fixedId(3, i),
          defectId = fixedId(4, i),
          reportId = fixedId(5, i)
        const contractorId = fixedId(2, i % 3)
        const createdAt = day([2, 6, 12, 25, 18, 32][i])
        const photoKey = fixedId(11, i) + '.jpg',
          key = fixedId(12, i) + '.jpg'
        await writeFile(join(dirDemo, photoKey), before, { mode: 0o600 })
        if (i >= 2) await writeFile(join(dirDemo, key), after, { mode: 0o600 })
        const seededCost = [0, 0, 85000, 145000, 62000, 98000][i] ?? null
        const seededContract = [null, null, 'DEL-PW-2026-041', 'GZB-MC-2026-104', 'NOD-RR-2026-072', 'DEL-RR-2026-089'][i] ?? null
        const seededWarrantyMonths = [null, null, 12, 12, 12, 6][i] ?? null
        if (await tx.defect.findUnique({ where: { id: defectId } })) {
          if (i >= 2) {
            const existingRep = await tx.repair.findUnique({
              where: { id: fixedId(6, i) },
              select: { completedAt: true, expenditureInr: true, contractRef: true, warrantyMonths: true },
            })
            if (existingRep) {
              const updates: Record<string, unknown> = {}
              if (existingRep.expenditureInr === null && seededCost !== null) {
                updates.expenditureInr = seededCost
              }
              if (!existingRep.contractRef && seededContract) {
                updates.contractRef = seededContract
              }
              if (existingRep.warrantyMonths === null && seededWarrantyMonths !== null) {
                updates.warrantyMonths = seededWarrantyMonths
                updates.warrantyStartsAt = existingRep.completedAt
                const exp = new Date(existingRep.completedAt.getTime())
                exp.setUTCMonth(exp.getUTCMonth() + seededWarrantyMonths)
                updates.warrantyExpiresAt = exp
              }
              if (Object.keys(updates).length) {
                await tx.repair.update({ where: { id: fixedId(6, i) }, data: updates })
              }
            }
          }
          continue
        }
        await tx.roadSegment.create({ data: { ...place, id: siteId, ...demo, createdAt } })
        const status = (
          ['OPEN', 'ASSIGNED', 'AWAITING_REVIEW', 'REPAIRED', 'REWORK', 'REPAIRED'] as const
        )[i]
        const severity = (['HIGH', 'MEDIUM', 'HIGH', 'CRITICAL', 'MEDIUM', 'LOW'] as const)[i]
        await tx.defect.create({
          data: {
            id: defectId,
            ...demo,
            siteId,
            category,
            severity,
            status,
            officerId: officer.id,
            contractorId: i ? contractorId : null,
            createdAt,
          },
        })

        await tx.report.create({
          data: {
            ...demo,
            siteId,
            defectId,
            description,
            createdAt,
            observedAt: createdAt,
            id: reportId,
            photoKey,
            reporterId: citizen.id,
            status: i ? 'CONFIRMED' : 'PENDING',
          },
        })
        await tx.image.create({
          data: {
            dataset: 'demo',
            storageKey: photoKey,
            mimeType: 'image/jpeg',
            reportId,
            uploaderId: citizen.id,
            byteSize: before.length,
            createdAt,
          },
        })
        await tx.activityLog.create({
          data: { dataset: 'demo', actorId: citizen.id, defectId, action: 'REPORT', createdAt },
        })
        if (i === 1 || i === 3)
          await tx.inspection.create({
            data: {
              dataset: 'demo',
              defectId,
              inspectorId: inspector.id,
              scheduledAt: day(i === 1 ? -2 : 21),
              ...(i === 3
                ? {
                    inspectedAt: day(19),
                    findings: 'Initial post-repair surface check passed.',
                  }
                : {}),
            },
          })
        if (i >= 2) {
          const repairId = fixedId(6, i)

          const completedAt = new Date(createdAt.getTime() + 5 * 86400000)
          const warrantyExpiresAt =
            seededWarrantyMonths != null
              ? new Date(new Date(completedAt.getTime()).setUTCMonth(completedAt.getUTCMonth() + seededWarrantyMonths))
              : null
          await tx.repair.create({
            data: {
              ...demo,
              id: repairId,
              siteId,
              defectId,
              contractorId,
              officerId: officer.id,
              completedAt,
              createdAt: completedAt,
              photoKey: key,
              status: i === 2 ? 'SUBMITTED' : i === 4 ? 'REJECTED' : 'APPROVED',
              notes: 'Damaged section excavated, resurfaced and compacted.',
              expenditureInr: seededCost,
              contractRef: seededContract,
              warrantyMonths: seededWarrantyMonths,
              warrantyStartsAt: seededWarrantyMonths != null ? completedAt : null,
              warrantyExpiresAt,
            },
          })
          await tx.image.create({
            data: {
              dataset: 'demo',
              storageKey: key,
              mimeType: 'image/jpeg',
              repairId,
              uploaderId: officer.id,
              byteSize: after.length,
              createdAt: completedAt,
            },
          })
          if (i !== 2)
            await tx.verification.create({
              data: {
                dataset: 'demo',
                role: 'INSPECTOR',
                reviewerId: inspector.id,
                repairId,
                decision: i === 4 ? 'REJECT' : 'APPROVE',
                notes:
                  i === 4
                    ? 'Please cover the full lane edge.'
                    : 'Surface is level with the adjoining lane.',
                createdAt: new Date(completedAt.getTime() + 86400000),
              },
            })
        }
      }
      for (const [i, user] of users.entries()) {
        const id = fixedId(7, i)
        await tx.notification.upsert({
          where: { id },
          create: {
            id,
            dataset: 'demo',
            userId: user.id,
            message: 'Welcome to the NCR demonstration. All sample cases are fictional.',
          },
          update: {},
        })
      }
    },
    { timeout: 20000 },
  )
}
async function main() {
  const env = process.env
  if (env.NODE_ENV !== 'development' || !env.DATABASE_URL) throw new Error('Development only')
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) })
  try {
    if (process.argv.includes('--create-admin')) {
      if (env.DATASET !== 'live') throw new Error()
      const { email, password, name } = registerSchema.parse({
        name: 'Local Administrator',
        email: env.ADMIN_EMAIL,
        password: env.ADMIN_PASSWORD,
      })
      await db.user.create({
        data: {
          email,
          name,
          role: 'ADMINISTRATOR',
          dataset: 'live',
          passwordHash: await bcrypt.hash(password, 11),
        },
      })
      console.log('Local administrator created.')
    } else {
      if (env.DATASET !== 'demo' || !env.UPLOAD_DIR) throw new Error('Demo dataset required')
      await seed(db, passwordSchema.parse(env.DEMO_PASSWORD), env.UPLOAD_DIR)
      console.log('Demo ready: 4 accounts, 6 synthetic cases across Ghaziabad, Noida and Delhi.')
    }
  } finally {
    await db.$disconnect()
  }
}
main().catch(() => {
  console.error(
    'Account setup failed. Check the development dataset, credentials and existing accounts.',
  )
  process.exitCode = 1
})
