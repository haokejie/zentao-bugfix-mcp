import os from 'node:os'
import path from 'node:path'

export type ZentaoConfig = {
  baseUrl?: string
  apiBasePath: string
  account?: string
  password?: string
  token?: string
  allowedProducts?: Set<number>
  allowedProjects?: Set<number>
  allowedExecutions?: Set<number>
  allowWriteComment: boolean
  allowAssignBug: boolean
  allowConfirmBug: boolean
  allowResolveBug: boolean
  allowCloseBug: boolean
  allowAllRestWrite: boolean
  attachmentDir: string
  requestTimeoutMs: number
}

export type RuntimeZentaoConfigInput = {
  baseUrl?: string
  account?: string
  password?: string
  token?: string
  allowedProducts?: string | number[]
  allowedProjects?: string | number[]
  allowedExecutions?: string | number[]
  allowWriteComment?: boolean
  allowAssignBug?: boolean
  allowConfirmBug?: boolean
  allowResolveBug?: boolean
  allowCloseBug?: boolean
  allowAllRestWrite?: boolean
  attachmentDir?: string
  requestTimeoutMs?: number
}

function optionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim()
  return value ? value : undefined
}

function optionalString(value?: string): string | undefined {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

function envOrRuntimeString(name: string, runtimeValue?: string): string | undefined {
  return optionalEnv(name) ?? optionalString(runtimeValue)
}

function envOrRuntimeBool(name: string, runtimeValue?: boolean, defaultValue = false): boolean {
  const value = optionalEnv(name)
  if (!value) return runtimeValue ?? defaultValue
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase())
}

function parseIds(value: string | number[] | undefined): number[] {
  if (!value) return []
  if (Array.isArray(value)) return value.filter((item) => Number.isInteger(item) && item > 0)

  return value
    .split(',')
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isInteger(item) && item > 0)
}

function parseIdSet(name: string, runtimeValue?: string | number[]): Set<number> | undefined {
  const ids = parseIds(optionalEnv(name) ?? runtimeValue)

  return ids.length ? new Set(ids) : undefined
}

function normalizeBaseUrl(value?: string): string | undefined {
  if (!value) return undefined
  return value.replace(/\/+$/, '')
}

export function loadConfig(runtimeConfig: RuntimeZentaoConfigInput = {}): ZentaoConfig {
  const attachmentDir = envOrRuntimeString('ZENTAO_ATTACHMENT_DIR', runtimeConfig.attachmentDir)
  const requestTimeout = Number(optionalEnv('ZENTAO_REQUEST_TIMEOUT_MS') || runtimeConfig.requestTimeoutMs || 30000)

  return {
    baseUrl: normalizeBaseUrl(envOrRuntimeString('ZENTAO_BASE_URL', runtimeConfig.baseUrl)),
    apiBasePath: '/api.php/v1',
    account: envOrRuntimeString('ZENTAO_ACCOUNT', runtimeConfig.account),
    password: envOrRuntimeString('ZENTAO_PASSWORD', runtimeConfig.password),
    token: envOrRuntimeString('ZENTAO_TOKEN', runtimeConfig.token),
    allowedProducts: parseIdSet('ZENTAO_ALLOWED_PRODUCTS', runtimeConfig.allowedProducts),
    allowedProjects: parseIdSet('ZENTAO_ALLOWED_PROJECTS', runtimeConfig.allowedProjects),
    allowedExecutions: parseIdSet('ZENTAO_ALLOWED_EXECUTIONS', runtimeConfig.allowedExecutions),
    allowWriteComment: envOrRuntimeBool('ZENTAO_ALLOW_WRITE_COMMENT', runtimeConfig.allowWriteComment),
    allowAssignBug: envOrRuntimeBool('ZENTAO_ALLOW_ASSIGN_BUG', runtimeConfig.allowAssignBug),
    allowConfirmBug: envOrRuntimeBool('ZENTAO_ALLOW_CONFIRM_BUG', runtimeConfig.allowConfirmBug),
    allowResolveBug: envOrRuntimeBool('ZENTAO_ALLOW_RESOLVE_BUG', runtimeConfig.allowResolveBug),
    allowCloseBug: envOrRuntimeBool('ZENTAO_ALLOW_CLOSE_BUG', runtimeConfig.allowCloseBug),
    allowAllRestWrite: envOrRuntimeBool('ZENTAO_ALLOW_ALL_REST_WRITE', runtimeConfig.allowAllRestWrite),
    attachmentDir: path.resolve(attachmentDir || path.join(os.tmpdir(), 'zentao-bugfix-mcp')),
    requestTimeoutMs: Number.isFinite(requestTimeout) && requestTimeout > 0 ? requestTimeout : 30000
  }
}
