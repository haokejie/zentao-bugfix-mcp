import type { McpHttpRuntimeConfig, McpHttpServerOptions } from '../types.js'

export function optionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim()
  return value ? value : undefined
}

function boolEnv(name: string, defaultValue = false): boolean {
  const value = optionalEnv(name)
  if (!value) return defaultValue
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase())
}

function positiveIntEnv(name: string, defaultValue: number): number {
  const value = Number(optionalEnv(name))
  return Number.isInteger(value) && value > 0 ? value : defaultValue
}

function splitList(value?: string): string[] {
  return value?.split(',').map((item) => item.trim()).filter(Boolean) || []
}

export function loadMcpHttpRuntimeConfig(options: McpHttpServerOptions = {}): McpHttpRuntimeConfig {
  const host = options.host || optionalEnv('ZENTAO_MCP_HTTP_HOST') || '127.0.0.1'
  return {
    host,
    port: options.port || positiveIntEnv('ZENTAO_MCP_HTTP_PORT', 4333),
    path: options.path || optionalEnv('ZENTAO_MCP_HTTP_PATH') || '/mcp',
    allowedOrigins: splitList(optionalEnv('ZENTAO_MCP_ALLOWED_ORIGINS')),
    mcpAuthToken: optionalEnv('ZENTAO_MCP_HTTP_AUTH_TOKEN'),
    adminPassword: optionalEnv('ZENTAO_ADMIN_PASSWORD'),
    adminToken: optionalEnv('ZENTAO_ADMIN_TOKEN'),
    adminWebDir: optionalEnv('ZENTAO_ADMIN_WEB_DIR'),
    requestBodyLimit: positiveIntEnv('ZENTAO_MCP_REQUEST_BODY_LIMIT', 1024 * 1024),
    trustProxy: boolEnv('ZENTAO_MCP_TRUST_PROXY'),
    fileDownloadTokenTtlSeconds: positiveIntEnv('ZENTAO_MCP_FILE_DOWNLOAD_TOKEN_TTL_SECONDS', 600)
  }
}
