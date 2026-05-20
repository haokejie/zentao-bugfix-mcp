import fastifyStatic from '@fastify/static'
import type { FastifyInstance, FastifyReply } from 'fastify'
import { ToolError } from '@zentao-bugfix/zentao-core'
import type { McpHttpContainer } from '../types.js'

function isReservedPath(pathname: string, mcpPath: string): boolean {
  const normalizedMcpPath = mcpPath.replace(/\/+$/, '')
  return pathname === normalizedMcpPath ||
    pathname.startsWith(`${normalizedMcpPath}/`) ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/files/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    pathname === '/healthz'
}

function sendIndex(reply: FastifyReply) {
  reply.header('Cache-Control', 'no-cache')
  return reply.sendFile('index.html', { maxAge: 0, immutable: false })
}

export async function registerAdminWebRoutes(app: FastifyInstance, container: McpHttpContainer) {
  if (container.adminWebDir) {
    await app.register(fastifyStatic, {
      root: container.adminWebDir,
      prefix: '/',
      wildcard: false,
      index: false,
      maxAge: '1y',
      immutable: true
    })
  }

  app.get('/', async (_request, reply) => {
    if (!container.adminWebDir) {
      throw new ToolError('ADMIN_WEB_NOT_BUILT', 'Admin web dist directory is not configured or built')
    }
    return sendIndex(reply)
  })

  app.setNotFoundHandler((request, reply) => {
    const pathname = new URL(request.url, 'http://local').pathname
    if (isReservedPath(pathname, container.serverConfig.path)) {
      reply.code(404).send({
        ok: false,
        error: {
          code: 'HTTP_NOT_FOUND',
          message: `${request.method} ${pathname} is not supported by MCP HTTP server`
        }
      })
      return
    }

    if (!container.adminWebDir) {
      throw new ToolError('ADMIN_WEB_NOT_BUILT', 'Admin web dist directory is not configured or built')
    }
    return sendIndex(reply)
  })
}
