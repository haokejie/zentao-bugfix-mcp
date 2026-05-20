import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, writeFile, chmod } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { RuntimeZentaoConfigInput } from './config.js'

export type RuntimeConfig = RuntimeZentaoConfigInput

export type SanitizedRuntimeConfig = Omit<RuntimeConfig, 'password' | 'token'> & {
  passwordConfigured: boolean
  tokenConfigured: boolean
}

const ENCRYPTED_PREFIX = 'enc:v1:'

function defaultDataDir(): string {
  return path.resolve(process.env.ZENTAO_DATA_DIR?.trim() || path.join(os.tmpdir(), 'zentao-bugfix-mcp-data'))
}

function encryptionKey(secret: string): Buffer {
  return createHash('sha256').update(secret).digest()
}

function encryptValue(value: string, secret: string): string {
  if (value.startsWith(ENCRYPTED_PREFIX)) return value

  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(secret), iv)
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${ENCRYPTED_PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`
}

function decryptValue(value: string, secret?: string): string {
  if (!value.startsWith(ENCRYPTED_PREFIX)) return value
  if (!secret) return value

  const [ivText, tagText, encryptedText] = value.slice(ENCRYPTED_PREFIX.length).split(':')
  if (!ivText || !tagText || !encryptedText) return value

  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(secret), Buffer.from(ivText, 'base64'))
  decipher.setAuthTag(Buffer.from(tagText, 'base64'))
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedText, 'base64')),
    decipher.final()
  ]).toString('utf8')
}

function encodeConfig(config: RuntimeConfig, secret?: string): RuntimeConfig {
  if (!secret) return { ...config }
  return {
    ...config,
    password: config.password ? encryptValue(config.password, secret) : config.password,
    token: config.token ? encryptValue(config.token, secret) : config.token
  }
}

function decodeConfig(config: RuntimeConfig, secret?: string): RuntimeConfig {
  return {
    ...config,
    password: config.password ? decryptValue(config.password, secret) : config.password,
    token: config.token ? decryptValue(config.token, secret) : config.token
  }
}

export function sanitizeRuntimeConfig(config: RuntimeConfig): SanitizedRuntimeConfig {
  const { password, token, ...rest } = config
  return {
    ...rest,
    passwordConfigured: Boolean(password),
    tokenConfigured: Boolean(token)
  }
}

export class RuntimeConfigStore {
  readonly filePath: string
  private readonly secret?: string

  constructor(dataDir = defaultDataDir(), secret = process.env.ZENTAO_CONFIG_SECRET?.trim() || undefined) {
    this.filePath = path.join(path.resolve(dataDir), 'config', 'runtime-config.json')
    this.secret = secret
  }

  async read(): Promise<RuntimeConfig> {
    try {
      const content = await readFile(this.filePath, 'utf8')
      const parsed = JSON.parse(content)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
      return decodeConfig(parsed as RuntimeConfig, this.secret)
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 'ENOENT') {
        return {}
      }
      throw error
    }
  }

  async readSanitized(): Promise<SanitizedRuntimeConfig> {
    return sanitizeRuntimeConfig(await this.read())
  }

  async write(config: RuntimeConfig): Promise<SanitizedRuntimeConfig> {
    const dir = path.dirname(this.filePath)
    await mkdir(dir, { recursive: true, mode: 0o700 })

    const encoded = encodeConfig(config, this.secret)
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`
    await writeFile(tmpPath, `${JSON.stringify(encoded, null, 2)}\n`, { mode: 0o600 })
    await chmod(tmpPath, 0o600)
    await rename(tmpPath, this.filePath)
    await chmod(this.filePath, 0o600)
    return sanitizeRuntimeConfig(config)
  }
}
