import type { FastifyInstance } from 'fastify'
import type {
  ReloadableZentaoRuntime,
  RequestLogStore,
  RuntimeConfigStore
} from '@zentao-bugfix/zentao-core'
import type { AdminAuth } from './http/auth.js'
import type { FileDownloadTicketStore } from './services/download-ticket-store.js'

export type McpHttpServerOptions = {
  host?: string
  port?: number
  path?: string
  configStore?: RuntimeConfigStore
  requestLogStore?: RequestLogStore
}

export type McpHttpRuntimeConfig = {
  host: string
  port: number
  path: string
  allowedOrigins: string[]
  mcpAuthToken?: string
  adminPassword?: string
  adminToken?: string
  adminWebDir?: string
  requestBodyLimit: number
  trustProxy: boolean
  fileDownloadTokenTtlSeconds: number
}

export type RequestContext = {
  clientIp?: string
  userAgent?: string
  method?: string
  path?: string
}

export type McpHttpContainer = {
  serverConfig: McpHttpRuntimeConfig
  configStore: RuntimeConfigStore
  logStore: RequestLogStore
  adminAuth: AdminAuth
  runtime: ReloadableZentaoRuntime
  adminWebDir?: string
  downloadTickets: FileDownloadTicketStore
}

export type McpHttpApp = {
  app: FastifyInstance
  container: McpHttpContainer
}
