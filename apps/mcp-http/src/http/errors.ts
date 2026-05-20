import type { FastifyInstance } from 'fastify'
import { fail, ToolError } from '@zentao-bugfix/zentao-core'

export function statusForError(error: unknown): number {
  if (!(error instanceof ToolError)) return 500
  if (
    error.code === 'FILE_DOWNLOAD_TOKEN_MISSING' ||
    error.code === 'FILE_DOWNLOAD_TOKEN_INVALID' ||
    error.code === 'FILE_DOWNLOAD_TOKEN_EXPIRED'
  ) return 401
  if (error.code.includes('UNAUTHORIZED') || error.code.includes('AUTH_REQUIRED')) return 401
  if (error.code.includes('TOKEN_INVALID') || error.code.includes('TOKEN_EXPIRED') || error.code.includes('TOKEN_MISSING')) return 401
  if (error.code.includes('FORBIDDEN')) return 403
  if (error.code.includes('NOT_FOUND')) return 404
  if (error.code.includes('METHOD_NOT_ALLOWED')) return 405
  if (error.code.includes('TOO_LARGE')) return 413
  if (error.code.includes('BAD_REQUEST') || error.code.includes('INVALID') || error.code.includes('MISSING')) return 400
  return 500
}

export function errorPayload(error: unknown) {
  return { ok: false, error: fail(error, 'zentao-rest-v1').error }
}

export function registerErrorHandler(app: FastifyInstance) {
  app.setErrorHandler((error, _request, reply) => {
    reply.code(statusForError(error)).send(errorPayload(error))
  })
}
