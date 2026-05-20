import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { ZentaoServiceApi } from '@zentao-bugfix/zentao-core'
import { registerTools, type RegisterToolsOptions } from './tools/index.js'
import { MCP_NAME, MCP_VERSION } from './version.js'

export type CreateMcpServerOptions = RegisterToolsOptions

export function createMcpServer(service: ZentaoServiceApi, options: CreateMcpServerOptions = {}): McpServer {
  const server = new McpServer({
    name: MCP_NAME,
    version: MCP_VERSION
  })

  registerTools(server, service, options)
  return server
}
