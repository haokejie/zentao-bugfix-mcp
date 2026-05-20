import { ToolError } from '@zentao-bugfix/zentao-core'
import type { McpHttpRuntimeConfig } from '../types.js'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])

function normalizeHostForLocalCheck(host: string): string {
  const value = host.trim().toLowerCase()
  if (!value) return value

  if (value.startsWith('[')) {
    const end = value.indexOf(']')
    if (end > 0) return value.slice(1, end)
  }

  const colonCount = value.split(':').length - 1
  if (colonCount === 1) return value.split(':')[0] || value
  return value
}

export function isLocalHost(host: string): boolean {
  const normalized = normalizeHostForLocalCheck(host)
  return LOCAL_HOSTS.has(normalized) ||
    normalized === '0:0:0:0:0:0:0:1' ||
    normalized === '::ffff:127.0.0.1'
}

export function assertStartupSafe(config: McpHttpRuntimeConfig) {
  if (isLocalHost(config.host)) return
  if (!config.mcpAuthToken) {
    throw new ToolError('MCP_HTTP_AUTH_REQUIRED', 'ZENTAO_MCP_HTTP_AUTH_TOKEN is required when MCP HTTP listens on a non-localhost host')
  }
  if (!config.adminPassword && !config.adminToken) {
    throw new ToolError('ADMIN_AUTH_REQUIRED', 'ZENTAO_ADMIN_PASSWORD or ZENTAO_ADMIN_TOKEN is required when admin API listens on a non-localhost host')
  }
}
