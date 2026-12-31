import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { builtIn as c, demo, render, seed, validate, candidates } from '../src/lib/ops.ts'
import { check, judge, evaluate, summary } from '../src/lib/quality.ts'
import { csv, imported } from '../src/lib/catalog.ts'
import { subscription, feed } from '../src/lib/subscriptions.ts'
import { parseContentCard } from '../src/lib/workflow-output.ts'
const m = demo()
test('嵌套模板、未知变量与候选商品', () => {
  const out = render({ ...c, template: '{{products}} {{missing}} {{tone}}' }, m, '', 'weibo')
  assert.ok(
    out.user.includes(seed.name) && out.user.includes('{{missing}}') && out.user.includes(m.tone),
  )
  assert.equal(
    candidates(
      [...Array.from({ length: 15 }, (_, i) => ({ ...seed, name: '无关', id: String(i) })), seed],
      { title: seed.name },
    )[0].id,
    seed.id,
  )
  assert.throws(() => validate({ ...c, styles: [] }))
  assert.throws(() => validate({ ...c, catalog: [] }))
})
test('商品表引号、逗号、换行、非法价格、JSON 回读', () => {
  const p = { ...seed, detail: '有,逗号、"双引号"、换\n行', original: '100' }
  assert.deepEqual(imported(csv([p]), false, []).valid, [p])
  assert.deepEqual(imported(JSON.stringify([p]), true, []).valid, [p])
  assert.match(imported(csv([{ ...p, price: '-5' }]), false, []).errors[0], /第 2 行.*售价/)
})
test('微博单渠道解析，无其它渠道内容', () => {
  const card = parseContentCard(
    '新闻标题：新闻\n----- 微博发布包 -----\n推荐决策：推荐\n推荐商品：豆子\n微博文案：喝咖啡吗？\n----- 统一审核清单 -----\n1. 核查',
  )
  assert.equal(card.weibo.copy, '喝咖啡吗？')
  assert.equal(card.weibo.product, '豆子')
  assert.equal(card.weibo.decision.status, 'recommended')
  assert.equal(card.video.hasContent, false)
})
test('机器校验、结构化评审、拒绝改差与评审容错', async () => {
  const good = '#周末生活# ☕ 示例咖啡豆' + '认真选豆，'.repeat(15) + '你怎么看？'
  const bad = '最佳全网最低 9.9元，¥89.00，价格100元。' + '太长了'.repeat(60)
  assert.equal(check(good, m, c).score, 100)
  const v = check(bad, m, c)
  assert.equal(v.hard, 2)
  assert.deepEqual(v.fake, [9.9, 100])
  assert.ok(v.bad.some((x) => x.name === '字数'))
  assert.equal(judge('说明~~~json {"scores":[4,4,4,4],"comment":"好"}~~~').score, 80)
  const run = async (initial, reply) =>
    evaluate(
      { ...c, rules: { ...c.rules, review: true } },
      m,
      '',
      async (input) => ({
        text: input.system.includes('"scores"') ? '无效' : reply,
        model: 'test',
        tokens: 1,
      }),
      initial,
    )
  const result = await run(bad, good)
  assert.equal(result.text, good)
  assert.equal(result.passed, false)
  assert.match(result.error, /评审失败/)
  assert.equal(summary([result]).Tokens, 2)
  const previous = good.slice(0, -6)
  assert.equal((await run(previous, bad)).text, previous)
})
test('RSS、Atom 与内网地址拦截', async () => {
  assert.equal(
    feed('<item><title><![CDATA[测试]]></title><link>https://example.org</link></item>', '测试')[0]
      .title,
    '测试',
  )
  assert.equal(
    feed('<entry><title>标题</title><link href="https://example.com"/></entry>', '测试').length,
    1,
  )
  await assert.rejects(subscription('http://127.0.0.1/test', '测试'), /公网/)
})
test('隔离目录验证配置备份、补齐和冲突保护', async () => {
  const root = await mkdtemp(join(tmpdir(), 'desk-ops-')),
    cwd = process.cwd()
  try {
    process.chdir(root)
    await mkdir('adp/private', { recursive: true })
    await writeFile('adp/private/catalog.json', JSON.stringify([seed]))
    const { settings, version, persist } = await import('../src/lib/settings.ts?test')
    const old = await settings()
    await persist(c, version(old))
    assert.deepEqual(JSON.parse(await readFile('adp/private/settings.json.bak', 'utf8')), old)
    await assert.rejects(persist(c, version(old)), /更新/)
    await writeFile('adp/private/settings.json', '{"model":{"mode":"mock"}}')
    assert.deepEqual(await settings(), c)
  } finally {
    process.chdir(cwd)
  }
})
