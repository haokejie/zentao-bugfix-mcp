import type { IncomingMessage } from 'node:http'
import { randomUUID } from 'node:crypto'
import { ToolError } from '@zentao-bugfix/zentao-core'
import type { McpHttpRuntimeConfig } from '../types.js'

export function bearerToken(request: IncomingMessage): string | undefined {
  const header = request.headers.authorization
  if (!header) return undefined
  const match = header.match(/^Bearer\s+(.+)$/i)
  return match?.[1]?.trim()
}

export class AdminAuth {
  private readonly sessions = new Map<string, number>()

  constructor(
    private readonly password?: string,
    private readonly apiToken?: string,
    private readonly required = Boolean(password || apiToken)
  ) {}

  isRequired(): boolean {
    return this.required
  }

  login(secret: string): { token: string, expiresAt: string } {
    if (!this.validateSecret(secret)) {
      throw new ToolError('ADMIN_UNAUTHORIZED', 'Invalid admin credential')
    }

    const token = randomUUID()
    const expiresAt = Date.now() + 8 * 60 * 60 * 1000
    this.sessions.set(token, expiresAt)
    return {
      token,
      expiresAt: new Date(expiresAt).toISOString()
    }
  }

  assertRequest(request: IncomingMessage) {
    if (!this.required) return
    const token = bearerToken(request)
    if (!token || !this.validateToken(token)) {
      throw new ToolError('ADMIN_UNAUTHORIZED', 'Missing or invalid admin authorization')
    }
  }

  private validateSecret(secret: string): boolean {
    return Boolean((this.password && secret === this.password) || (this.apiToken && secret === this.apiToken))
  }

  private validateToken(token: string): boolean {
    if (this.apiToken && token === this.apiToken) return true
    const expiresAt = this.sessions.get(token)
    if (!expiresAt) return false
    if (expiresAt < Date.now()) {
      this.sessions.delete(token)
      return false
    }
    return true
  }
}

export function assertMcpAuth(request: IncomingMessage, config: McpHttpRuntimeConfig) {
  if (!config.mcpAuthToken) return
  if (bearerToken(request) !== config.mcpAuthToken) {
    throw new ToolError('MCP_HTTP_UNAUTHORIZED', 'Missing or invalid MCP HTTP bearer token')
  }
}
