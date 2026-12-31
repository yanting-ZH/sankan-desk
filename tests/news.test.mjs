import { test } from 'node:test'
import assert from 'node:assert/strict'
import { productTerms, keywordTerms, rankNews } from '../src/lib/news.ts'
import {
  sinaResults,
  chinaResults,
  yuanbaoResults,
  sources,
  baiduBoard,
  toutiaoBoard,
  qqBoard,
} from '../src/lib/news-sources.ts'
const now = Date.parse('2026-12-30T05:00:00Z')
const base = {
  source: '新浪新闻',
  title: '今日咖啡节',
  published: now - 3600000,
  url: 'https://example.org/a',
}
test('Title first, rolling time range, normalized duplicates and sensitive news', () => {
  const feed = rankNews(
    [
      { ...base, title: '新展览', brief: '咖啡', url: 'https://example.org/b' },
      base,
      { ...base, title: '今日咖啡节！', source: '元宝搜索' },
      { ...base, published: now - 25 * 3600000, title: '咖啡旧闻', url: 'https://old.example.org/' },
      { ...base, title: '咖啡店发生火灾', url: 'https://example.org/c' },
    ],
    ['咖啡'],
    [],
    1,
    now,
  )
  assert.equal(feed.length, 3)
  assert.deepEqual(feed[0].providers, ['新浪新闻', '元宝搜索'])
  assert.equal(feed[2].suitability, '谨慎跳过')
})
test('Product search broadens queries without business metrics or color false positives', () => {
  const terms = productTerms({ name: '网红燕麦片', category: '食品' })
  assert.deepEqual(terms, ['燕麦', '早餐', '全谷物'])
  assert.equal(rankNews([{ ...base, title: '燕麦色毛衣' }], terms, [], 7, now).length, 0)
  assert.deepEqual(keywordTerms('咖啡豆'), ['咖啡豆', '咖啡'])
  assert.equal(sources(terms, 7).length, 7)
  assert.throws(() => yuanbaoResults('{"Response":{"Error":{"Code":"ResourceNotFound"}}}'), /尚未开通/)
})
test('Yuanbao authorized once per explicit request with structured page parsing', () => {
  const providers = sources(['咖啡', '咖啡豆'], 7, 'test-only')
  assert.equal(providers.filter((s) => s.init).length, 1)
  assert.equal(providers[0].init.headers.Authorization, 'Bearer test-only')
  const rows = yuanbaoResults(
    JSON.stringify({
      Response: { Pages: ['bad', JSON.stringify({ ...base, date: '2026/12/30 12:00:00' })] },
    }),
  )
  assert.equal(rows[0].published, base.published)
  assert.throws(() => yuanbaoResults('{"Response":{"Error":{"Code":"UnauthorizedOperation"}}}'))
})
test('Public search adapters strip markup and reject non-web addresses', () => {
  const row = { ...base, title: '新<font>咖啡</font>上市', dataTime: '2026-12-30 12:00:00' }
  const data = sinaResults(
    JSON.stringify({ code: 0, data: { list: [row, { ...row, url: 'javascript:bad' }] } }),
  )
  assert.equal(data.length, 1)
  assert.equal(data[0].title, '新咖啡上市')
  assert.equal(
    chinaResults(
      'var docArr = ' +
        JSON.stringify([{ ...row, content_without_tag: '<em>咖</em><em>啡</em>' }]) +
        ';',
    )[0].brief,
    '咖啡',
  )
})
test('Board formats retain distinct provenance', () => {
  assert.equal(
    baiduBoard('<!--s-data:{"data":{"cards":[{"content":[{"word":"咖啡节"}]}]}}-->')[0].rank,
    1,
  )
  assert.equal(
    toutiaoBoard(JSON.stringify({ data: [{ Title: base.title, Url: base.url }] }))[0].source,
    '今日头条',
  )
  assert.equal(
    qqBoard(
      '<script type="application/ld+json">' +
        JSON.stringify({ mainEntity: { itemListElement: [{ name: base.title, url: base.url }] } }) +
        '</script>',
    )[0].source,
    '腾讯新闻',
  )
})
