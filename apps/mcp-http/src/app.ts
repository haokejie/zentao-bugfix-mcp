import Fastify from 'fastify'
import { createContainer } from './container.js'
import { registerCors } from './http/cors.js'
import { registerErrorHandler } from './http/errors.js'
import { registerAdminApiRoutes } from './routes/admin-api.js'
import { registerAdminWebRoutes } from './routes/admin-web.js'
import { registerFileRoutes } from './routes/files.js'
import { registerHealthRoutes } from './routes/health.js'
import { registerMcpRoutes } from './routes/mcp.js'
import type { McpHttpApp, McpHttpServerOptions } from './types.js'

export async function createMcpHttpApp(options: McpHttpServerOptions = {}): Promise<McpHttpApp> {
  const container = await createContainer(options)
  const app = Fastify({
    logger: false,
    bodyLimit: container.serverConfig.requestBodyLimit
  })

  registerErrorHandler(app)
  await registerCors(app, container.serverConfig)

  registerHealthRoutes(app, container)
  registerAdminApiRoutes(app, container)
  registerFileRoutes(app, container)
  registerMcpRoutes(app, container)
  await registerAdminWebRoutes(app, container)

  return { app, container }
}
