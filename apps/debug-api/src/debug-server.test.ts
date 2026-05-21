import { afterEach, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import { ZentaoClient, ZentaoService, type ZentaoConfig } from '@zentao-bugfix/zentao-core'
import { createDebugHttpServer } from './debug-server.js'

const servers: Server[] = []

function testConfig(): ZentaoConfig {
  return {
    baseUrl: 'http://zentao.test',
    apiBasePath: '/api.php/v1',
    account: 'admin',
    password: 'pass',
    token: undefined,
    allowedProducts: undefined,
    allowedProjects: undefined,
    allowedExecutions: undefined,
    allowWriteComment: false,
    allowAssignBug: false,
    allowConfirmBug: false,
    allowResolveBug: false,
    allowCloseBug: false,
    allowAllRestWrite: true,
    attachmentDir: '/tmp/zentao-bugfix-mcp-test',
    requestTimeoutMs: 1000
  }
}

class FakeClient extends ZentaoClient {
  constructor(config: ZentaoConfig) {
    super(config)
  }

  override hasCredentials(): boolean {
    return true
  }

  override async getToken(): Promise<string> {
    return 'fake-token'
  }

  override async request(options: Parameters<ZentaoClient['request']>[0]): Promise<unknown> {
    return { ok: true, options }
  }
}

async function listen(server: Server): Promise<string> {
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

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))))
})

describe('Debug HTTP server', () => {
  it('exposes /api/rest/call with ToolEnvelope output', async () => {
    const config = testConfig()
    const service = new ZentaoService(new FakeClient(config), config)
    const baseUrl = await listen(createDebugHttpServer(service))

    const response = await fetch(`${baseUrl}/api/rest/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        method: 'GET',
        path: '/bugs/:id',
        pathParams: { id: 8 }
      })
    })
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload).toMatchObject({
      ok: true,
      data: {
        request: {
          method: 'GET',
          path: '/api.php/v1/bugs/8'
        }
      },
      meta: {
        source: 'zentao-rest-v1'
      }
    })
  })

  it('maps missing catalog entries to API_ROUTE_NOT_IMPLEMENTED', async () => {
    const config = testConfig()
    const service = new ZentaoService(new FakeClient(config), config)
    const baseUrl = await listen(createDebugHttpServer(service))

    const response = await fetch(`${baseUrl}/api/rest/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        method: 'POST',
        path: '/comments',
        body: { comment: '[MCP-E2E] should not write' }
      })
    })
    const payload = await response.json()

    expect(response.status).toBe(501)
    expect(payload).toMatchObject({
      ok: false,
      error: {
        code: 'API_ROUTE_NOT_IMPLEMENTED'
      }
    })
  })
})
