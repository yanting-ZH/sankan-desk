import { materialGoods, missingGoods } from './bundle.ts'
import { parseContentCard } from './workflow-output.ts'
import { names, decode, render, type Material, type Config, type Key } from './ops.ts'
export type Input = { system: string; user: string }
export type Output = { text: string; model: string; tokens: number }
export type Generate = (input: Input, low?: boolean) => Promise<Output>
const cardTags = (s: string) => s.match(/话题标签[：:]\s*([^\n]+)/)?.[1]?.trim() || ''
const list = (s: string) => s.match(/#[^#\n]+#/g) || []
const money = (s: string) =>
  Array.from(
    s.matchAll(
      /(?:[¥￥]\s*|(?:售价|价格|到手价|仅售|原价|人民币)\s*[为是：:]?\s*)(\d+(?:,\d{3})*(?:\.\d+)?)\s*(万)?|(\d+(?:,\d{3})*(?:\.\d+)?)\s*(元|块|万元|RMB|CNY)/gi,
    ),
    (x) => Number((x[1] || x[3]).replaceAll(',', '')) * (x[2] || x[4]?.startsWith('万') ? 10000 : 1),
  )
export function check(text: string, m: Material, c: Config, key: Key = 'weibo') {
  const t = text.trim(),
    r = c.rules,
    p = m.product
  const n = Array.from(t).length,
    emoji = t.match(/\p{Extended_Pictographic}/gu)?.length || 0
  const words = [...new Set(r.ban.split(/[\s、，,]+/).filter((w) => w && t.includes(w)))]
  const goods = materialGoods(m)
  const amounts = (x: typeof p) => [
    +x.price,
    ...(x.original && /{{\s*original\s*}}/.test(c.item) ? [+x.original] : []),
  ]
  const allowed = goods.flatMap(amounts)
  const fake = money(t).filter((v) => !allowed.includes(v))
  if (goods.length > 1) {
    const plain = t.replace(/#[^#\n]+#/g, '')
    for (const line of plain.split(/[。；！？\n]/)) {
      const named = goods.filter((x) => line.includes(x.name))
      if (named.length === 1)
        fake.push(...money(line).filter((v) => allowed.includes(v) && !amounts(named[0]).includes(v)))
    }
  }
  const issues: {
    name: string
    reason: string
    hard: boolean
    fix: boolean
    weight: number
    ok: boolean
  }[] = []
  function rule(name: string, ok: boolean, reason: string, weight: number, fix = true) {
    issues.push({ name, reason: ok ? '通过' : reason, weight, ok, hard: weight >= 25, fix })
  }
  let body = t
  if (key === 'weibo') {
    rule('字数', n >= r.min && n <= r.max, n + ' 字，应为 ' + r.min + '–' + r.max + ' 字', 10)
    rule(
      '话题',
      list(m.tags).every((x) => t.includes(x)) && list(t).length > 0 && list(t).length <= r.tags,
      '需包含 ' + m.tags + '，最多 ' + r.tags + ' 个',
      10,
    )
    rule('表情', emoji >= 1 && emoji <= r.emoji, '应含 1–' + r.emoji + ' 个 Emoji', 5)
  } else {
    const card = parseContentCard('----- ' + names[key] + '发布包 -----\n' + t)
    const note = card.xiaohongshu,
      video = card.video
    if (key === 'xiaohongshu') {
      body = note.body
      rule('笔记标题', note.titles.length >= 3 && !!note.coverCopy, '补齐三个备选标题及封面文案', 10)
      rule('笔记正文', !!body && body.length <= 1000, '需要 1 至 1000 字正文', 10)
      rule('配图建议', note.imageSuggestions.length >= 4, '需要至少四条编号配图建议', 10)
      rule('互动', !!note.commentGuide, '补齐评论区引导', 5)
    } else {
      body = video.publishCopy
      rule('视频开场', !!video.titles.length && !!video.hook, '补齐视频标题与开场钩子', 10)
      const shots = video.shots
      rule(
        '分镜脚本',
        shots.length === 4 &&
          shots.every(
            (s, i) =>
              s.visual &&
              s.voiceover &&
              s.subtitle &&
              s.material &&
              s.endSeconds > s.startSeconds &&
              s.startSeconds === (i ? shots[i - 1].endSeconds : 0),
          ),
        '需四个连续分镜，从 0 秒开始，填齐画面、口播、字幕和素材要求',
        10,
      )
      rule('完整口播稿', !!video.fullScript && !!body, '同时提供完整口播稿和发布文案', 10)
      rule('视频定位', !!video.positioning && !!video.suggestedDuration, '补齐视频定位和建议时长', 5)
    }
  }
  rule('风险词', !words.length, '命中 ' + words.join('、'), 25)
  rule(
    '金额',
    !fake.length,
    '未授权或错配 ' +
      fake.join('、') +
      ' 元，可用金额 ' +
      goods.map((x) => x.name + ' ' + amounts(x).join('/') + ' 元').join('、'),
    25,
  )
  if (key === 'weibo')
    rule(
      '互动',
      /[?？]|留言|评论|分享|告诉我/.test(t.replace(/#[^#]+#/g, '').slice(-26)),
      '结尾需要引导互动',
      10,
    )
  if (key === 'weibo') rule('排版', !/\*\*|###|\x60|<\/?\w+>|\{\{/.test(t), '需去掉排版标记', 5)
  else
    rule(
      '话题',
      !!cardTags(t) && list(m.tags).every((x) => cardTags(t).includes(x)),
      '话题标签字段须包含 ' + m.tags,
      5,
    )
  const missing = goods.length > 1 ? missingGoods(body, m) : body.includes(p.name) ? [] : [p.name]
  rule('商品', !missing.length, '未出现商品全名 ' + missing.join('、'), 10, false)
  const bad = issues.filter((x) => !x.ok)
  return {
    issues,
    bad,
    words,
    fake,
    hard: bad.filter((x) => x.hard).length,
    score: 100 - bad.reduce((a, x) => a + x.weight, 0),
  }
}
export type Audit = ReturnType<typeof check>
export function judge(text: string) {
  const data = decode(text)
  if (
    !Array.isArray(data.scores) ||
    data.scores.length !== 4 ||
    !data.scores.every((n: number) => Number.isInteger(n) && n >= 1 && n <= 5) ||
    typeof data.comment !== 'string'
  )
    throw Error('评审格式错误')
  return {
    scores: data.scores as number[],
    comment: data.comment as string,
    score: data.scores.reduce((a: number, b: number) => a + b, 0) * 5,
  }
}
export const improve = (old: Audit, fresh: Audit) =>
  fresh.hard < old.hard || (fresh.hard === old.hard && fresh.score > old.score)
export async function evaluate(
  c: Config,
  m: Material,
  style: string,
  send: Generate,
  initial = '',
  key: Key = 'weibo',
) {
  const input = render(c, m, style, key),
    start = Date.now()
  let tokens = 0,
    calls = 0,
    model = '',
    error = ''
  async function run(i: Input, low = false) {
    calls++
    const result = await send(i, low)
    tokens += result.tokens
    model = result.model
    return result.text.trim()
  }
  let text = initial || (await run(input))
  const original = text
  let audit = check(text, m, c, key)
  const rounds: { text: string; score: number; accepted: boolean; fixed: string[]; left: string[] }[] =
    []
  for (let i = 0; c.rules.auto && i < c.rules.rounds; i++) {
    const problems = audit.bad.filter((x) => x.fix)
    if (!problems.length) break
    try {
      const fresh = await run(
        {
          system:
            input.system +
            '\n' +
            (key === 'weibo'
              ? c.fix
              : c.fix.replaceAll('微博正文', names[key] + '完整发布包').replaceAll('微博', names[key]) +
                '。保留全部字段和编号，返回完整发布包。'),
          user:
            input.user +
            '\n原稿 ' +
            text +
            '\n问题 ' +
            problems.map((x) => x.name + ' ' + x.reason).join('，'),
        },
        true,
      )
      const next = check(fresh, m, c, key)
      const accepted = !!fresh && improve(audit, next)
      rounds.push({
        text: fresh,
        accepted,
        score: next.score,
        fixed: audit.bad.filter((x) => !next.bad.some((y) => x.name === y.name)).map((x) => x.name),
        left: next.bad.map((x) => x.name),
      })
      if (accepted) {
        text = fresh
        audit = next
      } else break
    } catch (e) {
      error = '返工失败，保留原文。' + (e as Error).message
      break
    }
  }
  let review: ReturnType<typeof judge> | undefined
  if (c.rules.review) {
    try {
      review = judge(
        await run(
          {
            system:
              c.judge.replaceAll('微博', names[key]) +
              ' 只输出 JSON {"scores":[1,2,3,4],"comment":"点评"}',
            user: input.user + '\n待评正文 ' + text,
          },
          true,
        ),
      )
    } catch {
      error += ' 评审失败，暂列机器分。'
    }
  }
  const score = review
    ? Math.round((audit.score * c.rules.weight + review.score * (100 - c.rules.weight)) / 100)
    : audit.score
  return {
    original,
    text,
    score,
    audit,
    review,
    rounds,
    tokens,
    calls,
    model,
    error,
    ms: Date.now() - start,
    passed: !audit.hard && score >= c.rules.pass && (!c.rules.review || !!review),
  }
}
export type Report = Awaited<ReturnType<typeof evaluate>>
export function summary(rows: Report[]) {
  const sum = (fn: (r: Report) => number) => rows.reduce((a, r) => a + fn(r), 0)
  const avg = (v: number, n = rows.length) => (n ? Math.round((v / n) * 10) / 10 : 0)
  return {
    总分: avg(sum((r) => r.score)),
    机器通过率: avg(sum((r) => (r.audit.bad.length ? 0 : 100))),
    评审均分: avg(
      sum((r) => (r.review?.score || 0) / 20),
      rows.filter((r) => r.review).length,
    ),
    风险词: sum((r) => r.audit.words.length),
    虚构价格: sum((r) => r.audit.fake.length),
    Tokens: sum((r) => r.tokens),
    调用次数: sum((r) => r.calls),
  }
}
