import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/debug-server.ts'],
  format: ['esm'],
  dts: true,
  clean: true,
  sourcemap: true,
  target: 'node20',
  outDir: 'dist',
  shims: true,
  noExternal: ['@zentao-bugfix/zentao-core']
})
