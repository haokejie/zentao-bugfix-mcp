import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { FastifyInstance } from 'fastify'
import {
  ToolError,
  ZentaoClient
} from '@zentao-bugfix/zentao-core'
import { errorPayload, statusForError } from '../http/errors.js'
import { clientIp, headerText } from '../http/request-context.js'
import { handleRawResponseError } from '../http/response.js'
import type { McpHttpContainer } from '../types.js'

function attachmentDisposition(fileName: string): string {
  const asciiName = fileName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_') || 'zentao-file'
  return `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
}

export function registerFileRoutes(app: FastifyInstance, container: McpHttpContainer) {
  app.all('/files/download', async (request, reply) => {
    const startedAt = Date.now()
    let fileId: number | undefined
    let failed = false

    try {
      if (request.method !== 'GET') {
        throw new ToolError('FILE_DOWNLOAD_METHOD_NOT_ALLOWED', 'File download only supports GET')
      }

      const url = new URL(request.url, 'http://local')
      const token = url.searchParams.get('token')?.trim()
      if (!token) {
        throw new ToolError('FILE_DOWNLOAD_TOKEN_MISSING', 'Missing download token')
      }

      const ticket = container.downloadTickets.consume(token)
      fileId = ticket.fileId

      const client = new ZentaoClient(container.runtime.getConfig())
      const file = await client.openFileDownload(ticket.fileId, ticket.fileName)
      if (!file.response.body) {
        throw new ToolError('FILE_DOWNLOAD_BODY_MISSING', 'ZenTao file download response did not include a body')
      }

      const headers: Record<string, string> = {
        'Content-Type': file.mimeType || 'application/octet-stream',
        'Content-Disposition': attachmentDisposition(file.name),
        'Cache-Control': 'private, no-store',
        'X-Zentao-File-Id': String(file.id)
      }
      if (file.contentLength !== undefined) headers['Content-Length'] = String(file.contentLength)

      reply.hijack()
      reply.raw.writeHead(200, headers)
      await pipeline(Readable.fromWeb(file.response.body as any), reply.raw)
    } catch (error) {
      failed = true
      if (reply.sent) {
        handleRawResponseError(reply.raw, error, 'file download')
      } else {
        reply.code(statusForError(error)).send(errorPayload(error))
      }
    } finally {
      await container.logStore.append({
        source: 'mcp-http',
        clientIp: clientIp(request.raw, container.serverConfig.trustProxy),
        userAgent: headerText(request.headers['user-agent']),
        method: request.method,
        path: new URL(request.url, 'http://local').pathname,
        toolName: 'zentao_download_file',
        restRoute: fileId ? `/files/${fileId}` : undefined,
        status: failed || reply.raw.statusCode >= 400 ? 'error' : 'ok',
        durationMs: Date.now() - startedAt,
        summary: fileId ? { fileId } : undefined
      })
    }
  })
}
