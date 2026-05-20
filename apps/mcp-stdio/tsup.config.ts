import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/main.ts'],
  format: ['esm'],
  dts: true,
  clean: true,
  sourcemap: true,
  target: 'node20',
  outDir: 'dist',
  shims: true,
  noExternal: ['@modelcontextprotocol/sdk', 'zod', '@zentao-bugfix/zentao-core', '@zentao-bugfix/mcp-tools']
})
