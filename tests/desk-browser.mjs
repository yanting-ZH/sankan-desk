import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { resolve } from 'node:path'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { getMockCards, MOCK_WORKFLOW_TEXT } from '../src/lib/mock-content.ts'
import { completeResult } from '../src/lib/adp-data.ts'

// Exercise production Next routes against local, deterministic providers only.
const calls = []
let appUrl,
  failedImage = false
async function listen(server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return 'http://127.0.0.1:' + server.address().port
}
const upstream = createServer(async (req, res) => {
  let raw = ''
  for await (const chunk of req) raw += chunk
  const body = raw ? JSON.parse(raw) : {}
  const url = new URL(req.url, 'http://localhost')
  const path = url.pathname
  calls.push({ path, body })
  res.setHeader('Content-Type', 'application/json')
  const send = (value) => res.end(JSON.stringify(value))
  if (req.headers.authorization !== 'Bearer local-test-key') {
    res.statusCode = 401
    return send({ code: 401 })
  }
  if (path === '/v1/workflow/run') return send({ code: 0, data: { execute_id: 'local-execution-1' } })
  if (path === '/v1/workflows/123/run_histories/local-execution-1')
    return send({
      code: 0,
      data: [
        {
          execute_status: 'Success',
          output: JSON.stringify({
            outputList: [MOCK_WORKFLOW_TEXT.replace('云南保山', '联调测试 · 云南保山')],
          }),
        },
      ],
    })
  if (path === '/v1/image_generation') {
    if (!failedImage) {
      failedImage = true
      return send({ base_resp: { status_code: 1033 } })
    }
    return send({
      base_resp: { status_code: 0 },
      data: { image_urls: [appUrl + '/demo/coffee-02.jpg'] },
    })
  }
  if (path === '/v1/video_generation') return send({ task_id: 'myfilm', base_resp: { status_code: 0 } })
  if (path === '/v1/query/video_generation') return send({ status: 'Success', file_id: '34' })
  if (path === '/v1/files/retrieve')
    return send({ file: { download_url: appUrl + '/demo/coffee-sample.mp4' } })
  res.statusCode = 404
  send({ error: path })
})
const base = await listen(upstream)
const portPicker = createServer()
appUrl = await listen(portPicker)
await new Promise((r) => portPicker.close(r))
const server = spawn(
  process.execPath,
  [resolve('node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', new URL(appUrl).port],
  {
    windowsHide: true,
    stdio: 'inherit',
    env: {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: '1',
      SANKAN_ENV_FILE: '',
      ADP_APP_ID: '',
      TENCENTCLOUD_WSA_APIKEY: '',
      APP_COZE_API_TOKEN: 'local-test-key',
      COZE_WORKFLOW_ID: '123',
      COZE_INPUT_PARAM: 'input',
      COZE_API_BASE: base,
      MINIMAX_API_KEY: 'local-test-key',
      MINIMAX_API_BASE: base,
    },
  },
)
let browser, page
try {
  await mkdir('.checks', { recursive: true })
  for (let i = 0; i < 70; i++) {
    try {
      if ((await fetch(appUrl + '/api/config')).ok) break
    } catch {}
    await sleep(200)
  }
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
  page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('dialog', (dialog) => dialog.accept())
  page.setDefaultTimeout(7000)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const node = (selector) => page.locator(selector)
  const go = (i) =>
    node('nav button')
      .nth(i - 1)
      .click()
  const snap = async (name) => page.screenshot({ path: '.checks/' + name + '.png', fullPage: true })
  await page.goto(appUrl)
  await node('.desk-entry').first().waitFor()
  assert.equal(await node('.desk-entry').count(), 3)
  await snap('desk-home')
  await node('.favorite').click()
  await node('.desk-detail .next').click()
  await node('.channel-card').nth(1).click()
  await node('.recommend .primary').click()
  await node('.bind .primary').click()
  assert.equal(await node('.image-slots img').count(), 3)
  assert.equal(await node('.media button').count(), 0)
  await button('另存新版本').click()
  await node('textarea').fill('我的测试笔记')
  await button('版本 1').click()
  assert.match(await node('textarea').inputValue(), /咖啡/)
  await button('版本 2').click()
  assert.equal(await node('textarea').inputValue(), '我的测试笔记')
  await go(5)
  assert(await button('审核通过').isDisabled())
  for (const box of await node('.checklist input').all()) await box.check()
  await button('审核通过').click()
  await button('一键发送').click()
  await node('.success').waitFor()
  await page.reload()
  await go(5)
  await node('.success').waitFor()
  await go(1)
  await node('.desk-entry').nth(1).click()
  await go(4)
  await node('.channel-tabs button').nth(1).click()
  assert.match(await node('.studio').innerText(), /已跳过小红书/)
  assert.equal(await node('.media').count(), 0)
  await node('.channel-tabs button').first().click()
  await go(3)
  await node('.bind input').fill('手动选品')
  await node('.bind .primary').click()
  assert.equal(await node('textarea').inputValue(), '')
  await node('textarea').fill('手动商品新稿')
  await go(1)
  assert.equal(calls.length, 0)
  console.log('Sample workspace, skip, binding, versions, approval and restore passed')
  await node('#keyword').fill('咖啡豆')
  await button('运行工作流').click()
  await button('暂停查询').click()
  await page.reload()
  await button('继续查询').click()
  await node('.desk-entry').filter({ hasText: '联调测试' }).first().waitFor({ timeout: 14000 })
  assert.equal(await node('.desk-entry').count(), 6)
  assert.equal(calls.filter((x) => x.path === '/v1/workflow/run').length, 1)
  assert.deepEqual(calls[0].body.parameters, { input: '咖啡豆' })
  assert.equal(calls[0].body.is_async, true)
  assert.equal(await node('.source-link').count(), 1)
  await go(4)
  assert.match(await node('textarea').inputValue(), /咖啡/)
  await node('.channel-tabs button').nth(1).click()
  await button('生成缺少的配图').click()
  await node('.image-slots img').nth(1).waitFor()
  await button('单张重试').click()
  await node('.image-slots img').nth(2).waitFor()
  assert.equal(calls.filter((x) => x.path === '/v1/image_generation').length, 4)
  await node('.channel-tabs button').nth(2).click()
  assert.equal(await node('.shot').count(), 4)
  await button('生成整片').click()
  await page.getByText('视频任务 myfilm').waitFor()
  await page.reload()
  await go(4)
  await button('继续查询原任务').click()
  await node('video').waitFor()
  assert.equal(calls.filter((x) => x.path === '/v1/video_generation').length, 1)
  assert.equal(calls.find((x) => x.path === '/v1/video_generation').body.duration, 10)
  await button('热点演示').click()
  await node('.entry').first().click()
  await button('三刊工作流').click()
  assert.equal(await node('.desk-entry').count(), 6)
  assert.deepEqual(errors, [])
  console.log(
    'Coze run / polling / resume, MiniMax batch and retry, one-shot film / resume and mode switching passed',
  )
  // Replay captured responses only when explicitly requested on the development machine.
  // All ADP browser requests are intercepted, and the Next server has an empty ADP_APP_ID.
  const replay = process.env.ADP_LOCAL_REPLAY === '1'
  const local = async (path) => JSON.parse(await readFile(path, 'utf8'))
  const first = replay ? completeResult(await local('.checks/answer1.json')).cards[0] : getMockCards()[0]
  const original = first.weibo.product
  const alternate = replay ? '进口咖啡豆' : '测试咖啡豆'
  const second = replay
    ? (await local('.checks/cards2.json')).cards[0]
    : JSON.parse(JSON.stringify(first).replaceAll(original, alternate))
  const catalog = replay
    ? await local('adp/private/catalog.json')
    : [original, alternate].map((label, i) => ({
        id: 'P00' + i,
        name: label,
        label,
        category: '食品',
        price: '88.00',
        detail: '测试商品',
        returns: '0.02',
        margin: '0.1',
      }))
  const submitted = []
  await page.route('**/api/config', (r) =>
    r.fulfill({ json: { ok: true, adp: true, catalog, coze: true, mini: true } }),
  )
  await page.route('**/api/adp/**', (r) => {
    const path = new URL(r.request().url()).pathname
    if (path.endsWith('/news'))
      return r.fulfill({
        json: {
          ok: true,
          providers: ['新浪新闻'],
          failed: [],
          terms: ['咖啡'],
          at: Date.now(),
          stories: [{ title: first.newsTitle, source: '新浪新闻', url: 'https://example.com/news' }],
        },
      })
    if (path.endsWith('/run')) {
      submitted.push(r.request().postDataJSON())
      return r.fulfill({ json: { ok: true, executeId: 'wfr-test-' + submitted.length } })
    }
    if (path.endsWith('/status'))
      return r.fulfill({
        json: { ok: true, status: 'success', cards: [submitted.length === 1 ? first : second] },
      })
    return r.abort()
  })
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await node('.desk-entry').first().waitFor()
  await page.getByText('腾讯 ADP 工作流', { exact: true }).waitFor()
  await snap('adp-home')
  await button('抓取热点').click()
  await button('补充摘要').click()
  await page.getByLabel('新闻摘要').fill('手冲体验课')
  const picker = page.getByLabel('指定商品')
  assert.equal(await picker.locator('option').count(), catalog.length + 1)
  await picker.selectOption(original)
  await snap('adp-manual')
  await button('运行工作流').click()
  await node('.status-line.done').waitFor({ timeout: 12000 })
  assert.equal(submitted[0].url, 'https://example.com/news')
  assert.equal(submitted[0].product, original)
  await node('.desk-detail .next').click()
  await snap('adp-recommend')
  await node('.recommend .primary').click()
  assert.equal(await node('.candidates button').count(), catalog.length)
  await snap('adp-products')
  await node('.bind .primary').click()
  await node('textarea').fill('保留我的原稿')
  await button('更换商品').click()
  await node('.candidates button').filter({ hasText: alternate }).first().click()
  await node('.bind .primary').click()
  assert.equal(await node('textarea').inputValue(), '')
  await button('按此商品生成文案').click()
  await button('重新生成文案').waitFor({ timeout: 12000 })
  assert.equal(submitted[1].product, alternate)
  assert.equal(submitted[1].brief, '手冲体验课')
  assert.equal(await node('textarea').inputValue(), second.weibo.copy)
  await button('一键复制').click()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), second.weibo.copy)
  assert.match(await node('.facts').innerText(), /退货率 [\d.]+%/)
  await snap('adp-write')
  await node('.editor .desk-end .primary').click()
  assert(await button('审核通过').isDisabled())
  for (const box of await node('.checklist input').all()) await box.check()
  await button('审核通过').click()
  await button('一键发送').click()
  await node('.success').waitFor()
  assert(
    await page.evaluate(() => localStorage.getItem('hotworkbench.desk.v1').includes('保留我的原稿')),
  )
  assert.equal(submitted.length, 2)
  assert.deepEqual(errors, [])
  console.log('ADP news, catalog, rewrite, prior drafts, approval and simulated sending passed')
} catch (error) {
  if (page) await page.screenshot({ path: '.checks/desk-error.png', fullPage: true })
  console.log(calls.map((x) => x.path))
  throw error
} finally {
  await browser?.close()
  server.kill()
  upstream.closeAllConnections()
  upstream.close()
}
