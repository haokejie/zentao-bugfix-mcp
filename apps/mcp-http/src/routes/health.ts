import type { FastifyInstance } from 'fastify'
import type { McpHttpContainer } from '../types.js'

export function registerHealthRoutes(app: FastifyInstance, container: McpHttpContainer) {
  app.get('/healthz', async () => ({
    ok: true,
    data: {
      name: 'zentao-bugfix-mcp-http',
      mcpPath: container.serverConfig.path,
      adminAuthRequired: container.adminAuth.isRequired(),
      adminWebEnabled: Boolean(container.adminWebDir)
    }
  }))
}
