import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { ZentaoConfig } from '../config.js'
import type { HttpMethod, JsonObject } from '../types.js'
import { ToolError } from '../utils/result.js'

type RequestOptions = {
  method: HttpMethod
  path: string
  query?: JsonObject
  body?: unknown
  auth?: boolean
}

export type ZentaoFileDownloadResponse = {
  id: number
  name: string
  mimeType?: string
  contentLength?: number
  response: Response
}

function appendQuery(url: URL, query?: JsonObject) {
  if (!query) return

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      for (const item of value) url.searchParams.append(key, String(item))
      continue
    }
    url.searchParams.set(key, String(value))
  }
}

function extractToken(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined
  const record = payload as Record<string, unknown>
  const candidates = [
    record.token,
    record.jwt,
    record.access_token,
    (record.data as Record<string, unknown> | undefined)?.token,
    (record.data as Record<string, unknown> | undefined)?.jwt,
    (record.data as Record<string, unknown> | undefined)?.access_token
  ]

  return candidates.find((item): item is string => typeof item === 'string' && item.length > 0)
}

function safeFileName(fileName: string): string {
  const baseName = path.basename(fileName).replace(/[^\w .()+-]/g, '_').trim()
  return baseName || 'zentao-file'
}

function fileNameFromDisposition(value: string | null): string | undefined {
  if (!value) return undefined

  const utf8Match = value.match(/filename\*=UTF-8''([^;]+)/i)
  if (utf8Match?.[1]) return decodeURIComponent(utf8Match[1])

  const plainMatch = value.match(/filename="?([^";]+)"?/i)
  return plainMatch?.[1]
}

export class ZentaoClient {
  private cachedToken?: string

  constructor(private readonly config: ZentaoConfig) {
    this.cachedToken = config.token
  }

  clearToken() {
    this.cachedToken = this.config.token
  }

  hasCredentials(): boolean {
    return Boolean(this.cachedToken || (this.config.account && this.config.password))
  }

  private apiUrl(apiPath: string, query?: JsonObject): URL {
    if (!this.config.baseUrl) {
      throw new ToolError('ZENTAO_BASE_URL_MISSING', 'Missing environment variable ZENTAO_BASE_URL')
    }

    const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`
    const url = new URL(`${this.config.baseUrl}${this.config.apiBasePath}${normalizedPath}`)
    appendQuery(url, query)
    return url
  }

  async getToken(forceRefresh = false): Promise<string> {
    if (this.cachedToken && !forceRefresh) return this.cachedToken

    if (!this.config.account || !this.config.password) {
      throw new ToolError('ZENTAO_CREDENTIALS_MISSING', 'Set ZENTAO_TOKEN or both ZENTAO_ACCOUNT and ZENTAO_PASSWORD')
    }

    const payload = await this.request({
      method: 'POST',
      path: '/tokens',
      body: {
        account: this.config.account,
        password: this.config.password
      },
      auth: false
    })
    const token = extractToken(payload)

    if (!token) {
      throw new ToolError('ZENTAO_TOKEN_NOT_FOUND', 'Token response did not contain a recognizable token field', payload)
    }

    this.cachedToken = token
    return token
  }

  async request(options: RequestOptions): Promise<unknown> {
    const url = this.apiUrl(options.path, options.query)
    const headers: Record<string, string> = {
      Accept: 'application/json'
    }

    if (options.body !== undefined) headers['Content-Type'] = 'application/json'
    if (options.auth !== false) headers.Token = await this.getToken()

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), this.config.requestTimeoutMs)

    try {
      const response = await fetch(url, {
        method: options.method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal
      })

      const contentType = response.headers.get('content-type') || ''
      const payload = contentType.includes('application/json') ? await response.json() : await response.text()

      if (!response.ok) {
        throw new ToolError('ZENTAO_HTTP_ERROR', `ZenTao API returned HTTP ${response.status}`, {
          status: response.status,
          statusText: response.statusText,
          payload
        })
      }

      return payload
    } catch (error) {
      if (error instanceof ToolError) throw error
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ToolError('ZENTAO_REQUEST_TIMEOUT', `ZenTao API request timed out after ${this.config.requestTimeoutMs}ms`)
      }
      throw error
    } finally {
      clearTimeout(timeout)
    }
  }

  private async requestFileResponse(fileId: number, signal: AbortSignal): Promise<Response> {
    const token = await this.getToken()
    const url = this.apiUrl(`/files/${fileId}`)
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Token: token
      },
      signal
    })

    if (!response.ok) {
      throw new ToolError('ZENTAO_HTTP_ERROR', `ZenTao file download returned HTTP ${response.status}`, {
        status: response.status,
        statusText: response.statusText
      })
    }

    return response
  }

  private fileDownloadInfo(fileId: number, response: Response, preferredFileName?: string): ZentaoFileDownloadResponse {
    const responseFileName = fileNameFromDisposition(response.headers.get('content-disposition'))
    const fileName = safeFileName(preferredFileName || responseFileName || `zentao-file-${fileId}`)
    const rawContentLength = response.headers.get('content-length')?.trim()
    const contentLength = rawContentLength ? Number(rawContentLength) : undefined
    const validContentLength = contentLength !== undefined && Number.isSafeInteger(contentLength) && contentLength >= 0
      ? contentLength
      : undefined

    return {
      id: fileId,
      name: fileName,
      mimeType: response.headers.get('content-type') || undefined,
      contentLength: validContentLength,
      response
    }
  }

  async openFileDownload(fileId: number, preferredFileName?: string): Promise<ZentaoFileDownloadResponse> {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), this.config.requestTimeoutMs)

    try {
      const response = await this.requestFileResponse(fileId, controller.signal)
      return this.fileDownloadInfo(fileId, response, preferredFileName)
    } catch (error) {
      if (error instanceof ToolError) throw error
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ToolError('ZENTAO_REQUEST_TIMEOUT', `ZenTao file download timed out after ${this.config.requestTimeoutMs}ms`)
      }
      throw error
    } finally {
      clearTimeout(timeout)
    }
  }

  async downloadFile(fileId: number, preferredFileName?: string) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), this.config.requestTimeoutMs)

    try {
      const response = await this.requestFileResponse(fileId, controller.signal)
      const file = this.fileDownloadInfo(fileId, response, preferredFileName)

      const attachmentDir = path.resolve(this.config.attachmentDir)
      await mkdir(attachmentDir, { recursive: true })

      const localPath = path.resolve(attachmentDir, file.name)

      if (!localPath.startsWith(`${attachmentDir}${path.sep}`)) {
        throw new ToolError('INVALID_ATTACHMENT_PATH', 'Resolved attachment path escaped ZENTAO_ATTACHMENT_DIR', {
          attachmentDir,
          localPath
        })
      }

      const bytes = Buffer.from(await response.arrayBuffer())
      await writeFile(localPath, bytes)

      return {
        id: fileId,
        name: file.name,
        mimeType: file.mimeType,
        size: bytes.byteLength,
        localPath
      }
    } catch (error) {
      if (error instanceof ToolError) throw error
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ToolError('ZENTAO_REQUEST_TIMEOUT', `ZenTao file download timed out after ${this.config.requestTimeoutMs}ms`)
      }
      throw error
    } finally {
      clearTimeout(timeout)
    }
  }
}
