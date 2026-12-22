import type { ErrorRequestHandler, RequestHandler } from 'express'
import { ZodError } from 'zod'
import { MulterError } from 'multer'
import type { Config } from './config.js'
import { Prisma } from './generated/client.js'

export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
export function ensure(value: unknown, status: number, message: string): asserts value {
  if (!value) throw new Problem(status, message)
}
export const writeGuard =
  (config: Config): RequestHandler =>
  (req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    })
    if (['GET', 'HEAD'].includes(req.method)) return next()
    const origin = req.get('origin')
    const allowed = config.APP_ORIGIN || req.protocol + '://' + req.get('host')
    const source = req.get('sec-fetch-site')
    ensure(
      (!origin || origin === allowed) && (!source || source === 'same-origin' || source === 'none'),
      403,
      'Please submit from RoadWatch.',
    )
    ensure(
      req.is('application/json') ||
        (req.is('multipart/form-data') && req.get('x-roadwatch') === '1'),
      415,
      'Send JSON or a RoadWatch upload.',
    )
    next()
  }
export const errors: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof Problem) {
    res.status(err.status).json({ error: err.message })
    return
  }
  if (err instanceof ZodError) {
    res.status(400).json({ error: err.issues[0]?.message ?? 'Check the form fields.' })
    return
  }
  if (err instanceof MulterError) {
    res.status(400).json({ error: 'Choose one photo, no larger than 5 MB.' })
    return
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002' || err.code === 'P2034') {
      res
        .status(409)
        .json({ error: 'This record already exists or was updated. Refresh and try again.' })
      return
    }
    if (err.code === 'P2025') {
      res.status(404).json({ error: 'Record not found.' })
      return
    }
  }
  if (err.status === 400 || err.status === 413) {
    res.status(err.status).json({ error: 'Invalid request body.' })
    return
  }
  res.status(503).json({ error: 'RoadWatch is temporarily unavailable. Try again.' })
}
