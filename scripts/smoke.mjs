import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const command =
  process.argv[3] ||
  resolve('target/release/zentao-bugfix-mcp' + (process.platform === 'win32' ? '.exe' : ''))
const token = process.env.ZENTAO_MCP_HTTP_AUTH_TOKEN
const transport =
  process.argv[2] === 'http'
    ? new StreamableHTTPClientTransport(
        new URL(process.env.ZENTAO_MCP_HTTP_URL || 'http://127.0.0.1:4333/mcp'),
        {
          requestInit: { headers: token ? { Authorization: 'Bearer ' + token } : {} }
        }
      )
    : new StdioClientTransport({ command, args: process.argv.slice(4) })
const client = new Client({ name: 'zentao-smoke', version: '1' })
const expected = JSON.parse(await readFile(new URL('../data/tools.json', import.meta.url)))
try {
  await client.connect(transport)
  const { tools } = await client.listTools()
  assert.deepEqual(tools, expected)
  const guide = await client.callTool({
    name: 'zentao_get_workflow_guide',
    arguments: { topic: 'index' }
  })
  assert.equal(JSON.parse(guide.content[0].text).data.topic, 'index')
  console.log(tools.map((tool) => tool.name).join('\n'))
} finally {
  await client.close()
}
