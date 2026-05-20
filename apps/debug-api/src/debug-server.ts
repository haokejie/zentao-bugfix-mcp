import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  fail,
  loadConfig,
  ok,
  ToolError,
  ZentaoClient,
  ZentaoService,
  type CallApiOptions,
  type HttpMethod,
  type JsonObject,
  type SearchApiOptions,
  type ToolEnvelope
} from '@zentao-bugfix/zentao-core'

type Source = ToolEnvelope<unknown>['meta']['source']

export type DebugHttpServerOptions = {
  host?: string
  port?: number
}

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const
const LOCAL_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i

function envPort(): number {
  const value = Number(process.env.ZENTAO_DEBUG_PORT || 4321)
  return Number.isInteger(value) && value > 0 ? value : 4321
}

function envHost(): string {
  return process.env.ZENTAO_DEBUG_HOST?.trim() || '127.0.0.1'
}

function setCorsHeaders(request: IncomingMessage, response: ServerResponse) {
  const origin = request.headers.origin
  if (origin && LOCAL_ORIGIN_PATTERN.test(origin)) {
    response.setHeader('Access-Control-Allow-Origin', origin)
    response.setHeader('Vary', 'Origin')
  }

  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type')
}

function writeJson(response: ServerResponse, statusCode: number, payload: unknown) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8'
  })
  response.end(JSON.stringify(payload, null, 2))
}

function statusForError(error: unknown): number {
  if (!(error instanceof ToolError)) return 500
  if (error.code === 'HTTP_NOT_FOUND' || error.code === 'API_ROUTE_NOT_FOUND') return 404
  if (error.code === 'API_ROUTE_NOT_IMPLEMENTED') return 501
  if (error.code === 'API_METHOD_NOT_ALLOWED') return 405
  if (error.code.includes('FORBIDDEN') || error.code.includes('DISABLED') || error.code.includes('NOT_ALLOWED')) return 403
  if (error.code.includes('MISSING') || error.code.includes('INVALID') || error.code.includes('BAD_REQUEST')) return 400
  return 500
}

function envelope(source: Source, data: unknown) {
  return ok(data, source)
}

function errorEnvelope(source: Source, error: unknown) {
  return fail(error, source)
}

function parseBoolean(value: string | null, defaultValue: boolean): boolean {
  if (value === null || value === '') return defaultValue
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase())
}

function parsePositiveInteger(value: string | null, name: string, defaultValue?: number): number {
  if (value === null || value === '') {
    if (defaultValue !== undefined) return defaultValue
    throw new ToolError('HTTP_BAD_REQUEST', `Missing positive integer query parameter: ${name}`)
  }

  const numberValue = Number(value)
  if (!Number.isInteger(numberValue) || numberValue <= 0) {
    throw new ToolError('HTTP_BAD_REQUEST', `Invalid positive integer for ${name}: ${value}`)
  }

  return numberValue
}

function parseHttpMethod(value: string | null): HttpMethod | undefined {
  if (!value) return undefined
  const normalized = value.toUpperCase()
  if ((HTTP_METHODS as readonly string[]).includes(normalized)) return normalized as HttpMethod
  throw new ToolError('HTTP_BAD_REQUEST', `Invalid HTTP method: ${value}`)
}

function assertBodyString(body: JsonObject, key: string): string {
  const value = body[key]
  if (typeof value !== 'string' || !value.trim()) throw new ToolError('HTTP_BAD_REQUEST', `${key} is required`)
  return value
}

function optionalBodyObject(body: JsonObject, key: string): JsonObject | undefined {
  const value = body[key]
  if (value === undefined || value === null) return undefined
  if (typeof value === 'object' && !Array.isArray(value)) return value as JsonObject
  throw new ToolError('HTTP_BAD_REQUEST', `${key} must be a JSON object`)
}

function restCallOptions(body: JsonObject): CallApiOptions {
  const method = parseHttpMethod(typeof body.method === 'string' ? body.method : null) || 'GET'

  return {
    method,
    path: assertBodyString(body, 'path'),
    pathParams: optionalBodyObject(body, 'pathParams'),
    query: optionalBodyObject(body, 'query'),
    body: body.body,
    dryRun: body.dryRun === undefined ? false : Boolean(body.dryRun)
  }
}

function getPathId(pathname: string, pattern: RegExp, name: string): number | undefined {
  const match = pathname.match(pattern)
  if (!match?.[1]) return undefined
  return parsePositiveInteger(match[1], name)
}

async function readJsonBody(request: IncomingMessage): Promise<JsonObject> {
  let body = ''

  for await (const chunk of request) {
    body += chunk
    if (Buffer.byteLength(body) > 1024 * 1024) {
      throw new ToolError('HTTP_REQUEST_TOO_LARGE', 'Request body is larger than 1MB')
    }
  }

  if (!body.trim()) return {}

  try {
    const parsed = JSON.parse(body)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new ToolError('HTTP_BAD_REQUEST', 'Request body must be a JSON object')
    }
    return parsed as JsonObject
  } catch (error) {
    if (error instanceof ToolError) throw error
    throw new ToolError('HTTP_BAD_REQUEST', 'Request body is not valid JSON')
  }
}

async function dispatch(service: ZentaoService, request: IncomingMessage, url: URL): Promise<{ source: Source, data: unknown }> {
  const method = request.method || 'GET'

  if (method === 'GET' && url.pathname === '/api/health') {
    return {
      source: 'zentao-rest-v1',
      data: await service.healthCheck({
        forceTokenRefresh: parseBoolean(url.searchParams.get('forceTokenRefresh'), false)
      })
    }
  }

  if (method === 'GET' && url.pathname === '/api/catalog/search') {
    const searchOptions: SearchApiOptions = {
      query: url.searchParams.get('query') || '',
      category: url.searchParams.get('category') || undefined,
      method: parseHttpMethod(url.searchParams.get('method')),
      implementedOnly: parseBoolean(url.searchParams.get('implementedOnly'), false),
      limit: parsePositiveInteger(url.searchParams.get('limit'), 'limit', 200)
    }

    return {
      source: 'zentao-local-catalog',
      data: await service.searchApi(searchOptions)
    }
  }

  if (method === 'POST' && url.pathname === '/api/rest/call') {
    return {
      source: 'zentao-rest-v1',
      data: await service.callApi(restCallOptions(await readJsonBody(request)))
    }
  }

  if (method === 'GET' && url.pathname === '/api/bugs') {
    const scope = url.searchParams.get('scope')
    if (scope !== 'product' && scope !== 'project' && scope !== 'execution') {
      throw new ToolError('HTTP_BAD_REQUEST', 'scope must be one of product, project, execution')
    }

    return {
      source: 'zentao-rest-v1',
      data: await service.listBugs({
        scope,
        id: parsePositiveInteger(url.searchParams.get('id'), 'id'),
        status: url.searchParams.get('status') || undefined,
        browseType: url.searchParams.get('browseType') || undefined,
        assignedTo: url.searchParams.get('assignedTo') || undefined,
        keyword: url.searchParams.get('keyword') || undefined,
        page: parsePositiveInteger(url.searchParams.get('page'), 'page', 1),
        limit: parsePositiveInteger(url.searchParams.get('limit'), 'limit', 20)
      })
    }
  }

  const bugId = getPathId(url.pathname, /^\/api\/bugs\/(\d+)$/, 'bugId')
  if (method === 'GET' && bugId) {
    return {
      source: 'zentao-rest-v1',
      data: await service.getBug({ bugId })
    }
  }

  const fileId = getPathId(url.pathname, /^\/api\/files\/(\d+)\/download$/, 'fileId')
  if (method === 'POST' && fileId) {
    const body = await readJsonBody(request)
    return {
      source: 'zentao-rest-v1',
      data: await service.downloadFile({
        fileId,
        fileName: typeof body.fileName === 'string' ? body.fileName : undefined
      })
    }
  }

  const commentBugId = getPathId(url.pathname, /^\/api\/bugs\/(\d+)\/comment\/dry-run$/, 'bugId')
  if (method === 'POST' && commentBugId) {
    const body = await readJsonBody(request)
    if (typeof body.comment !== 'string' || !body.comment.trim()) {
      throw new ToolError('HTTP_BAD_REQUEST', 'comment is required')
    }

    return {
      source: 'zentao-rest-v1',
      data: await service.addBugComment({
        bugId: commentBugId,
        comment: body.comment,
        dryRun: true
      })
    }
  }

  throw new ToolError('HTTP_NOT_FOUND', `${method} ${url.pathname} is not a supported debug API`)
}

export function createDebugHttpServer(service: ZentaoService): Server {
  return createServer(async (request, response) => {
    setCorsHeaders(request, response)

    if (request.method === 'OPTIONS') {
      response.writeHead(204)
      response.end()
      return
    }

    const url = new URL(request.url || '/', `http://${request.headers.host || '127.0.0.1'}`)
    let source: Source = url.pathname.startsWith('/api/catalog') ? 'zentao-local-catalog' : 'zentao-rest-v1'

    try {
      const result = await dispatch(service, request, url)
      source = result.source
      writeJson(response, 200, envelope(source, result.data))
    } catch (error) {
      writeJson(response, statusForError(error), errorEnvelope(source, error))
    }
  })
}

export async function startDebugHttpServer(options: DebugHttpServerOptions = {}): Promise<Server> {
  const config = loadConfig()
  const service = new ZentaoService(new ZentaoClient(config), config)
  const server = createDebugHttpServer(service)
  const host = options.host || envHost()
  const port = options.port || envPort()

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, host, () => {
      server.off('error', reject)
      resolve()
    })
  })

  console.error(`[zentao-bugfix-debug] listening on http://${host}:${port}`)
  console.error(`[zentao-bugfix-debug] baseUrl=${config.baseUrl || '(not configured)'}`)
  return server
}

const currentFile = fileURLToPath(import.meta.url)
const invokedFile = process.argv[1] ? path.resolve(process.argv[1]) : undefined

if (invokedFile && path.resolve(currentFile) === invokedFile) {
  startDebugHttpServer().catch((error) => {
    console.error('[zentao-bugfix-debug] startup failed:', error)
    process.exit(1)
  })
}
