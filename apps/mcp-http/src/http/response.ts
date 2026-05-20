import type { ServerResponse } from 'node:http'
import { errorPayload, statusForError } from './errors.js'

export function writeRawJson(response: ServerResponse, statusCode: number, payload: unknown) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8'
  })
  response.end(JSON.stringify(payload, null, 2))
}

export function handleRawResponseError(response: ServerResponse, error: unknown, label: string) {
  if (response.writableEnded) {
    console.error(`[zentao-bugfix-mcp-http] ${label} failed after response was sent:`, error)
    return
  }

  if (response.headersSent) {
    console.error(`[zentao-bugfix-mcp-http] ${label} failed after response headers were sent:`, error)
    response.destroy(error instanceof Error ? error : undefined)
    return
  }

  writeRawJson(response, statusForError(error), errorPayload(error))
}
