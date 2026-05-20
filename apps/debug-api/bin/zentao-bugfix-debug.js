#!/usr/bin/env node
import { startDebugHttpServer } from '../dist/debug-server.js'

startDebugHttpServer().catch((error) => {
  console.error('[zentao-bugfix-debug] startup failed:', error)
  process.exit(1)
})
