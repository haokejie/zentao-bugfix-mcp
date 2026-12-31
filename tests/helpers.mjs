import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

export const bin = resolve(
  'target/release/zentao-bugfix-mcp' + (process.platform === 'win32' ? '.exe' : '')
)
export const testEnv = Object.fromEntries(
  Object.entries(process.env).filter(([k]) => !k.startsWith('ZENTAO_'))
)

export async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'zentao-rust-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

async function listen(app) {
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  return app.address().port
}

export async function mock(t) {
  const requests = []
  const app = createServer(async (req, res) => {
    let text = ''
    for await (const piece of req) text += piece
    const url = new URL(req.url, 'http://localhost')
    const path = url.pathname
    requests.push({
      path,
      query: url.searchParams,
      method: req.method,
      token: req.headers.token,
      body: text && JSON.parse(text)
    })
    const json = (payload, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(payload))
    }
    if (path === '/sub/api.php/v1/tokens') return json({ data: { jwt: 'mock-session' } })
    if (!['mock-token', 'mock-session'].includes(req.headers.token))
      return json({ error: 'unauthorized' }, 401)
    if (path.startsWith('/sub/api.php/v1/files/')) {
      res.setHeader('content-type', 'application/octet-stream')
      res.setHeader('content-disposition', 'attachment; filename="test.txt"')
      if (path.endsWith('/2')) res.write(Buffer.from([0, 1, 2, 127, 128, 255]))
      res.end('sample')
      return
    }
    const bug = {
      id: '42',
      title: 'Test bug',
      pri: '2',
      assignedTo: { account: 'dev' },
      steps: '<img src="file-1">'
    }
    if (path.endsWith('/bugs/42')) return json({ data: bug })
    if (path.endsWith('/bugs')) return json({ bugs: [bug] })
    if (path.endsWith('/user')) {
      const mode = url.searchParams.get('fields')
      const keys = {
        bug: 'bugs',
        story: 'stories',
        task: 'tasks',
        todo: 'todos',
        issue: 'issues',
        risk: 'risks',
        meeting: 'meetings'
      }
      return json({ data: { [mode]: { total: '12', [keys[mode]]: [bug] } } })
    }
    if (path.endsWith('/bugs/404')) return json({ message: 'not found' }, 404)
    json({ accepted: true })
  })
  const port = await listen(app)
  t.after(() => {
    app.closeAllConnections()
    app.close()
  })
  return { requests, url: 'http://127.0.0.1:' + port + '/sub' }
}

export async function server(t, mode, env = {}, fixedPort) {
  const stub = createServer()
  const port = fixedPort || (await listen(stub))
  if (!fixedPort) await new Promise((resolve) => stub.close(resolve))
  const base = 'http://127.0.0.1:' + port
  const child = spawn(bin, [mode], {
    env: {
      ...testEnv,
      ZENTAO_DATA_DIR: await temp(t),
      ZENTAO_DEBUG_PORT: port,
      ZENTAO_MCP_HTTP_PORT: port,
      ...env
    },
    stdio: ['ignore', 'ignore', 'pipe']
  })
  const done = once(child, 'exit')
  t.after(async () => {
    if (child.exitCode === null && !child.signalCode) child.kill()
    const timeout = setTimeout(() => child.kill('SIGKILL'), 2500)
    try {
      await done
    } finally {
      clearTimeout(timeout)
    }
  })
  let output = ''
  await new Promise((resolve, reject) => {
    child.stderr.on('data', (data) => {
      output += data
      if (output.includes('Listening on ')) resolve()
    })
    child.once('error', reject)
    child.once('exit', () => reject(new Error('Server exited. ' + output)))
  })
  const api = async (path, method = 'GET', body, token) => {
    const headers = {}
    if (token) headers.authorization = 'Bearer ' + token
    if (body) headers['content-type'] = 'application/json'
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) })
    return { status: response.status, ...(await response.json()) }
  }
  return { base, api, child }
}

export async function client(t, opts = {}) {
  const sdk = new Client({ name: 'compat-test', version: '1' })
  const transport = opts.url
    ? new StreamableHTTPClientTransport(new URL(opts.url), {
        requestInit: { headers: opts.headers || {} }
      })
    : new StdioClientTransport({
        command: opts.command || bin,
        args: opts.args || [],
        env: { ...testEnv, ...opts.env }
      })
  await sdk.connect(transport)
  t.after(() => sdk.close())
  const call = async (name, args = {}) => {
    const result = await sdk.callTool({ name: 'zentao_' + name, arguments: args })
    assert.equal(result.content[0].type, 'text')
    const value = JSON.parse(result.content[0].text)
    assert.equal(Boolean(result.isError), !value.ok)
    assert.ok(Date.parse(value.meta.fetchedAt))
    return value
  }
  return { sdk, call }
}
