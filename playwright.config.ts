import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: ['apps/web/e2e/*.spec.ts', 'tests/frontend.spec.mjs'],
  timeout: 30_000,
  use: {
    baseURL: 'http://127.0.0.1:51739',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'pnpm --filter @zentao-bugfix/web exec vite --host 127.0.0.1 --port 51739 --strictPort',
    url: 'http://127.0.0.1:51739',
    reuseExistingServer: false
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] }
    }
  ]
})
