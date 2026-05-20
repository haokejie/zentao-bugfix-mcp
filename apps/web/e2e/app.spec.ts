import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/health', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        data: {
          configured: true,
          baseUrl: 'http://zentao.example.internal',
          authenticated: true,
          allRestWriteEnabled: true
        },
        meta: { source: 'zentao-rest-v1', fetchedAt: new Date().toISOString() }
      })
    })
  })

  await page.route('**/api/catalog/search?**', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        data: {
          generatedAt: new Date().toISOString(),
          apiBasePath: '/api.php/v1',
          stats: { routes: 142, implementedRoutes: 135, missingRoutes: 7, entries: 123, implementedEntries: 116 },
          routes: [
            {
              path: '/bugs/:id',
              entry: 'bug',
              category: 'bugs',
              implemented: true,
              entryFile: 'api/v1/entries/bug.php',
              methods: [
                {
                  httpMethod: 'GET',
                  bodyFields: [],
                  requiredFields: [],
                  queryParams: ['tab'],
                  requestFields: [],
                  setPostFields: [],
                  pathParams: ['id']
                },
                {
                  httpMethod: 'PUT',
                  bodyFields: ['title'],
                  requiredFields: [],
                  queryParams: [],
                  requestFields: [],
                  setPostFields: [],
                  pathParams: ['id']
                }
              ]
            }
          ]
        },
        meta: { source: 'zentao-local-catalog', fetchedAt: new Date().toISOString() }
      })
    })
  })

  await page.route('**/api/rest/call', async (route) => {
    const request = route.request()
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        data: {
          echoed: request.postDataJSON()
        },
        meta: { source: 'zentao-rest-v1', fetchedAt: new Date().toISOString() }
      })
    })
  })
})

test('REST Explorer can search and dry-run a route', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '本地调试控制台' })).toBeVisible()

  await page.getByRole('button', { name: 'REST Explorer' }).click()
  const bugRoute = page.locator('.route-item').filter({ hasText: '/bugs/:id' })
  await expect(bugRoute).toBeVisible()

  await bugRoute.click()
  await page.getByRole('button', { name: 'Dry-run', exact: true }).click()

  await expect(page.getByText('"path": "/bugs/:id"')).toBeVisible()
  await expect(page.getByText('"dryRun": true')).toBeVisible()
})
