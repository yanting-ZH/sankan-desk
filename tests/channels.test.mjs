import test from 'node:test'
import assert from 'node:assert/strict'
import { builtIn, demo, names } from '../src/lib/ops.ts'
import { evaluate, check } from '../src/lib/quality.ts'
import { generator } from '../src/lib/inference.ts'
for (const k of ['xiaohongshu', 'video'])
  test(names[k] + '发布包可评审、可返工、可检查虚构价格', async () => {
    const c = structuredClone(builtIn)
    c.rules.review = true
    const m = demo()
    const out = await evaluate(c, m, '真诚自然', generator(c), '', k)
    assert.deepEqual(out.audit.bad, [])
    assert.equal(out.calls, 2)
    assert.equal(out.score, 90)
    const bad = out.text.replace('示例咖啡豆', '示例咖啡豆最低9.9元')
    assert.equal(check(bad, m, c, k).hard, 2)
    let requests = 0
    const repaired = await evaluate(
      c,
      m,
      '真诚自然',
      async (input, low) => {
        assert.ok(low)
        assert.ok(input.system.includes(names[k]))
        requests++
        return {
          text: requests === 1 ? out.text : '{"scores":[4,4,4,4],"comment":"通过"}',
          tokens: 50,
          model: 'mock',
        }
      },
      bad,
      k,
    )
    assert.equal(repaired.text, out.text)
    assert.equal(repaired.rounds.length, 1)
    assert.equal(repaired.tokens, 100)
    if (k === 'video')
      assert.ok(
        check(out.text.replace('3-6秒', '4-6秒'), m, c, k).bad.some((x) => x.name === '分镜脚本'),
      )
  })
