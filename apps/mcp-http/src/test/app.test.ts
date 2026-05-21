import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import type { FastifyInstance } from 'fastify'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { RequestLogStore, RuntimeConfigStore } from '@zentao-bugfix/zentao-core'
import { afterEach, describe, expect, it } from 'vitest'
import { createMcpHttpApp } from '../app.js'

const apps: FastifyInstance[] = []
const servers: Server[] = []
const tempDirs: string[] = []

async function tempDataDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'zentao-mcp-http-test-'))
  tempDirs.push(dir)
  return dir
}

async function listenApp(app: FastifyInstance): Promise<string> {
  apps.push(app)
  await app.listen({ port: 0, host: '127.0.0.1' })
  const address = app.server.address()
  if (!address || typeof address === 'string') throw new Error('No app address')
  return `http://127.0.0.1:${address.port}`
}

async function listenServer(server: Server): Promise<string> {
  servers.push(server)
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('No server address')
  return `http://127.0.0.1:${address.port}`
}

async function closeServers() {
  await Promise.all(apps.splice(0).map((app) => app.close()))
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))))
}

async function json<T>(response: Response): Promise<T> {
  return await response.json() as T
}

function mcpTextPayload(result: unknown): any {
  const content = (result as { content?: Array<{ text?: string }> }).content
  const text = content?.[0]?.text
  if (!text) throw new Error('MCP result did not contain text content')
  return JSON.parse(text)
}

afterEach(async () => {
  await closeServers()
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
  delete process.env.ZENTAO_MCP_HTTP_AUTH_TOKEN
  delete process.env.ZENTAO_ADMIN_WEB_DIR
  delete process.env.ZENTAO_MCP_ALLOWED_ORIGINS
})

describe('MCP Fastify HTTP server', () => {
  it('serves MCP tools over /mcp and records request logs', async () => {
    const dataDir = await tempDataDir()
    const { app } = await createMcpHttpApp({
      configStore: new RuntimeConfigStore(dataDir),
      requestLogStore: new RequestLogStore(dataDir)
    })
    const baseUrl = await listenApp(app)

    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`))
    const client = new Client({ name: 'zentao-http-test', version: '0.0.0' })

    try {
      await client.connect(transport)
      const tools = await client.listTools()
      expect(tools.tools.map((tool) => tool.name)).toContain('zentao_search_api')
      expect(tools.tools.map((tool) => tool.name)).toContain('zentao_get_workflow_guide')

      const guideResult = await client.callTool({
        name: 'zentao_get_workflow_guide',
        arguments: {
          topic: 'api-catalog'
        }
      })
      const guidePayload = mcpTextPayload(guideResult)
      expect(guidePayload.ok).toBe(true)
      expect(guidePayload.data.topic).toBe('api-catalog')
      expect(guidePayload.data.content).toContain('zentao_search_api')
    } finally {
      await client.close()
    }

    const logs = await fetch(`${baseUrl}/api/logs/requests?limit=20`).then((response) => json<any>(response))
    expect(logs.ok).toBe(true)
    expect(logs.data.items.length).toBeGreaterThan(0)
  })

  it('exposes sanitized admin config read/write APIs', async () => {
    const dataDir = await tempDataDir()
    const { app } = await createMcpHttpApp({
      configStore: new RuntimeConfigStore(dataDir),
      requestLogStore: new RequestLogStore(dataDir)
    })
    const baseUrl = await listenApp(app)

    const saveResponse = await fetch(`${baseUrl}/api/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        baseUrl: 'http://zentao.test',
        account: 'admin',
        password: 'secret',
        allowConfirmBug: true,
        allowAllRestWrite: true
      })
    })
    const savePayload = await json<any>(saveResponse)
    expect(savePayload).toMatchObject({
      ok: true,
      data: {
        config: {
          baseUrl: 'http://zentao.test',
          account: 'admin',
          passwordConfigured: true
        }
      }
    })
    expect(JSON.stringify(savePayload)).not.toContain('secret')

    const readPayload = await fetch(`${baseUrl}/api/config`).then((response) => json<any>(response))
    expect(JSON.stringify(readPayload)).not.toContain('secret')
    expect(readPayload.data.effective).toMatchObject({
      baseUrl: 'http://zentao.test',
      account: 'admin',
      passwordConfigured: true,
      allowAllRestWrite: true,
      allowConfirmBug: true
    })
  })

  it('serves admin web from the root path', async () => {
    const dataDir = await tempDataDir()
    const adminWebDir = await tempDataDir()
    await writeFile(path.join(adminWebDir, 'index.html'), '<html><body>admin root</body></html>')
    process.env.ZENTAO_ADMIN_WEB_DIR = adminWebDir

    const { app } = await createMcpHttpApp({
      configStore: new RuntimeConfigStore(dataDir),
      requestLogStore: new RequestLogStore(dataDir)
    })
    const baseUrl = await listenApp(app)

    const rootResponse = await fetch(`${baseUrl}/`)
    expect(rootResponse.status).toBe(200)
    expect(await rootResponse.text()).toContain('admin root')

    const oldAdminResponse = await fetch(`${baseUrl}/admin`)
    expect(oldAdminResponse.status).toBe(404)

    const oldAdminApiResponse = await fetch(`${baseUrl}/admin/api/config`)
    expect(oldAdminApiResponse.status).toBe(404)
  })

  it('requires bearer auth on /mcp when configured', async () => {
    process.env.ZENTAO_MCP_HTTP_AUTH_TOKEN = 'test-token'
    const dataDir = await tempDataDir()
    const { app } = await createMcpHttpApp({
      configStore: new RuntimeConfigStore(dataDir),
      requestLogStore: new RequestLogStore(dataDir)
    })
    const baseUrl = await listenApp(app)

    const response = await fetch(`${baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
    })
    const payload = await json<any>(response)

    expect(response.status).toBe(401)
    expect(payload.error.code).toBe('MCP_HTTP_UNAUTHORIZED')
  })

  it('allows any browser origin when allowed origins is wildcard', async () => {
    process.env.ZENTAO_MCP_ALLOWED_ORIGINS = '*'
    const dataDir = await tempDataDir()
    const { app } = await createMcpHttpApp({
      configStore: new RuntimeConfigStore(dataDir),
      requestLogStore: new RequestLogStore(dataDir)
    })
    const baseUrl = await listenApp(app)
    const origin = 'https://admin.example.test'

    const response = await fetch(`${baseUrl}/api/session`, {
      headers: {
        Origin: origin
      }
    })
    const payload = await json<any>(response)

    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin)
    expect(payload.ok).toBe(true)
  })

  it('treats IPv6 loopback host forms as local startup hosts', async () => {
    for (const host of ['::1', '[::1]', '[::1]:4333', '0:0:0:0:0:0:0:1']) {
      const dataDir = await tempDataDir()
      const { app } = await createMcpHttpApp({
        host,
        configStore: new RuntimeConfigStore(dataDir),
        requestLogStore: new RequestLogStore(dataDir)
      })
      await app.close()
    }
  })

  it('returns a client error when file download token is missing', async () => {
    const dataDir = await tempDataDir()
    const { app } = await createMcpHttpApp({
      configStore: new RuntimeConfigStore(dataDir),
      requestLogStore: new RequestLogStore(dataDir)
    })
    const baseUrl = await listenApp(app)

    const response = await fetch(`${baseUrl}/files/download`)
    const payload = await json<any>(response)

    expect(response.status).toBe(401)
    expect(payload.error.code).toBe('FILE_DOWNLOAD_TOKEN_MISSING')
  })

  it('returns a signed download URL over HTTP MCP and streams ZenTao files without container localPath', async () => {
    const zentaoServer = createServer((request, response) => {
      if (request.url === '/api.php/v1/files/123' && request.headers.token === 'fake-token') {
        response.writeHead(200, {
          'Content-Type': 'text/plain',
          'Content-Length': '12',
          'Content-Disposition': 'attachment; filename="remote.txt"'
        })
        response.end('demo-content')
        return
      }

      response.writeHead(404)
      response.end('not found')
    })
    const zentaoBaseUrl = await listenServer(zentaoServer)
    const dataDir = await tempDataDir()
    const configStore = new RuntimeConfigStore(dataDir)
    await configStore.write({
      baseUrl: zentaoBaseUrl,
      token: 'fake-token'
    })

    const { app } = await createMcpHttpApp({
      configStore,
      requestLogStore: new RequestLogStore(dataDir)
    })
    const baseUrl = await listenApp(app)

    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`))
    const client = new Client({ name: 'zentao-http-test', version: '0.0.0' })

    try {
      await client.connect(transport)
      const result = await client.callTool({
        name: 'zentao_download_file',
        arguments: {
          fileId: 123,
          fileName: 'demo.txt'
        }
      })
      const payload = mcpTextPayload(result)

      expect(payload.ok).toBe(true)
      expect(payload.data).toMatchObject({
        id: 123,
        name: 'demo.txt',
        mode: 'signed-url',
        transport: 'http'
      })
      expect(payload.data.localPath).toBeUndefined()
      expect(payload.data.downloadUrl).toMatch(new RegExp(`^${baseUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/files/download\\?token=`))

      const downloadResponse = await fetch(payload.data.downloadUrl)
      expect(downloadResponse.status).toBe(200)
      expect(downloadResponse.headers.get('content-disposition')).toContain('demo.txt')
      expect(await downloadResponse.text()).toBe('demo-content')

      const reusedResponse = await fetch(payload.data.downloadUrl)
      expect(reusedResponse.status).toBe(401)
    } finally {
      await client.close()
    }
  })

  it('does not emit a zero Content-Length when ZenTao streams a file without content length', async () => {
    const fileBytes = Buffer.from([0, 1, 2, 127, 128, 255])
    const zentaoServer = createServer((request, response) => {
      if (request.url === '/api.php/v1/files/124' && request.headers.token === 'fake-token') {
        response.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': 'attachment; filename="remote.bin"'
        })
        response.end(fileBytes)
        return
      }

      response.writeHead(404)
      response.end('not found')
    })
    const zentaoBaseUrl = await listenServer(zentaoServer)
    const dataDir = await tempDataDir()
    const configStore = new RuntimeConfigStore(dataDir)
    await configStore.write({
      baseUrl: zentaoBaseUrl,
      token: 'fake-token'
    })

    const { app } = await createMcpHttpApp({
      configStore,
      requestLogStore: new RequestLogStore(dataDir)
    })
    const baseUrl = await listenApp(app)

    const transport = new StreamableHTTPClientTransport(new URL(`${baseUrl}/mcp`))
    const client = new Client({ name: 'zentao-http-test', version: '0.0.0' })

    try {
      await client.connect(transport)
      const result = await client.callTool({
        name: 'zentao_download_file',
        arguments: {
          fileId: 124,
          fileName: 'demo.bin'
        }
      })
      const payload = mcpTextPayload(result)

      expect(payload.ok).toBe(true)

      const downloadResponse = await fetch(payload.data.downloadUrl)
      expect(downloadResponse.status).toBe(200)
      expect(downloadResponse.headers.get('content-length')).toBeNull()
      expect(downloadResponse.headers.get('content-type')).toContain('application/octet-stream')
      expect(Buffer.from(await downloadResponse.arrayBuffer())).toEqual(fileBytes)
    } finally {
      await client.close()
    }
  })
})
