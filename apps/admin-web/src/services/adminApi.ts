export type AdminEnvelope<T> = {
  ok: boolean
  data?: T
  error?: {
    code: string
    message: string
    detail?: unknown
  }
}

export type StoredConfig = {
  baseUrl?: string
  account?: string
  passwordConfigured?: boolean
  tokenConfigured?: boolean
  allowAllRestWrite?: boolean
  allowedProducts?: string | number[]
  allowedProjects?: string | number[]
  allowedExecutions?: string | number[]
  allowWriteComment?: boolean
  allowAssignBug?: boolean
  allowConfirmBug?: boolean
  allowResolveBug?: boolean
  allowCloseBug?: boolean
  attachmentDir?: string
  requestTimeoutMs?: number
}

export type RequestLogEntry = {
  id: string
  timestamp: string
  source: string
  clientIp?: string
  userAgent?: string
  method?: string
  path?: string
  mcpMethod?: string
  toolName?: string
  restRoute?: string
  dryRun?: boolean
  status: 'ok' | 'error'
  errorCode?: string
  durationMs?: number
  summary?: unknown
}

const TOKEN_KEY = 'zentao_mcp_admin_token'
const API_BASE = import.meta.env.VITE_ADMIN_API_BASE || '/api'

export function getAdminToken(): string {
  return sessionStorage.getItem(TOKEN_KEY) || ''
}

export function setAdminToken(token: string) {
  sessionStorage.setItem(TOKEN_KEY, token)
}

export function clearAdminToken() {
  sessionStorage.removeItem(TOKEN_KEY)
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (!headers.has('Content-Type') && options.body) headers.set('Content-Type', 'application/json')
  const token = getAdminToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(path, {
    ...options,
    headers
  })
  const payload = await response.json() as AdminEnvelope<T>

  if (!response.ok || !payload.ok) {
    const message = payload.error?.message || `HTTP ${response.status}`
    throw new Error(message)
  }

  return payload.data as T
}

export async function login(secret: string) {
  const result = await request<{ token: string, expiresAt: string }>(`${API_BASE}/login`, {
    method: 'POST',
    body: JSON.stringify({ password: secret })
  })
  setAdminToken(result.token)
  return result
}

export function getSession() {
  return request<{ authenticated: boolean, authRequired: boolean }>(`${API_BASE}/session`)
}

export function getConfig() {
  return request<{ stored: StoredConfig, effective: StoredConfig }>(`${API_BASE}/config`)
}

export function saveConfig(config: Record<string, unknown>) {
  return request<{ config: StoredConfig, reloaded: boolean }>(`${API_BASE}/config`, {
    method: 'PUT',
    body: JSON.stringify(config)
  })
}

export function testConfig(config: Record<string, unknown>) {
  return request<unknown>(`${API_BASE}/config/test`, {
    method: 'POST',
    body: JSON.stringify(config)
  })
}

export function reloadConfig() {
  return request<{ reloaded: boolean, config: StoredConfig }>(`${API_BASE}/config/reload`, {
    method: 'POST'
  })
}

export function getRequestLogs(params: { limit?: number, status?: string, toolName?: string } = {}) {
  const search = new URLSearchParams()
  if (params.limit) search.set('limit', String(params.limit))
  if (params.status) search.set('status', params.status)
  if (params.toolName) search.set('toolName', params.toolName)
  return request<{ items: RequestLogEntry[], total: number }>(`${API_BASE}/logs/requests?${search.toString()}`)
}
