import { AsyncLocalStorage } from 'node:async_hooks'
import type { IncomingMessage } from 'node:http'
import type { McpHttpRuntimeConfig, RequestContext } from '../types.js'

export const requestContext = new AsyncLocalStorage<RequestContext>()

function firstForwardedValue(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value
  return raw?.split(',')[0]?.trim() || undefined
}

export function headerText(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

export function clientIp(request: IncomingMessage, trustProxy: boolean): string | undefined {
  if (trustProxy) {
    const forwarded = request.headers['x-forwarded-for']
    if (typeof forwarded === 'string' && forwarded.trim()) return forwarded.split(',')[0]?.trim()
  }
  return request.socket.remoteAddress
}

export function publicBaseUrl(request: IncomingMessage, config: McpHttpRuntimeConfig): string {
  const proto = config.trustProxy
    ? firstForwardedValue(request.headers['x-forwarded-proto']) || 'http'
    : 'http'
  const host = config.trustProxy
    ? firstForwardedValue(request.headers['x-forwarded-host']) || request.headers.host
    : request.headers.host

  return `${proto}://${host || `${config.host}:${config.port}`}`
}
