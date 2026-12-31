import { freshStories, type Story, type Product, type Platform } from './catalog.ts'

export const styles = ['种草推荐', '轻松幽默', '实用分享'] as const
export type Options = { style: (typeof styles)[number]; price: boolean; emoji: boolean; topic: boolean }
export const defaults: Options = { style: styles[0], price: true, emoji: true, topic: true }
export type CopyInput = { story: Story; product: Product; options: Options; round: number }
export type Draft = {
  versions: string[]
  active: number
  approved: boolean
  sent?: number
  updated: number
  options: Options
  round: number
}
export type Capture = {
  ids: number[]
  fetched: Record<number, number>
  last: number
  round: number
  start: number
}
export interface MarketingService {
  capture(current: Capture, sources: Platform[]): Promise<Capture>
  recommend(story: Story, catalog: Product[]): { product: Product; score: number }[]
  generate(input: CopyInput): Promise<string[]>
  review(text: string): string[]
  publish(input: { story: Story; product: Product; text: string }): Promise<number>
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const copyIdeas = [
  [
    '周末想换个地方发呆，干脆把客厅搬到湖边吧！',
    '一到周五就开始惦记草地、湖水和风。',
    '你露营时最舍不得精简的是哪件装备？',
    '⛺',
  ],
  [
    '看完大家冲线的样子，我也想系好鞋带出发了！',
    '把闹钟调早半小时，去跑一段喜欢的路吧。',
    '你最近一次跑步是几公里？',
    '🏃',
  ],
  [
    '手机拍照又有新玩法，连楼下的小巷都值得重拍一遍。',
    '最近迷上了用镜头记录通勤路上的光影。',
    '你相册里最多的是风景还是人像？',
    '📸',
  ],
  [
    '冰块加满，橙汁打底，再沿杯壁倒入咖啡，今天的快乐有了！',
    '把咖啡店搬回家，早上也能多睡十分钟。',
    '你爱清爽果咖还是浓郁拿铁？',
    '🍊',
  ],
  [
    '下班一开门，小猫就跑过来蹭蹭，今天又被治愈了。',
    '猫咪打个哈欠的工夫，我又给它添了件新东西。',
    '快来评论区晒一张你家的小可爱吧！',
    '🐱',
  ],
  [
    '想去吹海风的心，已经比人先到海边了！',
    '留半天空白给海边的小路，慢慢走到日落。',
    '你的下一站旅行目的地是哪儿？',
    '🌊',
  ],
  [
    '阳光正好，出门前也别漏掉遮阳这一步。',
    '一套清爽的出门搭配，能让通勤心情都变好。',
    '你出门最常带的防晒单品是哪件？',
    '☀️',
  ],
  [
    '球场上的欢呼声隔着屏幕都能听见！',
    '看完这轮比赛，又想约上朋友去球场了。',
    '你更喜欢在场边加油还是亲自上场？',
    '⚽',
  ],
  [
    '春天坐上了列车，车窗外每一帧都是明信片。',
    '想趁花期还在，买张车票去追一场花海。',
    '你私藏的赏花地点在哪里？',
    '🌸',
  ],
  [
    '给通勤路配一首喜欢的歌，连等车都轻快起来。',
    '出门前整理了一下包，才发现每天都带着它。',
    '最近单曲循环的是哪一首？',
    '🎧',
  ],
  [
    '周末一起骑车吧，目的地就定在下一片树荫。',
    '约几个朋友沿着绿道骑行，路上的风刚刚好。',
    '你最想骑哪条路线？',
    '🚲',
  ],
]
function compose({ story: s, product: p, options: o, round }: CopyInput) {
  const [lead, alt, question, icon] = copyIdeas[s.image]
  const topic = o.topic ? '#' + s.tags[0] + '# ' : ''
  const end = o.topic ? ' #' + s.tags[1] + '#' : ''
  const price = o.price ? '（¥' + p.price + '）' : ''
  const mark = o.emoji ? icon + ' ' : ''
  const tip = o.emoji ? '👇 ' : ''
  const name = p.name + price
  const hook = round % 2 ? lead : alt
  const casual = [
    hook + '\n\n最近很喜欢这款' + name + '，' + p.benefit + '。',
    (round % 2 ? alt : lead) +
      '\n\n这次想安利的是' +
      name +
      '。看中它的' +
      p.features[0] +
      '，用下来最喜欢的一点是，' +
      p.benefit +
      '。',
    '聊到「' +
      s.tags[0] +
      '」，我第一个想分享的就是' +
      name +
      '！\n\n' +
      hook +
      p.benefit +
      '，用起来刚刚好。',
  ]
  const fun = [
    '本来只想围观一下，结果购物车又多了一件东西。' +
      hook +
      '\n\n就是这款' +
      name +
      '！' +
      p.benefit +
      '，很难不心动。',
    '嘴上说着随便看看，手已经把' +
      name +
      '加进收藏了！\n\n' +
      hook +
      '它' +
      p.benefit +
      '，这波算是被种草了。',
    hook +
      '\n\n朋友问我最近在研究什么，我说在研究「' +
      s.tags[0] +
      '」，其实是在看' +
      name +
      '。' +
      p.benefit +
      '，谁懂啊！',
  ]
  const guide = [
    hook +
      '\n\n我的挑选关键词是「' +
      p.features.join('」和「') +
      '」。比如' +
      name +
      '，' +
      p.benefit +
      '。',
    '最近很多人聊起' +
      s.tags[0] +
      '，分享一下我的选择思路。\n\n拿' +
      name +
      '举例，我先看' +
      p.features[0] +
      '，再看' +
      p.features[1] +
      '。实际用起来，' +
      p.benefit +
      '。',
    '关于' +
      s.tags[0] +
      '，这份小清单可以先收藏。\n\n推荐单品：' +
      name +
      '\n关注细节：' +
      p.features.join('、') +
      '\n使用体验：' +
      p.benefit +
      '。',
  ]
  const variant = o.style === styles[0] ? casual : o.style === styles[1] ? fun : guide
  return variant.map(
    (_, i) => topic + mark + variant[(round - 1 + i) % 3] + '\n\n' + tip + question + end,
  )
}

export const maxLength = 500
export const marketing: MarketingService = {
  async capture(current, sources) {
    await sleep(950)
    const pool = freshStories.filter((s) => sources.includes(s.source))
    const { ids, fetched, round } = current
    const next = pool.find((s) => !ids.includes(s.id)) ?? pool[round % pool.length]
    if (!next) throw new Error('请至少选择一个平台')
    const last = Date.now()
    return {
      ...current,
      ids: [next.id, ...ids.filter((id) => id !== next.id)],
      fetched: { ...fetched, [next.id]: last },
      round: round + 1,
      last,
    }
  },
  recommend(s, catalog) {
    return s.picks.map((id, i) => ({
      product: catalog.find((p) => p.id === id)!,
      score: [98, 95, 92, 89][i],
    }))
  },
  async generate(input) {
    await sleep(1500)
    return compose(input)
  },
  review(text) {
    const warnings = []
    if (!text.trim()) warnings.push('文案内容不能为空')
    if (text.length > maxLength) warnings.push('文案长度超出限制')
    const words = text.match(
      /全网最低(?:价)?|百分百|100%保证|国家级|绝对有效|零风险|世界第一|最强|第一品牌|包治百病|必买神器/g,
    )
    if (words) warnings.push('请修改夸张或绝对化用语「' + [...new Set(words)].join('、') + '」')
    if (/(?:^|\D)1[3-9]\d{9}(?!\d)/.test(text)) warnings.push('请移除疑似个人手机号码')
    return warnings
  },
  async publish(input) {
    if (this.review(input.text).length) throw new Error('请先修改文案')
    await sleep(850)
    return Date.now()
  },
}
export function draftKey(story: Story, product: Product) {
  return story.id + '-' + product.id
}
export function editDraft(d: Draft, value: string): Draft {
  return {
    ...d,
    versions: d.versions.map((v, i) => (i === d.active ? value : v)),
    approved: false,
    sent: undefined,
    updated: Date.now(),
  }
}
