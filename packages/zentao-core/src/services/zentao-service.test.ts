import { describe, expect, it } from 'vitest'
import type { ZentaoConfig } from '../config.js'
import { ZentaoClient } from '../zentao/client.js'
import { ZentaoService } from './zentao-service.js'

function testConfig(overrides: Partial<ZentaoConfig> = {}): ZentaoConfig {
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
    allowResolveBug: false,
    allowCloseBug: false,
    allowAllRestWrite: false,
    attachmentDir: '/tmp/zentao-bugfix-mcp-test',
    requestTimeoutMs: 1000,
    ...overrides
  }
}

class FakeClient extends ZentaoClient {
  requests: unknown[] = []

  constructor(config: ZentaoConfig, private readonly response?: unknown) {
    super(config)
  }

  override hasCredentials(): boolean {
    return true
  }

  override async getToken(): Promise<string> {
    return 'fake-token'
  }

  override async request(options: Parameters<ZentaoClient['request']>[0]): Promise<unknown> {
    this.requests.push(options)
    return this.response ?? { ok: true, options }
  }
}

describe('ZentaoService.callApi', () => {
  it('returns request details for dry-run calls without executing HTTP', async () => {
    const client = new FakeClient(testConfig())
    const service = new ZentaoService(client, testConfig())

    const result = await service.callApi({
      method: 'POST',
      path: '/bugs/:id/resolve',
      pathParams: { id: 1 },
      body: { resolution: 'fixed' },
      dryRun: true
    })

    expect(client.requests).toHaveLength(0)
    expect(result).toMatchObject({
      dryRun: true,
      request: {
        method: 'POST',
        path: '/api.php/v1/bugs/1/resolve'
      }
    })
  })

  it('blocks non-GET calls when all REST writes are disabled', async () => {
    const config = testConfig({ allowAllRestWrite: false })
    const service = new ZentaoService(new FakeClient(config), config)

    await expect(service.callApi({
      method: 'POST',
      path: '/bugs/:id/resolve',
      pathParams: { id: 1 },
      body: { resolution: 'fixed' }
    })).rejects.toMatchObject({ code: 'ZENTAO_REST_WRITE_FORBIDDEN' })
  })

  it('executes non-GET calls when all REST writes are enabled', async () => {
    const config = testConfig({ allowAllRestWrite: true })
    const client = new FakeClient(config)
    const service = new ZentaoService(client, config)

    await service.callApi({
      method: 'PUT',
      path: '/bugs/:id',
      pathParams: { id: 9 },
      body: { title: 'updated' }
    })

    expect(client.requests).toHaveLength(1)
    expect(client.requests[0]).toMatchObject({
      method: 'PUT',
      path: '/bugs/9',
      body: { title: 'updated' }
    })
  })

  it('rejects routes whose entry is missing', async () => {
    const config = testConfig({ allowAllRestWrite: true })
    const service = new ZentaoService(new FakeClient(config), config)

    await expect(service.callApi({
      method: 'POST',
      path: '/comments',
      body: { comment: '[MCP-E2E] missing route' }
    })).rejects.toMatchObject({ code: 'API_ROUTE_NOT_IMPLEMENTED' })
  })

  it('rejects methods not registered for a route', async () => {
    const config = testConfig({ allowAllRestWrite: true })
    const service = new ZentaoService(new FakeClient(config), config)

    await expect(service.callApi({
      method: 'DELETE',
      path: '/products/:id/bugs',
      pathParams: { id: 1 }
    })).rejects.toMatchObject({ code: 'API_METHOD_NOT_ALLOWED' })
  })
})

describe('ZentaoService.listMyWork', () => {
  it('lists current user assigned bugs by default without product scope', async () => {
    const raw = {
      profile: { account: 'admin' },
      bug: {
        total: 1,
        bugs: [
          {
            id: '12',
            title: 'Default bug',
            status: 'active',
            pri: '2',
            severity: '3',
            product: '4',
            assignedTo: { account: 'admin', realname: 'Admin' }
          }
        ]
      }
    }
    const client = new FakeClient(testConfig(), raw)
    const service = new ZentaoService(client, testConfig())

    const result = await service.listMyWork()

    expect(client.requests).toHaveLength(1)
    expect(client.requests[0]).toMatchObject({
      method: 'GET',
      path: '/user',
      query: {
        fields: 'bug',
        type: 'assignedTo',
        order: 'id_desc',
        page: 1,
        limit: 20
      }
    })
    expect(result).toMatchObject({
      mode: 'bug',
      type: 'assignedTo',
      order: 'id_desc',
      page: 1,
      limit: 20,
      total: 1,
      items: [
        {
          id: 12,
          title: 'Default bug',
          status: 'active',
          priority: 2,
          severity: 3,
          productId: 4,
          assignedTo: 'admin'
        }
      ],
      raw
    })
  })

  it('lists task work with requested type and pagination', async () => {
    const raw = {
      task: {
        total: 2,
        tasks: [
          { id: 7, name: 'Task A' }
        ]
      }
    }
    const client = new FakeClient(testConfig(), raw)
    const service = new ZentaoService(client, testConfig())

    const result = await service.listMyWork({
      mode: 'task',
      type: 'openedBy',
      page: 2,
      limit: 10
    })

    expect(client.requests[0]).toMatchObject({
      method: 'GET',
      path: '/user',
      query: {
        fields: 'task',
        type: 'openedBy',
        order: 'id_desc',
        page: 2,
        limit: 10
      }
    })
    expect(result).toMatchObject({
      mode: 'task',
      type: 'openedBy',
      total: 2,
      items: [
        { id: 7, name: 'Task A' }
      ]
    })
  })

  it('maps todo mode to the user entry date parameter', async () => {
    const raw = {
      todo: {
        total: 1,
        todos: [
          { id: 3, name: 'Todo A' }
        ]
      }
    }
    const client = new FakeClient(testConfig(), raw)
    const service = new ZentaoService(client, testConfig())

    const result = await service.listMyWork({
      mode: 'todo',
      date: 'today',
      limit: 5
    })

    expect(client.requests[0]).toMatchObject({
      method: 'GET',
      path: '/user',
      query: {
        fields: 'todo',
        type: 'before',
        date: 'today',
        order: 'date_desc',
        page: 1,
        limit: 5
      }
    })
    expect(result).toMatchObject({
      mode: 'todo',
      type: 'before',
      date: 'today',
      total: 1,
      items: [
        { id: 3, name: 'Todo A' }
      ]
    })
  })
})
