import type { Express, Request, Response, RequestHandler } from 'express'
import { randomUUID, randomBytes } from 'node:crypto'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcrypt'
import { parse } from 'cookie'
import { rateLimit } from 'express-rate-limit'
import {
  loginSchema,
  registerSchema,
  profileSchema,
  type Role,
  type User,
} from '@roadwatch/contracts'
import type { PrismaClient, Prisma } from './generated/client.js'
import type { Config } from './config.js'
import { Problem, ensure } from './http.js'

export const safeUser = {
  id: true,
  name: true,
  email: true,
  city: true,
  role: true,
  origin: true,
  active: true,
} as const
const lifetime = 7 * 24 * 60 * 60
const issuer = 'roadwatch-api'
const dummyHash = bcrypt.hash(randomBytes(32).toString('hex'), 11)
type Handler = (req: Request, res: Response, user: User) => Promise<void>

// Use one visibility rule for the case list and its private photographs.
export function visibleCases(user: User): Prisma.DefectWhereInput {
  switch (user.role) {
    case 'CONTRACTOR':
      return { dataset: 'demo', contractor: { demoAccess: { some: { userId: user.id } } } }
    case 'CITIZEN':
      return {
        OR: [
          { reports: { some: { reporterId: user.id } } },
          { reports: { some: { supports: { some: { userId: user.id } } } } },
        ],
      }
    case 'MUNICIPAL_OFFICER':
      return { officerId: user.id }
    case 'INSPECTOR':
      return {
        OR: [
          { inspections: { some: { inspectorId: user.id } } },
          { repairs: { some: {} } },
          { reports: { some: { possibleRecurrence: true } } },
          { reports: { some: { images: { some: { reuseFlagged: true } } } } },
        ],
      }
    case 'ADMINISTRATOR':
      return {}
  }
}

export type OptionalUser = (req: Request) => Promise<User | null>

// Resolve at read time so older notifications also respect role changes.
export function notificationTarget(role: Role, path: string | null) {
  if (!path) return null
  if (role === 'CITIZEN' && ['/accountability', '/inspections'].includes(path)) return '/my-reports'
  if (path === '/repair-verification' && role !== 'CITIZEN' && role !== 'INSPECTOR') return '/my-reports'
  return path
}

export function installAuth(app: Express, db: PrismaClient, config: Config) {
  const dataset = config.DATASET
  const production = config.NODE_ENV === 'production'
  const cookie = production ? '__Host-roadwatch' : 'roadwatch'
  const cookieSettings = { httpOnly: true, secure: production, sameSite: 'lax' as const, path: '/' }
  const audience = 'roadwatch-web:' + dataset
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Try again in 15 minutes.' },
  })
  const allowed = (user: User) =>
    user.active &&
    (user.role !== 'CONTRACTOR' || config.HACKATHON === 'isolated') &&
    (dataset === 'demo' || (user.origin === 'submitted' && !user.email.endsWith('@roadwatch.test')))
  async function readSession(req: Request) {
    const token = parse(req.headers.cookie || '')[cookie]
    if (!token) return null
    let claims
    try {
      claims = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'], issuer, audience })
    } catch {
      return null
    }
    if (typeof claims === 'string' || !claims.jti || !claims.sub || !claims.exp) return null
    const session = await db.session.findFirst({
      where: {
        id: claims.jti,
        dataset,
        userId: claims.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, user: { select: safeUser } },
    })
    return session && allowed(session.user) ? session : null
  }
  const protect =
    (roles: Role[], handler: Handler): RequestHandler =>
    async (req, res) => {
      const session = await readSession(req)
      ensure(session, 401, 'Please log in to continue.')
      ensure(
        !roles.length || roles.includes(session.user.role),
        403,
        'Your role cannot perform this action.',
      )
      await handler(req, res, session.user)
    }
  async function issue(req: Request, res: Response, user: User, created = false) {
    const previous = await readSession(req)
    const id = randomUUID()
    const token = jwt.sign({}, config.JWT_SECRET, {
      algorithm: 'HS256',
      subject: user.id,
      jwtid: id,
      issuer,
      audience,
      expiresIn: lifetime,
    })
    await db.$transaction(async (tx) => {
      if (previous)
        await tx.session.update({ where: { id: previous.id }, data: { revokedAt: new Date() } })
      await tx.session.create({
        data: { id, dataset, userId: user.id, expiresAt: new Date(Date.now() + lifetime * 1000) },
      })
      await tx.activityLog.create({
        data: { dataset, actorId: user.id, action: created ? 'REGISTER' : 'LOGIN' },
      })
    })
    res
      .cookie(cookie, token, { ...cookieSettings, maxAge: lifetime * 1000 })
      .status(created ? 201 : 200)
      .json({ user })
  }
  app.post('/api/auth/register', limiter, async (req, res) => {
    ensure(!config.HACKATHON, 403, 'Use an assigned hackathon account.')
    const { name, email, password } = registerSchema.parse(req.body)
    const passwordHash = await bcrypt.hash(password, 11)
    const user = await db.user
      .create({ data: { name, email, passwordHash, dataset, role: 'CITIZEN' }, select: safeUser })
      .catch((err) => {
        if (err.code === 'P2002')
          throw new Problem(409, 'This email is already registered. Try logging in.')
        throw err
      })
    await issue(req, res, user, true)
  })
  app.post('/api/auth/login', limiter, async (req, res) => {
    const { email, password } = loginSchema.parse(req.body)
    const record = await db.user.findFirst({
      where: { email, dataset },
      select: { ...safeUser, passwordHash: true },
    })
    const valid = await bcrypt.compare(password, record?.passwordHash ?? (await dummyHash))
    ensure(
      record && valid && allowed(record),
      401,
      'Incorrect email or password, or account unavailable.',
    )
    const { passwordHash: _, ...user } = record
    await issue(req, res, user)
  })
  app.get('/api/auth/session', async (req, res) => {
    res.json({ user: (await readSession(req))?.user ?? null })
  })
  app.get(
    '/api/auth/me',
    protect([], async (_req, res, user) => {
      res.json({ user })
    }),
  )
  app.patch(
    '/api/auth/profile',
    protect([], async (req, res, user) => {
      const { name, city } = profileSchema.parse(req.body)
      const [updated] = await db.$transaction([
        db.user.update({
          where: { id: user.id, dataset },
          data: { name, city: city || null },
          select: safeUser,
        }),
        db.activityLog.create({ data: { dataset, actorId: user.id, action: 'EDIT_PROFILE' } }),
      ])
      res.json({ user: updated })
    }),
  )
  app.post('/api/auth/logout', async (req, res) => {
    const current = await readSession(req)
    if (current)
      await db.$transaction([
        db.session.update({ where: { id: current.id }, data: { revokedAt: new Date() } }),
        db.activityLog.create({ data: { dataset, actorId: current.user.id, action: 'LOGOUT' } }),
      ])
    res.clearCookie(cookie, cookieSettings).status(204).end()
  })
  app.get(
    '/api/notifications',
    protect([], async (_req, res, user) => {
      const items = await db.notification.findMany({
        where: { dataset, userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: {
          id: true,
          message: true,
          category: true,
          actionUrl: true,
          defectId: true,
          readAt: true,
          createdAt: true,
        },
      })
      res.json(items.map((n) => ({ ...n, actionUrl: notificationTarget(user.role, n.actionUrl) })))
    }),
  )
  app.post(
    '/api/notifications/read',
    protect([], async (_req, res, user) => {
      await db.notification.updateMany({
        where: { dataset, userId: user.id, readAt: null },
        data: { readAt: new Date() },
      })
      res.status(204).end()
    }),
  )
  app.locals.readOptionalUser = async (req: Request): Promise<User | null> =>
    (await readSession(req))?.user ?? null
  return protect
}
export type Protect = ReturnType<typeof installAuth>
