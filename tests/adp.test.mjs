import { test } from 'node:test'
import assert from 'node:assert/strict'
import { completeResult, headlines, isAdpFile, recall } from '../src/lib/adp-data.ts'
import { getMockCards } from '../src/lib/mock-content.ts'
import { entryFrom, restore, sourceName } from '../src/desk/model.ts'
test('News capture canonicalizes Sohu URLs, filters, de-duplicates and limits results', () => {
  const html = Array.from(
    { length: 9 },
    (_, i) => '<a href="//www.sohu.com/a/' + i + '_223?x=42">周末市集活动第' + i + '站</a>',
  ).join('')
  const data = headlines(html + html)
  assert.equal(data.length, 5)
  assert.equal(data[0].url, 'https://www.sohu.com/a/0_223')
  assert.equal(headlines(html + html, '第3站').length, 1)
  assert.deepEqual(headlines(html, '冲泡'), [])
  assert.deepEqual(headlines('<a href="https://x.test/a/1_2">不可信的新闻来源</a>'), [])
})
test('Knowledge chunk order cannot override relevance, duplicate names stay distinct', () => {
  const list = ['杯子', '手冲壶', '手冲壶', '手冲咖啡'].map((name, i) => ({
    id: 'P00' + i,
    name,
    detail: '',
    category: '',
    returns: String(5 - i),
    margin: '0',
  }))
  const chunks = [{ docId: 'd', content: list.map((p) => '##  ' + p.id + ' ' + p.name).join('\n') }]
  assert.deepEqual(recall('手冲壶', chunks, list, 'd'), ['P002', 'P001', 'P003'])
  assert.deepEqual(recall('手冲壶', chunks, list, 'other'), [])
  assert.deepEqual(recall('气温回升', chunks, list, 'd'), [])
})
test('ADP full-text links are HTTPS only and restricted to Tencent workflow files', () => {
  const host = 'lke-workflow-1234.cos.ap-guangzhou.myqcloud.com'
  assert(isAdpFile('https://' + host + '/result'))
  for (const address of [
    'http://' + host + '/a',
    'https://' + host + '.example.org',
    'https://foo@' + host,
    'file:///tmp/item',
    'https://localhost',
    'not a url',
  ])
    assert(!isAdpFile(address))
})
test('ADP requires a complete answer and accepts skipped cards', () => {
  const [card] = getMockCards()
  assert.equal(completeResult(JSON.stringify({ Answer: card.raw })).cards.length, 1)
  assert.equal(completeResult(JSON.stringify({ Answer: card.raw }).slice(0, 1000) + '...'), undefined)
  const skipped = card.raw.replace(
    /(----- (?:微博|小红书|短视频)发布包 -----)[\s\S]*?(?=----- )/g,
    '$1\n推荐决策：不推荐：敏感新闻\n推荐商品：无\n\n',
  )
  const result = completeResult(skipped)
  assert.equal(result.cards[0].weibo.decision.status, 'skipped')
  assert(!result.cards[0].video.hasContent)
})
test('ADP entries and restored jobs keep provider and do not collide with older records', () => {
  const [card] = getMockCards()
  const fresh = entryFrom(card, 'coffee', 'x', 1, false, 'adp', '摘要')
  const old = entryFrom(card, 'coffee', 'x', 1)
  assert.notEqual(fresh.uid, old.uid)
  assert.equal(sourceName(fresh), '腾讯 ADP')
  assert.equal(sourceName({ ...old, provider: undefined }), 'Coze')
  const data = restore(
    JSON.stringify({
      entries: [fresh, old],
      job: { provider: 'adp', id: 'wfr-demo', status: 'polling' },
    }),
  )
  assert.equal(data.job.status, 'paused')
  assert.equal(data.job.provider, 'adp')
  assert.equal(data.entries[0].brief, '摘要')
})
