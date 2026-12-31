import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stories, products, initialIds, platforms } from '../src/catalog.ts'
import { marketing, editDraft, defaults } from '../src/services.ts'

test('Each news item has four unique recommendations, a picture and a relevant default copy', async () => {
  assert.equal(initialIds.length, 24)
  await Promise.all(
    stories.map(async (story) => {
      const list = marketing.recommend(story, products)
      assert.equal(new Set(list.map((item) => item.product.id)).size, 4)
      assert(list.every((value, i) => i === 0 || value.score < list[i - 1].score))
      const product = list[0].product
      const variants = await marketing.generate({ story, product, options: defaults, round: 1 })
      assert.equal(new Set(variants).size, 3)
      for (const v of variants) {
        assert(v.includes('#' + story.tags[0] + '#'))
        assert(v.includes(product.name))
        assert(v.includes('¥' + product.price))
        assert.match(v, /\p{Extended_Pictographic}/u)
        assert.deepEqual(marketing.review(v), [])
      }
    }),
  )
})

test('Editing an approved version leaves other versions intact and requires review again', () => {
  const draft = { versions: ['a', 'b', 'c'], active: 1, approved: true, sent: 1 }
  const changed = editDraft(draft, 'replacement')
  assert.deepEqual(changed.versions, ['a', 'replacement', 'c'])
  assert.equal(changed.approved, false)
  assert.equal(changed.sent, undefined)
  assert.deepEqual(draft.versions, ['a', 'b', 'c'])
})
test('Local review checks blank, overlong, exaggerated or private text', () => {
  for (const text of ['   ', 'x'.repeat(501), '全网最低价', '联系 13000000000'])
    assert(marketing.review(text).length)
})
test('Capture only adds selected sources and preserves the existing event IDs', async () => {
  const input = { ids: initialIds, start: 0, last: 0, fetched: {}, round: 0 }
  await Promise.all(
    platforms.map(async (source) => {
      const result = await marketing.capture(input, [source])
      assert.equal(stories[result.ids[0]].source, source)
      assert.deepEqual(result.ids.slice(1), initialIds)
      assert.equal(new Set(result.ids).size, initialIds.length + 1)
    }),
  )
})
