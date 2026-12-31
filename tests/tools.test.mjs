import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { mock, client, server, temp } from './helpers.mjs'

const tools = JSON.parse(await readFile('data/tools.json'))
const catalog = JSON.parse(await readFile('data/zentao-api-v1-catalog.json'))
const guides = JSON.parse(await readFile('data/workflow-guides.json'))
const resolve = {
  bugId: 42,
  resolution: 'fixed',
  resolvedBuild: 'trunk',
  comment: 'Fixed',
  verificationResult: 'Passed'
}

for (const mode of ['stdio', 'http']) {
  test(mode + ' contract, permissions and files', async (t) => {
    const { url, requests } = await mock(t)
    const dir = await temp(t)
    const env = {
      ZENTAO_BASE_URL: url,
      ZENTAO_TOKEN: 'mock-token',
      ZENTAO_ALLOWED_PRODUCTS: '1,2',
      ZENTAO_ATTACHMENT_DIR: dir,
      ZENTAO_MCP_HTTP_AUTH_TOKEN: 'mcp-test',
      ZENTAO_MCP_HTTP_PATH: '/tools'
    }
    const opts = { env }
    if (mode === 'http') {
      const app = await server(t, 'http', env)
      opts.url = app.base + '/tools'
      opts.headers = { authorization: 'Bearer mcp-test' }
    }
    const { sdk, call } = await client(t, opts)
    assert.equal(sdk.getServerVersion().name, 'zentao-bugfix-mcp')
    assert.equal(sdk.getServerVersion().version, guides.version)
    assert.equal(tools.length, 11)
    assert.deepEqual((await sdk.listTools()).tools, tools)

    await t.test('all offline guides, catalog metadata and search', async () => {
      const health = await call('health_check')
      assert.equal(health.data.configured, true)
      assert.equal(health.data.confirmBugEnabled, false)
      assert.equal(JSON.stringify(health).includes('mock-token'), false)
      assert.equal(guides.topics.length, 9)
      for (const { id, content } of guides.topics) {
        const r = await call('get_workflow_guide', { topic: id })
        assert.equal(r.data.content, content)
        assert.equal(r.meta.source, 'zentao-local-catalog')
      }
      const { data } = await call('search_api', { implementedOnly: false })
      assert.deepEqual(data.routes, catalog.routes)
      assert.equal(data.stats.routes, 142)
      assert.equal(data.routes.filter((r) => r.implemented).length, 135)
      assert.equal(data.stats.missingRoutes, 7)
      assert.equal(catalog.missingRoutes.length, 7)
      assert.equal((await call('search_api')).data.routes.length, 135)
      const put = data.routes
        .find((r) => r.path === '/bugs/:id')
        .methods.find((m) => m.httpMethod === 'PUT')
      assert.ok(put.pathParams.includes('id'))
      assert.ok([...put.bodyFields, ...put.requestFields, ...put.setPostFields].length)
      assert.equal(requests.length, 0)
    })

    await t.test('dry-run preserves wire body, never accesses upstream', async () => {
      const preview = await call('call_api', {
        path: '/products/:id/bugs',
        pathParams: { id: 2 },
        method: 'POST',
        body: { title: 'new' },
        dryRun: true
      })
      assert.equal(preview.data.request.path, '/api.php/v1/products/2/bugs')
      assert.deepEqual(preview.data.request.body, { title: 'new' })
      assert.equal((await call('add_bug_comment', { bugId: 42, comment: 'Test' })).data.dryRun, true)
      const confirm = await call('confirm_bug', { bugId: 42, assignedTo: 'dev', mailto: ['qa'] })
      assert.deepEqual(confirm.data.request.body, { assignedTo: 'dev', mailto: ['qa'] })
      const result = await call('resolve_bug', resolve)
      assert.equal(result.data.dryRun, true)
      assert.equal(result.data.request.body.comment, 'Fixed\n\nVerification:\nPassed')
      assert.equal(result.data.request.path, '/api.php/v1/bugs/42/resolve')
      assert.equal(requests.length, 0)
    })

    const cases = [
      ['call_api', { path: '/comments', method: 'POST' }, 'API_ROUTE_NOT_IMPLEMENTED'],
      ['call_api', { path: '/bugs/:id', method: 'PATCH' }, 'API_METHOD_NOT_ALLOWED'],
      ['call_api', { path: '/not-a-route' }, 'API_ROUTE_NOT_FOUND'],
      ['call_api', { path: '/bugs/:id' }, 'MISSING_PATH_PARAM'],
      [
        'call_api',
        { path: '/bugs/:id', method: 'DELETE', pathParams: { id: 42 } },
        'ZENTAO_REST_WRITE_FORBIDDEN'
      ],
      ['list_bugs', { scope: 'product', id: 99 }, 'ZENTAO_SCOPE_NOT_ALLOWED'],
      ['confirm_bug', { bugId: 42, dryRun: false }, 'ZENTAO_CONFIRM_BUG_DISABLED'],
      ['resolve_bug', { ...resolve, dryRun: false }, 'ZENTAO_RESOLVE_BUG_DISABLED'],
      ['resolve_bug', { ...resolve, resolvedBuild: undefined }, 'ZENTAO_RESOLVE_BUILD_REQUIRED'],
      ['resolve_bug', { ...resolve, resolution: 'duplicate' }, 'ZENTAO_DUPLICATE_BUG_REQUIRED'],
      ['resolve_bug', { ...resolve, verificationResult: ' ' }, 'ZENTAO_VERIFICATION_REQUIRED'],
      ['add_bug_comment', { bugId: 42, comment: 'x', dryRun: false }, 'ZENTAO_WRITE_COMMENT_DISABLED'],
      ['list_bugs', { scope: 'project', id: 2, limit: 101 }, 'HTTP_BAD_REQUEST']
    ]
    for (const [name, args, error] of cases) {
      await t.test(error, async () => {
        assert.equal((await call(name, args)).error.code, error)
        assert.equal(requests.length, 0)
      })
    }
    await t.test('Bug lists, nested detail, upstream error', async () => {
      const { data } = await call('list_bugs', { scope: 'product', id: 2 })
      assert.equal(data.bugs[0].priority, 2)
      assert.equal(data.raw.bugs[0].assignedTo.account, 'dev')
      assert.equal(requests.at(-1).path, '/sub/api.php/v1/products/2/bugs')
      const detail = await call('get_bug', { bugId: 42 })
      assert.equal(detail.data.summary.assignedTo, 'dev')
      assert.equal(detail.data.title, 'Test bug')
      assert.equal((await call('get_bug', { bugId: 404 })).error.detail.status, 404)
    })
    await t.test('all my work modes, pagination and todo date', async () => {
      const my = await call('list_my_work')
      assert.equal(my.data.type, 'assignedTo')
      assert.equal(my.data.items[0].id, 42)
      const todo = await call('list_my_work', { mode: 'todo' })
      assert.equal(todo.data.date, 'before')
      assert.equal(todo.data.order, 'date_desc')
      assert.equal(requests.at(-1).query.get('date'), 'before')
      for (const mode of ['bug', 'story', 'task', 'todo', 'issue', 'risk', 'meeting']) {
        const { data } = await call('list_my_work', { mode, page: 2, type: 'today', limit: 7 })
        assert.equal(data.items[0].title, 'Test bug')
        assert.equal(data.total, 12)
        const { query, path } = requests.at(-1)
        assert.equal(path, '/sub/api.php/v1/user')
        assert.equal(query.get('fields'), mode)
        assert.equal(query.get('page'), '2')
        assert.equal(query.get('limit'), '7')
        if (mode === 'todo') assert.equal(query.get('date'), 'today')
      }
    })
    await t.test('delivery follows transport and preserves binary content', async () => {
      const file = (await call('download_file', { fileId: 1, fileName: 'demo.txt' })).data
      if (mode === 'stdio') {
        assert.equal(file.localPath, join(dir, 'demo.txt'))
        assert.equal(await readFile(file.localPath, 'utf8'), 'sample')
        assert.equal(
          (await call('download_file', { fileId: 1, fileName: '..' })).error.code,
          'INVALID_ATTACHMENT_PATH'
        )
      } else {
        assert.equal(file.localPath, undefined)
        assert.equal(file.mode, 'signed-url')
        const downloads = await Promise.all([fetch(file.downloadUrl), fetch(file.downloadUrl)])
        assert.deepEqual(downloads.map((r) => r.status).sort(), [200, 401])
        const success = downloads.find((r) => r.ok)
        assert.match(success.headers.get('content-disposition'), /demo.txt/)
        assert.equal(await success.text(), 'sample')
        const streamed = (await call('download_file', { fileId: 2 })).data
        const response = await fetch(streamed.downloadUrl)
        assert.equal(response.headers.get('content-length'), null)
        assert.equal(response.headers.get('content-type'), 'application/octet-stream')
        assert.deepEqual(
          Buffer.from(await response.arrayBuffer()),
          Buffer.concat([Buffer.from([0, 1, 2, 127, 128, 255]), Buffer.from('sample')])
        )
      }
    })
  })
}

for (const [generic, scenario] of [
  [true, false],
  [false, true],
  [true, true]
]) {
  test('write controls generic=' + generic + ' scenario=' + scenario, async (t) => {
    const { url, requests } = await mock(t)
    const { call } = await client(t, {
      env: {
        ZENTAO_BASE_URL: url,
        ZENTAO_ACCOUNT: 'user',
        ZENTAO_PASSWORD: 'mock',
        ZENTAO_ALLOW_ALL_REST_WRITE: String(generic),
        ZENTAO_ALLOW_CONFIRM_BUG: String(scenario),
        ZENTAO_ALLOW_RESOLVE_BUG: String(scenario),
        ZENTAO_ALLOW_WRITE_COMMENT: 'true'
      }
    })
    const rejected = await call('add_bug_comment', { bugId: 42, comment: 'x', dryRun: false })
    assert.equal(rejected.error.code, 'ZENTAO_COMMENT_ENDPOINT_UNCONFIRMED')
    assert.equal(requests.length, 0)
    const a = await call('call_api', {
      path: '/bugs/:id/confirm',
      method: 'POST',
      pathParams: { id: 42 },
      body: { pri: 2 }
    })
    const b = await call('confirm_bug', { bugId: 42, dryRun: false, comment: 'Ready' })
    const c = await call('resolve_bug', { ...resolve, dryRun: false })
    assert.deepEqual([a.ok, b.ok, c.ok], [generic, scenario, scenario])
    assert.equal(requests[0].path, '/sub/api.php/v1/tokens')
    assert.deepEqual(
      requests.slice(1).map((r) => r.body),
      [
        ...(generic ? [{ pri: 2 }] : []),
        ...(scenario
          ? [
              { comment: 'Ready' },
              { resolution: 'fixed', resolvedBuild: 'trunk', comment: 'Fixed\n\nVerification:\nPassed' }
            ]
          : [])
      ]
    )
    assert.ok(requests.slice(1).every((r) => r.method === 'POST' && r.token === 'mock-session'))
  })
}
