import { randomUUID } from 'node:crypto'
import { appendFile, mkdir, readdir, readFile, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

export type RequestLogStatus = 'ok' | 'error'
export type RequestLogSource = 'mcp-http' | 'admin-api' | 'debug-api'

export type RequestLogEntry = {
  id: string
  timestamp: string
  source: RequestLogSource
  clientIp?: string
  userAgent?: string
  method?: string
  path?: string
  mcpMethod?: string
  toolName?: string
  restRoute?: string
  dryRun?: boolean
  status: RequestLogStatus
  errorCode?: string
  durationMs?: number
  summary?: unknown
}

export type AppendRequestLogEntry = Omit<RequestLogEntry, 'id' | 'timestamp'> & {
  id?: string
  timestamp?: string
}

export type QueryRequestLogsOptions = {
  limit?: number
  status?: RequestLogStatus
  source?: RequestLogSource
  toolName?: string
}

const SENSITIVE_KEYS = new Set([
  'authorization',
  'cookie',
  'password',
  'token',
  'authkey',
  'authKey',
  'access_token',
  'jwt'
])

function defaultDataDir(): string {
  return path.resolve(process.env.ZENTAO_DATA_DIR?.trim() || path.join(os.tmpdir(), 'zentao-bugfix-mcp-data'))
}

function dayFromTimestamp(timestamp: string): string {
  return timestamp.slice(0, 10)
}

export function sanitizeLogValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[MaxDepth]'
  if (value === null || value === undefined) return value
  if (typeof value !== 'object') return value
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => sanitizeLogValue(item, depth + 1))

  const next: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.has(key) || SENSITIVE_KEYS.has(key.toLowerCase())) {
      next[key] = '[REDACTED]'
    } else {
      next[key] = sanitizeLogValue(item, depth + 1)
    }
  }
  return next
}

export class RequestLogStore {
  readonly dir: string

  constructor(dataDir = defaultDataDir()) {
    this.dir = path.join(path.resolve(dataDir), 'logs')
  }

  private filePath(day: string): string {
    return path.join(this.dir, `request-${day}.jsonl`)
  }

  async append(entry: AppendRequestLogEntry): Promise<RequestLogEntry> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 })

    const timestamp = entry.timestamp || new Date().toISOString()
    const complete: RequestLogEntry = {
      ...entry,
      id: entry.id || randomUUID(),
      timestamp,
      summary: sanitizeLogValue(entry.summary)
    }

    await appendFile(this.filePath(dayFromTimestamp(timestamp)), `${JSON.stringify(complete)}\n`, { mode: 0o600 })
    return complete
  }

  async query(options: QueryRequestLogsOptions = {}): Promise<{ items: RequestLogEntry[], total: number }> {
    const limit = Math.min(Math.max(options.limit || 100, 1), 500)
    const files = await this.listLogFiles()
    const items: RequestLogEntry[] = []
    let total = 0

    for (const file of files.reverse()) {
      const content = await readFile(path.join(this.dir, file), 'utf8')
      const lines = content.split('\n').filter(Boolean).reverse()

      for (const line of lines) {
        const item = JSON.parse(line) as RequestLogEntry
        if (options.status && item.status !== options.status) continue
        if (options.source && item.source !== options.source) continue
        if (options.toolName && item.toolName !== options.toolName) continue
        total += 1
        if (items.length < limit) items.push(item)
      }
    }

    return { items, total }
  }

  async findById(id: string): Promise<RequestLogEntry | undefined> {
    const files = await this.listLogFiles()
    for (const file of files.reverse()) {
      const content = await readFile(path.join(this.dir, file), 'utf8')
      for (const line of content.split('\n').filter(Boolean)) {
        const item = JSON.parse(line) as RequestLogEntry
        if (item.id === id) return item
      }
    }
    return undefined
  }

  async prune(options: { retentionDays?: number, maxMb?: number } = {}): Promise<{ removedFiles: string[] }> {
    const retentionDays = options.retentionDays ?? Number(process.env.ZENTAO_REQUEST_LOG_RETENTION_DAYS || 14)
    const maxMb = options.maxMb ?? Number(process.env.ZENTAO_REQUEST_LOG_MAX_MB || 100)
    const removedFiles: string[] = []
    const files = await this.listLogFiles()
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000

    for (const file of files) {
      const match = file.match(/^request-(\d{4}-\d{2}-\d{2})\.jsonl$/)
      const day = match?.[1]
      if (day && new Date(`${day}T00:00:00.000Z`).getTime() < cutoff) {
        await rm(path.join(this.dir, file), { force: true })
        removedFiles.push(file)
      }
    }

    const remaining = (await this.listLogFiles()).reverse()
    let totalBytes = 0
    for (const file of remaining) {
      const filePath = path.join(this.dir, file)
      totalBytes += (await stat(filePath)).size
      if (totalBytes > maxMb * 1024 * 1024) {
        await rm(filePath, { force: true })
        removedFiles.push(file)
      }
    }

    return { removedFiles }
  }

  private async listLogFiles(): Promise<string[]> {
    try {
      return (await readdir(this.dir))
        .filter((file) => /^request-\d{4}-\d{2}-\d{2}\.jsonl$/.test(file))
        .sort()
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 'ENOENT') {
        return []
      }
      throw error
    }
  }
}
