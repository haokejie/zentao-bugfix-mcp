#!/usr/bin/env node

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const transport = new StdioClientTransport({
  command: 'node',
  args: ['dist/main.js'],
  cwd: process.cwd(),
  env: process.env
});

const client = new Client({ name: 'zentao-bugfix-mcp-smoke', version: '0.0.0' });

try {
  await client.connect(transport);
  const result = await client.listTools();
  console.log(result.tools.map((tool) => tool.name).join('\n'));
} finally {
  await client.close();
}
