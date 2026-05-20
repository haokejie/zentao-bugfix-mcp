import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { FastifyInstance } from 'fastify'
import { createMcpHttpApp } from './app.js'
import type { McpHttpServerOptions } from './types.js'

export async function startHttpMcpServer(options: McpHttpServerOptions = {}): Promise<FastifyInstance> {
  const { app, container } = await createMcpHttpApp(options)
  const { serverConfig } = container

  await app.listen({ host: serverConfig.host, port: serverConfig.port })
  console.error(`[zentao-bugfix-mcp-http] listening on http://${serverConfig.host}:${serverConfig.port}${serverConfig.path}`)
  console.error(`[zentao-bugfix-mcp-http] admin API on http://${serverConfig.host}:${serverConfig.port}/api`)
  console.error(`[zentao-bugfix-mcp-http] admin web on http://${serverConfig.host}:${serverConfig.port}/`)
  return app
}

const currentFile = fileURLToPath(import.meta.url)
const invokedFile = process.argv[1] ? path.resolve(process.argv[1]) : undefined

if (invokedFile && path.resolve(currentFile) === invokedFile) {
  startHttpMcpServer().catch((error) => {
    console.error('[zentao-bugfix-mcp-http] startup failed:', error)
    process.exit(1)
  })
}
