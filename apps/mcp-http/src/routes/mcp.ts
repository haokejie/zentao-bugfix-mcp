import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import type { FastifyInstance } from 'fastify'
import { createMcpServer } from '@zentao-bugfix/mcp-tools'
import {
  sanitizeLogValue,
  type ZentaoServiceApi
} from '@zentao-bugfix/zentao-core'
import { assertMcpAuth } from '../http/auth.js'
import { errorPayload, statusForError } from '../http/errors.js'
import {
  clientIp,
  headerText,
  publicBaseUrl,
  requestContext
} from '../http/request-context.js'
import { handleRawResponseError } from '../http/response.js'
import type { McpHttpContainer } from '../types.js'

function mcpRequestSummary(parsedBody: unknown): { mcpMethod?: string, toolName?: string, restRoute?: string, dryRun?: boolean } {
  const item = Array.isArray(parsedBody) ? parsedBody[0] : parsedBody
  if (!item || typeof item !== 'object') return {}
  const record = item as Record<string, unknown>
  const params = record.params && typeof record.params === 'object' ? record.params as Record<string, unknown> : {}
  const args = params.arguments && typeof params.arguments === 'object' ? params.arguments as Record<string, unknown> : {}

  return {
    mcpMethod: typeof record.method === 'string' ? record.method : undefined,
    toolName: typeof params.name === 'string' ? params.name : undefined,
    restRoute: typeof args.path === 'string' ? args.path : undefined,
    dryRun: typeof args.dryRun === 'boolean' ? args.dryRun : undefined
  }
}

function createHttpMcpService(container: McpHttpContainer, request: import('node:http').IncomingMessage): ZentaoServiceApi {
  const { runtime, downloadTickets, serverConfig } = container
  return {
    healthCheck: (options) => runtime.healthCheck(options),
    getWorkflowGuide: (options) => runtime.getWorkflowGuide(options),
    searchApi: (options) => runtime.searchApi(options),
    callApi: (options) => runtime.callApi(options),
    listBugs: (options) => runtime.listBugs(options),
    listMyWork: (options) => runtime.listMyWork(options),
    getBug: (options) => runtime.getBug(options),
    addBugComment: (options) => runtime.addBugComment(options),
    confirmBug: (options) => runtime.confirmBug(options),
    resolveBug: (options) => runtime.resolveBug(options),
    downloadFile: async ({ fileId, fileName }) => {
      const ticket = downloadTickets.create(fileId, fileName)
      const downloadUrl = new URL('/files/download', publicBaseUrl(request, serverConfig))
      downloadUrl.searchParams.set('token', ticket.token)

      return {
        id: fileId,
        name: fileName,
        mode: 'signed-url',
        transport: 'http',
        downloadUrl: downloadUrl.toString(),
        expiresAt: ticket.expiresAt,
        expiresInSeconds: serverConfig.fileDownloadTokenTtlSeconds,
        usage: 'Download this URL from the MCP client machine before it expires. The HTTP MCP server streams the ZenTao file and does not persist it in the container.'
      }
    }
  }
}

export function registerMcpRoutes(app: FastifyInstance, container: McpHttpContainer) {
  app.all(container.serverConfig.path, async (request, reply) => {
    const parsedBody = request.method === 'POST' ? request.body : undefined
    const summary = mcpRequestSummary(parsedBody)
    const startedAt = Date.now()
    const context = {
      clientIp: clientIp(request.raw, container.serverConfig.trustProxy),
      userAgent: headerText(request.headers['user-agent']),
      method: request.method,
      path: new URL(request.url, 'http://local').pathname
    }
    let transport: StreamableHTTPServerTransport | undefined

    try {
      assertMcpAuth(request.raw, container.serverConfig)
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true
      })
      const mcpServer = createMcpServer(createHttpMcpService(container, request.raw), {
        onToolCall: async (event) => {
          const toolContext = requestContext.getStore()
          const args = event.args && typeof event.args === 'object' ? event.args as Record<string, unknown> : {}
          await container.logStore.append({
            source: 'mcp-http',
            clientIp: toolContext?.clientIp,
            userAgent: toolContext?.userAgent,
            method: toolContext?.method,
            path: toolContext?.path,
            toolName: event.toolName,
            restRoute: typeof args.path === 'string' ? args.path : undefined,
            dryRun: typeof args.dryRun === 'boolean' ? args.dryRun : undefined,
            status: event.ok ? 'ok' : 'error',
            errorCode: event.errorCode,
            durationMs: event.durationMs,
            summary: args
          })
        }
      })

      await mcpServer.connect(transport)
      reply.hijack()

      await requestContext.run(context, async () => {
        await transport?.handleRequest(request.raw, reply.raw, parsedBody)
      })

      if (summary.mcpMethod && summary.mcpMethod !== 'tools/call') {
        await container.logStore.append({
          source: 'mcp-http',
          ...context,
          mcpMethod: summary.mcpMethod,
          toolName: summary.toolName,
          restRoute: summary.restRoute,
          dryRun: summary.dryRun,
          status: reply.raw.statusCode >= 400 ? 'error' : 'ok',
          durationMs: Date.now() - startedAt,
          summary: sanitizeLogValue(summary)
        })
      }
    } catch (error) {
      if (reply.sent) {
        handleRawResponseError(reply.raw, error, 'MCP request')
      } else {
        reply.code(statusForError(error)).send(errorPayload(error))
      }
    } finally {
      if (transport) {
        await transport.close().catch((error) => {
          console.error('[zentao-bugfix-mcp-http] MCP transport close failed:', error)
        })
      }
    }
  })
}
