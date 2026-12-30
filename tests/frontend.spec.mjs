import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { mock, server, temp } from './helpers.mjs'

test('unchanged Vue clients can use both Rust servers', async ({ page }, info) => {
  const cleanup = []
  const t = { after: (fn) => cleanup.push(fn) }
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (['warning', 'error'].includes(msg.type()) && !msg.text().includes('401 (Unauthorized)'))
      errors.push(msg.text())
  })
  try {
    const dir = await temp(t)
    const upstream = await mock(t)
    const env = { ZENTAO_BASE_URL: upstream.url, ZENTAO_TOKEN: 'mock-token', ZENTAO_ATTACHMENT_DIR: dir }
    await server(t, 'debug', env, 4321)
    const { base } = await server(t, 'http', { ...env, ZENTAO_ADMIN_PASSWORD: 'temporary' })
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    await page.goto('/')
    await expect(page).toHaveTitle('ZenTao Bugfix MCP Debug')
    await expect(page.getByRole('heading', { name: '本地调试控制台' })).toBeVisible()
    await click('REST Explorer')
    await click('Dry-run')
    const result = page.locator('.result-panel pre')
    await expect(result).toContainText('/api.php/v1/bugs/1')
    await expect(result).toContainText('"dryRun": true')
    await click('Bug')
    await page.getByLabel('Bug ID').fill('42')
    await click('读取')
    await expect(result).toContainText('Test bug')
    await page.screenshot({ path: info.outputPath('debug.png') })
    await click('附件')
    await click('下载')
    await expect(result).toContainText('test.txt')
    expect(await readFile(join(dir, 'test.txt'), 'utf8')).toBe('sample')
    await expect(page.locator('vite-error-overlay')).toHaveCount(0)

    await page.goto(base)
    await expect(page).toHaveTitle('ZenTao MCP Admin')
    await page.locator('input[type=password]').fill('temporary')
    await click('登录')
    await expect(page.getByRole('heading', { name: '概览' })).toBeVisible()
    await page.getByText('禅道配置', { exact: true }).click()
    await click('保存并重载')
    await expect(page.getByText('配置已保存并重载')).toBeVisible()
    await click('重载配置')
    await expect(page.getByText('运行配置已重载')).toBeVisible()
    await page.getByText('请求日志', { exact: true }).click()
    await click('刷新日志')
    await expect(page.getByText('/api/config/reload', { exact: true }).first()).toBeVisible()
    await expect(page.locator('vite-error-overlay')).toHaveCount(0)
    await page.screenshot({ path: info.outputPath('admin.png') })
    expect(errors).toEqual([])
  } finally {
    for (const end of cleanup.reverse()) await end()
  }
})
