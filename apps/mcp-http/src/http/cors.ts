import cors from '@fastify/cors'
import type { FastifyInstance } from 'fastify'
import { ToolError } from '@zentao-bugfix/zentao-core'
import type { McpHttpRuntimeConfig } from '../types.js'

const LOCAL_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i

export function isAllowedOrigin(origin: string, config: McpHttpRuntimeConfig): boolean {
  if (LOCAL_ORIGIN_PATTERN.test(origin)) return true
  if (config.allowedOrigins.includes('*')) return true
  return config.allowedOrigins.includes(origin)
}

export function assertOrigin(origin: string | undefined, config: McpHttpRuntimeConfig) {
  if (origin && !isAllowedOrigin(origin, config)) {
    throw new ToolError('HTTP_ORIGIN_FORBIDDEN', `Origin is not allowed: ${origin}`)
  }
}

export async function registerCors(app: FastifyInstance, config: McpHttpRuntimeConfig) {
  await app.register(cors, {
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, false)
        return
      }
      if (isAllowedOrigin(origin, config)) {
        callback(null, true)
        return
      }
      callback(new ToolError('HTTP_ORIGIN_FORBIDDEN', `Origin is not allowed: ${origin}`), false)
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Mcp-Session-Id', 'Last-Event-ID'],
    preflight: true,
    strictPreflight: true
  })
}
