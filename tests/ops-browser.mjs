import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { builtIn, keys } from '../src/lib/ops.ts'
const url = 'http://127.0.0.1:3267'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1440, height: 930 } })
const errors = []
page.on('pageerror', (x) => errors.push(x.message))
page.on('dialog', (d) => d.accept())
page.setDefaultTimeout(13000)
const button = (name) => page.getByRole('button', { name, exact: true })
const calls = []
const ops = structuredClone(builtIn)
ops.model.mode = 'relay'
ops.rules.auto = false
const product = ops.catalog[0]
const extra = { ...product, id: 'pair', name: '咖啡杯', label: '咖啡杯', price: '35' }
ops.catalog.push(extra)
let saved = ops
const inputs = []

await page.route('**/api/**', (r) => {
  const path = new URL(r.request().url()).pathname
  const send = (data) => r.fulfill({ json: { ok: true, ...data } })
  if (path === '/api/settings' && r.request().method() === 'POST') {
    saved = r.request().postDataJSON().config
    return send({ revision: 'test' })
  }
  if (path === '/api/config') return send({ ops: saved, adp: true, catalog: saved.catalog, split: true })
  if (path === '/api/adp/news')
    return send({
      providers: ['新浪新闻'],
      failed: [],
      terms: [],
      at: Date.now(),
      stories: [{ title: '周末咖啡体验课开课', url: 'https://example.com/story', source: '新浪新闻' }],
    })
  if (path === '/api/adp/run') return send({ executeId: 'wfr-test', split: true })
  if (path === '/api/adp/status')
    return send({
      status: 'success',
      selection: {
        matches: [
          { id: product.id, basis: '咖啡体验课', channels: keys },
          { id: extra.id, basis: '手冲盛具', channels: ['weibo', 'xiaohongshu'] },
        ],
      },
    })
  if (path === '/api/compose') {
    const { input } = r.request().postDataJSON()
    inputs.push(input)
    calls.push(input.user.split('\n')[0])
    return send({
      text: input.user.includes('短视频')
        ? '视频标题：手冲课堂\n完整口播稿：一起挑选示例咖啡豆。\n发布文案：周末手冲课'
        : input.user.includes('小红书')
          ? '笔记标题：周末手冲\n正文：体验手冲咖啡，看看示例咖啡豆吧！'
          : '#示例咖啡豆# ☕ 周末的手冲课堂开课啦，如何为自己选一款合适的咖啡豆？不妨看看示例咖啡豆，中度烘焙，独立包装，不管是出门还是在家，都能慢慢体会自己动手的乐趣。你喜欢怎样冲咖啡？',
      model: 'mock',
      tokens: 0,
    })
  }
  if (r.request().method() === 'GET' && ['/api/workflow/mock', '/api/settings'].includes(path))
    return r.continue()
  return r.abort()
})
try {
  await page.goto(url + '/admin#catalog')
  await page.locator('.ops tbody tr').first().waitFor()
  console.log('products', await page.locator('.ops tbody tr').count())
  await button('卡片视图').click()
  await button('＋ 新增商品').click()
  await page.locator('dialog input').nth(1).fill('15')
  await page.locator('dialog input').nth(2).fill('5')
  await page.getByText('原价不能低于售价', { exact: true }).waitFor()
  await page.locator('dialog input').nth(0).fill('联动测试杯')
  await page.locator('dialog input').nth(2).fill('25')
  await page.locator('dialog input').nth(3).fill('测试品类')
  await button('确认商品').click()
  await page.getByText('多渠道评测台', { exact: true }).last().click()
  await button('历史与对比').click()
  await page.getByText('下降 13 分').waitFor()
  await page.screenshot({ path: '.checks/history.png' })
  await page.locator('nav').getByText('提示词管理').click()
  await page.locator('#part0 textarea').fill('联动检查 · 如实描述商品')
  await page.keyboard.press('Control+s')
  await page.getByText('已保存到服务端').waitFor()
  assert.equal(saved.system, '联动检查 · 如实描述商品')
  const added = saved.catalog.find((x) => x.name === '联动测试杯')
  assert.ok(added)
  saved = { ...saved, catalog: [...ops.catalog, added], rules: ops.rules }
  await page.goto(url)
  await button('抓取热点').click()
  await button('补充摘要').click()
  await button('运行工作流').click()
  await page.locator('.working').waitFor()
  await page.locator('.plan-grid button').first().click()
  await page.getByText('联动测试杯', { exact: true }).first().waitFor()
  await page.locator('.pick input').last().uncheck()
  await button('下一步 · 创作文案（2）').click()
  await button('生成所选 · 2 份').click()
  await page.getByLabel('渠道正文').waitFor()
  assert.deepEqual(calls, ['平台 微博', '平台 小红书'])
  await page.screenshot({ path: '.checks/plan.png' })
  await button('下一步 · 审核并发送').click()
  await page.getByText('微博发布预览').waitFor()
  for (const el of await page.locator('.publishing input[type=checkbox]').all()) await el.check()
  await page
    .getByRole('button', { name: /审核通过|通过审核/ })
    .first()
    .click()
  await button('批量模拟发送（1）').click()
  await page.getByText(/已模拟发送 ·/).waitFor()
  await button('上一步').click()
  await button('上一步').click()
  await page.locator('.pick input').nth(1).uncheck()
  await button('下一步 · 创作文案（1）').click()
  await button('生成所选 · 1 份').click()
  await page.getByText('已完成 1 份，原版本已保留。').waitFor()
  assert.deepEqual(calls.slice(2), ['平台 微博'])
  await button('上一步').click()
  await button('全选可用').click()
  await button('下一步 · 创作文案（3）').click()
  await button('生成所选 · 3 份').click()
  await page.getByText('已完成 3 份，原版本已保留。').waitFor()
  assert.deepEqual(calls.slice(3), ['平台 微博', '平台 小红书', '平台 短视频'])
  assert.ok(inputs[0].system.includes('联动检查'))
  await button('上一步').click()
  await page.locator('.kit-line input').check()
  assert.equal(await page.locator('.pick input').last().isDisabled(), true)
  await page.screenshot({ path: '.checks/group.png', fullPage: true })
  assert.ok(
    await page
      .locator('.plan-grid button')
      .evaluateAll((buttons) => buttons.every((x) => x.scrollWidth <= x.clientWidth + 1)),
  )
  await page.locator('.pick input').nth(1).uncheck()
  await button('下一步 · 创作文案（1）').click()
  await button('生成所选 · 1 份').click()
  await page.getByText('已完成 1 份，原版本已保留。').waitFor()
  assert.equal(calls.length, 7)
  assert.ok(inputs.at(-1).user.includes('搭配品「咖啡杯」'))
  await button('下一步 · 审核并发送').click()
  await page.getByText('组合文案漏写 咖啡杯').waitFor()
  assert.equal(
    (
      await page.evaluate(() =>
        JSON.parse(localStorage.getItem('hotworkbench.desk.v1')).entries.filter((x) => x.plan),
      )
    ).length,
    2,
  )
  assert.deepEqual(errors, [])
  console.log('admin, AB, selected channels, review and bulk send passed', calls)
} catch (e) {
  console.log(errors, (await page.locator('body').innerText()).slice(-600))
  throw e
} finally {
  await browser.close()
}
