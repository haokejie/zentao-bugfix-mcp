import type { ToolEnvelope } from '../types.js'

type Source = ToolEnvelope<unknown>['meta']['source']

export class ToolError extends Error {
  readonly code: string
  readonly detail?: unknown

  constructor(code: string, message: string, detail?: unknown) {
    super(message)
    this.name = 'ToolError'
    this.code = code
    this.detail = detail
  }
}

export function ok<T>(data: T, source: Source): ToolEnvelope<T> {
  return {
    ok: true,
    data,
    meta: {
      source,
      fetchedAt: new Date().toISOString()
    }
  }
}

export function fail(error: unknown, source: Source): ToolEnvelope<never> {
  if (error instanceof ToolError) {
    return {
      ok: false,
      error: {
        code: error.code,
        message: error.message,
        detail: error.detail
      },
      meta: {
        source,
        fetchedAt: new Date().toISOString()
      }
    }
  }

  return {
    ok: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: error instanceof Error ? error.message : String(error)
    },
    meta: {
      source,
      fetchedAt: new Date().toISOString()
    }
  }
}

export function toMcpContent(value: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(value, null, 2)
      }
    ]
  }
}
