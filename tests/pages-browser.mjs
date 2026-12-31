import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const root = 'https://yanting-zh.github.io/hot-marketing-assistant/'
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const unexpected = []
page.setDefaultTimeout(8000)
page.on('pageerror', (error) => unexpected.push(error.message))
const live = process.env.PAGES_LIVE === '1'
await page.route('**/*', async (r) => {
  const url = r.request().url()
  if (url === root || url === root + 'admin.html') {
    if (live) return r.continue()
    return r.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: await readFile(url === root ? 'dist/index.html' : 'dist/admin.html'),
    })
  }
  unexpected.push(url)
  return r.abort()
})
try {
  const res = await page.goto(root)
  assert.ok(res.ok())
  await page.getByRole('link', { name: '管理后台' }).waitFor()
  if (!live) await page.screenshot({ path: 'docs/工作台预览.png' })
  await page.getByRole('link', { name: '管理后台' }).click()
  await page.getByText(/公开演示 · 仅模拟/).waitFor()
  await page.locator('nav').getByText('多渠道评测台').click()
  await page.getByRole('button', { name: '跑评测' }).click()
  await page.getByRole('button', { name: '小红书', exact: true }).click()
  await page.getByRole('button', { name: '开始评测' }).click()
  await page.waitForFunction(() => document.querySelector('progress')?.value === 1)
  if (!live) {
    await page.setViewportSize({ width: 1440, height: 1540 })
    await page.screenshot({ path: 'docs/评测台预览.png' })
  }
  await page.getByRole('link', { name: /返回工作台/ }).click()
  await page.getByRole('link', { name: '管理后台' }).waitFor()
  assert.equal(page.url(), root)
  assert.deepEqual(unexpected, [])
  console.log(live ? 'Live GitHub Pages verified' : 'Built static pages verified')
} finally {
  await browser.close()
}
