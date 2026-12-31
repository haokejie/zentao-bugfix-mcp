import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { server, client, mock, temp, bin, testEnv } from './helpers.mjs'

test('debug uses real handlers for all seven routes', async (t) => {
  const { url, requests } = await mock(t)
  const dir = await temp(t)
  const { api } = await server(t, 'debug', {
    ZENTAO_BASE_URL: url,
    ZENTAO_TOKEN: 'mock-token',
    ZENTAO_ATTACHMENT_DIR: dir
  })
  assert.equal((await api('/api/health')).data.authenticated, true)
  const result = await api('/api/catalog/search')
  assert.equal(result.data.routes.length, 142)
  assert.equal(result.meta.source, 'zentao-local-catalog')
  const rest = await api('/api/rest/call', 'POST', {
    method: 'DELETE',
    path: '/bugs/:id',
    pathParams: { id: 42 },
    dryRun: true
  })
  assert.equal(rest.data.request.path, '/api.php/v1/bugs/42')
  const missing = await api('/api/rest/call', 'POST', { path: '/comments', method: 'POST' })
  assert.equal(missing.status, 501)
  assert.equal(missing.error.code, 'API_ROUTE_NOT_IMPLEMENTED')
  assert.equal(
    (await api('/api/bugs/42/comment/dry-run', 'POST', { comment: 'preview', dryRun: false })).data
      .dryRun,
    true
  )
  assert.equal(requests.length, 0)
  assert.equal((await api('/api/bugs?scope=project&id=2')).data.bugs[0].id, 42)
  assert.equal((await api('/api/bugs/42')).data.summary.title, 'Test bug')
  assert.equal((await api('/api/files/1/download', 'POST', {})).data.localPath, join(dir, 'test.txt'))
  assert.equal((await api('/api/login', 'POST', {})).status, 404)
  assert.equal((await api('/mcp')).status, 404)
})

test('HTTP authentication and static routing', async (t) => {
  const web = await temp(t)
  await writeFile(join(web, 'index.html'), 'admin root')
  const { base, api } = await server(t, 'http', {
    ZENTAO_ADMIN_WEB_DIR: web,
    ZENTAO_ADMIN_PASSWORD: 'sample',
    ZENTAO_MCP_HTTP_AUTH_TOKEN: 'mcp-test'
  })
  assert.equal(await (await fetch(base)).text(), 'admin root')
  assert.equal((await api('/admin')).status, 404)
  assert.equal((await api('/admin/api/session')).status, 404)
  assert.equal((await api('/healthz')).data.adminAuthRequired, true)
  assert.equal((await api('/mcp')).error.code, 'MCP_HTTP_UNAUTHORIZED')
  assert.equal((await api('/api/session', 'GET', undefined, 'mcp-test')).status, 401)
  assert.equal((await api('/api/login', 'POST', { password: 'wrong' })).status, 401)
  const { data } = await api('/api/login', 'POST', { password: 'sample' })
  assert.ok(Date.parse(data.expiresAt) > Date.now())
  assert.equal((await api('/api/session', 'GET', undefined, data.token)).data.authenticated, true)
  assert.equal((await api('/mcp', 'GET', undefined, data.token)).status, 401)
  assert.equal((await api('/api/rest/call', 'POST', {}, data.token)).status, 404)
  const resp = await fetch(base + '/api/session', { headers: { origin: 'https://external.invalid' } })
  assert.equal(resp.status, 403)
  const noTicket = await api('/files/download')
  assert.equal(noTicket.status, 401)
  assert.equal(noTicket.error.code, 'FILE_DOWNLOAD_TOKEN_MISSING')
})

test('nonlocal servers require both forms of authentication', () => {
  for (const [env, code] of [
    [{}, 'MCP_HTTP_AUTH_REQUIRED'],
    [{ ZENTAO_MCP_HTTP_AUTH_TOKEN: 'temp' }, 'ADMIN_AUTH_REQUIRED']
  ]) {
    const r = spawnSync(bin, ['http'], {
      env: { ...testEnv, ZENTAO_MCP_HTTP_HOST: '0.0.0.0', ...env },
      timeout: 5000,
      encoding: 'utf8'
    })
    assert.equal(r.status, 1)
    assert.match(r.stderr, new RegExp(code))
  }
})

test('admin, hot reload, encryption, tickets, logs and data compatibility', async (t) => {
  const { url } = await mock(t)
  const dir = await temp(t)
  const secret = 'test-only-secret'
  const path = join(dir, 'config/runtime-config.json')
  await mkdir(join(dir, 'config'))
  const key = createHash('sha256').update(secret).digest()
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const bytes = Buffer.concat([cipher.update('mock-token'), cipher.final()])
  const token = 'enc:v1:' + [iv, cipher.getAuthTag(), bytes].map((v) => v.toString('base64')).join(':')
  await writeFile(path, JSON.stringify({ token, baseUrl: url }))
  const env = {
    ZENTAO_CONFIG_SECRET: secret,
    ZENTAO_DATA_DIR: dir,
    ZENTAO_MCP_ALLOWED_ORIGINS: '*',
    ZENTAO_ALLOWED_PROJECTS: '4,5'
  }
  const { base, api } = await server(t, 'http', env)
  const origin = 'https://admin.example.test'
  const r = await fetch(base + '/api/session', { headers: { origin } })
  assert.equal(r.status, 200)
  assert.equal(r.headers.get('access-control-allow-origin'), origin)
  const { call } = await client(t, { url: base + '/mcp' })
  assert.equal((await call('get_bug', { bugId: 42 })).data.title, 'Test bug')
  const download = (await call('download_file', { fileId: 1 })).data
  const prev = await readFile(path, 'utf8')
  assert.equal(
    (await api('/api/config/test', 'POST', { account: 'user', password: 'local-test' })).data
      .authenticated,
    true
  )
  assert.equal(await readFile(path, 'utf8'), prev)
  const saved = await api('/api/config', 'PUT', {
    token: '',
    password: 'local-test',
    allowedProjects: '1,2',
    allowConfirmBug: true,
    allowAllRestWrite: true
  })
  assert.equal(saved.data.config.passwordConfigured, true)
  assert.equal(saved.data.reloaded, true)
  assert.ok(!JSON.stringify(saved).includes('local-test'))
  const view = await api('/api/config')
  assert.equal(view.data.effective.allowConfirmBug, true)
  assert.equal(view.data.effective.tokenConfigured, true)
  assert.equal(view.data.stored.allowedProjects, '1,2')
  assert.deepEqual(view.data.effective.allowedProjects, [4, 5])
  assert.ok(!JSON.stringify(view).includes('mock-token'))
  assert.equal((await fetch(download.downloadUrl)).status, 401)
  assert.equal((await api('/api/config/reload', 'POST')).data.reloaded, true)
  assert.equal((await call('health_check')).data.allRestWriteEnabled, true)
  assert.equal((await call('get_bug', { bugId: 42 })).ok, true)
  const disk = JSON.parse(await readFile(path, 'utf8'))
  if (process.platform !== 'win32') assert.equal((await stat(path)).mode & 0o777, 0o600)
  for (const [k, value] of [
    ['password', 'local-test'],
    ['token', 'mock-token']
  ]) {
    assert.match(disk[k], /^enc:v1:/)
    const [nonce, tag, buf] = disk[k]
      .split(':')
      .slice(2)
      .map((x) => Buffer.from(x, 'base64'))
    const d = createDecipheriv('aes-256-gcm', key, nonce)
    d.setAuthTag(tag)
    assert.equal(Buffer.concat([d.update(buf), d.final()]).toString(), value)
  }
  const logs = (await api('/api/logs/requests?toolName=zentao_get_bug&limit=1')).data
  assert.equal(logs.items.length, 1)
  assert.equal(logs.total, 2)
  assert.equal((await api('/api/logs/requests/' + logs.items[0].id)).data.toolName, 'zentao_get_bug')
  assert.ok(!JSON.stringify(await api('/api/logs/requests')).includes('local-test'))
  assert.deepEqual((await api('/api/logs/requests', 'DELETE')).data.removedFiles, [])
  await writeFile(path, '{invalid')
  assert.equal((await api('/api/config/reload', 'POST')).ok, false)
  assert.equal((await call('health_check')).data.authenticated, true)
  await writeFile(path, JSON.stringify(disk))
  const bad = spawnSync(bin, ['http'], {
    env: { ...testEnv, ...env, ZENTAO_CONFIG_SECRET: 'wrong' },
    encoding: 'utf8',
    timeout: 5000
  })
  assert.equal(bad.status, 1)
  assert.match(bad.stderr, /CONFIG_ENCRYPTION_ERROR/)
})
