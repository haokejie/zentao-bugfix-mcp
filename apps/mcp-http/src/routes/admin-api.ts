import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import {
  loadConfig,
  ToolError,
  ZentaoClient,
  ZentaoService,
  type JsonObject,
  type RequestLogSource,
  type RequestLogStatus,
  type RuntimeConfig,
  type ZentaoConfig
} from '@zentao-bugfix/zentao-core'
import { errorPayload, statusForError } from '../http/errors.js'
import { clientIp, headerText } from '../http/request-context.js'
import type { McpHttpContainer } from '../types.js'

const CONFIG_KEYS = new Set([
  'baseUrl',
  'account',
  'password',
  'token',
  'allowedProducts',
  'allowedProjects',
  'allowedExecutions',
  'allowWriteComment',
  'allowAssignBug',
  'allowConfirmBug',
  'allowResolveBug',
  'allowCloseBug',
  'allowAllRestWrite',
  'attachmentDir',
  'requestTimeoutMs'
])

type AdminHandler = (request: FastifyRequest, reply: FastifyReply) => Promise<void>

function jsonObjectBody(body: unknown): JsonObject {
  if (body === undefined || body === null) return {}
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw new ToolError('HTTP_BAD_REQUEST', 'Request body must be a JSON object')
  }
  return body as JsonObject
}

function runtimeConfigPatch(body: JsonObject, previous: RuntimeConfig): RuntimeConfig {
  const next: RuntimeConfig = { ...previous }
  for (const [key, value] of Object.entries(body)) {
    if (!CONFIG_KEYS.has(key)) continue
    if ((key === 'password' || key === 'token') && value === '') continue
    ;(next as Record<string, unknown>)[key] = value
  }
  return next
}

function sanitizeEffectiveConfig(config: ZentaoConfig) {
  return {
    baseUrl: config.baseUrl,
    account: config.account,
    passwordConfigured: Boolean(config.password),
    tokenConfigured: Boolean(config.token),
    allowedProducts: config.allowedProducts ? [...config.allowedProducts] : undefined,
    allowedProjects: config.allowedProjects ? [...config.allowedProjects] : undefined,
    allowedExecutions: config.allowedExecutions ? [...config.allowedExecutions] : undefined,
    allowWriteComment: config.allowWriteComment,
    allowAssignBug: config.allowAssignBug,
    allowConfirmBug: config.allowConfirmBug,
    allowResolveBug: config.allowResolveBug,
    allowCloseBug: config.allowCloseBug,
    allowAllRestWrite: config.allowAllRestWrite,
    attachmentDir: config.attachmentDir,
    requestTimeoutMs: config.requestTimeoutMs
  }
}

function adminRoute(container: McpHttpContainer, handler: AdminHandler): AdminHandler {
  return async (request, reply) => {
    const startedAt = Date.now()
    try {
      await handler(request, reply)
    } catch (error) {
      if (!reply.sent) {
        reply.code(statusForError(error)).send(errorPayload(error))
      }
    } finally {
      await container.logStore.append({
        source: 'admin-api',
        clientIp: clientIp(request.raw, container.serverConfig.trustProxy),
        userAgent: headerText(request.headers['user-agent']),
        method: request.method,
        path: new URL(request.url, 'http://local').pathname,
        status: reply.raw.statusCode >= 400 ? 'error' : 'ok',
        durationMs: Date.now() - startedAt
      })
    }
  }
}

export function registerAdminApiRoutes(app: FastifyInstance, container: McpHttpContainer) {
  app.post('/api/login', adminRoute(container, async (request, reply) => {
    const body = jsonObjectBody(request.body)
    const secret = typeof body.password === 'string' ? body.password : typeof body.token === 'string' ? body.token : ''
    reply.send({ ok: true, data: container.adminAuth.login(secret) })
  }))

  app.get('/api/session', adminRoute(container, async (request, reply) => {
    container.adminAuth.assertRequest(request.raw)
    reply.send({ ok: true, data: { authenticated: true, authRequired: container.adminAuth.isRequired() } })
  }))

  app.get('/api/config', adminRoute(container, async (request, reply) => {
    container.adminAuth.assertRequest(request.raw)
    reply.send({
      ok: true,
      data: {
        stored: await container.configStore.readSanitized(),
        effective: sanitizeEffectiveConfig(container.runtime.getConfig())
      }
    })
  }))

  app.put('/api/config', adminRoute(container, async (request, reply) => {
    container.adminAuth.assertRequest(request.raw)
    const body = jsonObjectBody(request.body)
    const saved = await container.configStore.write(runtimeConfigPatch(body, await container.configStore.read()))
    await container.runtime.reload()
    reply.send({ ok: true, data: { config: saved, reloaded: true } })
  }))

  app.post('/api/config/test', adminRoute(container, async (request, reply) => {
    container.adminAuth.assertRequest(request.raw)
    const body = jsonObjectBody(request.body)
    const candidate = runtimeConfigPatch(body, await container.configStore.read())
    const config = loadConfig(candidate)
    const service = new ZentaoService(new ZentaoClient(config), config)
    reply.send({ ok: true, data: await service.healthCheck({ forceTokenRefresh: true }) })
  }))

  app.post('/api/config/reload', adminRoute(container, async (request, reply) => {
    container.adminAuth.assertRequest(request.raw)
    await container.runtime.reload()
    reply.send({ ok: true, data: { reloaded: true, config: sanitizeEffectiveConfig(container.runtime.getConfig()) } })
  }))

  app.get('/api/logs/requests', adminRoute(container, async (request, reply) => {
    container.adminAuth.assertRequest(request.raw)
    const url = new URL(request.url, 'http://local')
    const status = url.searchParams.get('status') as RequestLogStatus | null
    const source = url.searchParams.get('source') as RequestLogSource | null
    reply.send({
      ok: true,
      data: await container.logStore.query({
        limit: Number(url.searchParams.get('limit') || 100),
        status: status === 'ok' || status === 'error' ? status : undefined,
        source: source === 'mcp-http' || source === 'admin-api' || source === 'debug-api' ? source : undefined,
        toolName: url.searchParams.get('toolName') || undefined
      })
    })
  }))

  app.get('/api/logs/requests/:id', adminRoute(container, async (request, reply) => {
    container.adminAuth.assertRequest(request.raw)
    const id = (request.params as { id?: string }).id
    const item = id ? await container.logStore.findById(id) : undefined
    if (!item) throw new ToolError('ADMIN_LOG_NOT_FOUND', `Request log not found: ${id || ''}`)
    reply.send({ ok: true, data: item })
  }))

  app.delete('/api/logs/requests', adminRoute(container, async (request, reply) => {
    container.adminAuth.assertRequest(request.raw)
    reply.send({ ok: true, data: await container.logStore.prune() })
  }))

  app.all('/api/*', adminRoute(container, async (request) => {
    container.adminAuth.assertRequest(request.raw)
    throw new ToolError('ADMIN_NOT_FOUND', `${request.method} ${new URL(request.url, 'http://local').pathname} is not a supported admin API`)
  }))
}
