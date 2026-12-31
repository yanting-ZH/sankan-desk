import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  page.setDefaultTimeout(7500)
  await page.route('http**/*', (r) => r.abort())
  await page.goto(pathToFileURL('运营后台.html').href)
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.getByText('内置默认值').waitFor()
  const system = page.locator('#part0 textarea')
  await system.fill('保留{{unknown}}')
  await system.press('Home')
  await page.locator('#part0 button').filter({ hasText: '热点标题' }).click()
  assert.equal(await system.inputValue(), '{{title}}保留{{unknown}}')
  await page
    .locator('#part4 pre')
    .first()
    .getByText(/保留\{\{unknown\}\}/)
    .waitFor()
  await page.keyboard.press('Control+s')
  await page.getByText('已保存到本机浏览器').waitFor()
  await page.reload()
  await page.locator('header mark').getByText('本机浏览器').waitFor()
  await page.locator('nav').getByText('多渠道评测台').click()
  await button('跑评测').click()
  await page.locator('input[type=number]').nth(1).fill('6')
  await button('开始评测').click()
  await page.waitForTimeout(1800)
  await button('停止').click()
  await page.getByText(/已停止/).waitFor()
  const progress = await page.locator('progress').evaluate((x) => x.value)
  assert.equal(progress, 3)
  await page.locator('input[type=number]').nth(1).fill('1')
  for (const name of ['小红书', '短视频']) {
    await button(name).click()
    await button('开始评测').click()
    await page.getByText(/1\/1/).first().waitFor()
    await page.waitForFunction(
      (n) => JSON.parse(localStorage.getItem('bench.runs'))[0].label.startsWith(n),
      name,
    )
    assert.equal(
      await page.evaluate(() => JSON.parse(localStorage.getItem('bench.runs'))[0].rows[0].report.score),
      100,
    )
  }
  await button('历史与对比').click()
  await page.getByText(/两个渠道的评分规则不同/).waitFor()
  console.log('offline fallback, cursor, save, concurrency and stop passed', progress)
} catch (e) {
  console.log(e.message.slice(0, 500))
  process.exitCode = 1
} finally {
  await browser.close()
}
