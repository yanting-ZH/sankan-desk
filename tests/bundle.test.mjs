import test from 'node:test'
import assert from 'node:assert/strict'
import { common, resolveGoods, validateGroup } from '../src/lib/bundle.ts'
import { demo, seed, builtIn, keys, render } from '../src/lib/ops.ts'
import { check } from '../src/lib/quality.ts'
const cup = { ...seed, id: 'B', name: '马克杯', price: '30' }
const m = { ...demo(), extras: [cup] }
test('组合取共同渠道并排除停用商品', () => {
  const plan = {
    sku: seed.id,
    extras: ['B'],
    matches: [
      { id: seed.id, channels: keys },
      { id: 'B', channels: ['video'] },
    ],
  }
  assert.deepEqual(common(plan), ['video'])
  assert.deepEqual(resolveGoods(plan, [seed, { ...cup, active: false }]), [seed])
  assert.ok(validateGroup([seed, seed]))
})
test('组合共用单稿，渲染全部商品，校验漏写和错价', () => {
  const raw = render(builtIn, m, '互动', 'weibo')
  assert.match(raw.user, /主推品「示例咖啡豆」/)
  assert.match(raw.user, /搭配品「马克杯」/)
  assert.equal(check('示例咖啡豆89元。马克杯30元。', m, builtIn).hard, 0)
  assert.equal(check('示例咖啡豆30元。马克杯89元。', m, builtIn).hard, 1)
  assert.ok(check('示例咖啡豆 #马克杯#', m, builtIn).bad.some((x) => x.name === '商品'))
})
