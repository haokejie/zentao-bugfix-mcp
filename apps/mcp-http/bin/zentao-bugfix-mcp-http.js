#!/usr/bin/env node
import { startHttpMcpServer } from '../dist/main.js'

startHttpMcpServer().catch((error) => {
  console.error('[zentao-bugfix-mcp-http] startup failed:', error)
  process.exit(1)
})
