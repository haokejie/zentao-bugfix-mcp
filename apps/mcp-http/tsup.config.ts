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
  banner: {
    js: "import { createRequire as __zentaoCreateRequire } from 'node:module';const require = __zentaoCreateRequire(import.meta.url);"
  },
  noExternal: [
    '@fastify/cors',
    '@fastify/static',
    '@modelcontextprotocol/sdk',
    '@zentao-bugfix/zentao-core',
    '@zentao-bugfix/mcp-tools',
    'fastify',
    'zod'
  ]
})
