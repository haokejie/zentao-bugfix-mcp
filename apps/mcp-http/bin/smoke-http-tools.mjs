#!/usr/bin/env node

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const url = process.env.ZENTAO_MCP_HTTP_URL || 'http://127.0.0.1:4333/mcp';
const token = process.env.ZENTAO_MCP_HTTP_AUTH_TOKEN || '';

const transport = new StreamableHTTPClientTransport(new URL(url), {
  requestInit: token
    ? {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    : undefined
});
const client = new Client({ name: 'zentao-bugfix-mcp-http-smoke', version: '0.0.0' });

try {
  await client.connect(transport);
  const result = await client.listTools();
  console.log(result.tools.map((tool) => tool.name).join('\n'));
} finally {
  await client.close();
}
