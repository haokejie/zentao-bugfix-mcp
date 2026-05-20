#!/usr/bin/env node

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createMcpServer, MCP_NAME, MCP_VERSION } from '@zentao-bugfix/mcp-tools'
import { createZentaoRuntime } from '@zentao-bugfix/zentao-core'

async function main() {
  const runtime = await createZentaoRuntime()
  const server = createMcpServer(runtime)
  const transport = new StdioServerTransport()
  await server.connect(transport)

  console.error(`[${MCP_NAME}] v${MCP_VERSION} started`)
  console.error(`[${MCP_NAME}] baseUrl=${runtime.getConfig().baseUrl || '(not configured)'}`)
}

main().catch((error) => {
  console.error(`[${MCP_NAME}] startup failed:`, error)
  process.exit(1)
})
