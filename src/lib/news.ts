import type { Product, Story } from './adp-data.ts'

export type NewsMode = 'hot' | 'keyword' | 'product'
export type NewsItem = Story & {
  source: string
  publisher?: string
  published?: number
  rank?: number
  providers?: string[]
  tags?: string[]
  match?: string
  suitability?: string
  reason?: string
}
export type Feed = {
  searchWarning?: string
  stories: NewsItem[]
  terms: string[]
  providers: string[]
  failed: string[]
  at: number
  stale?: string[]
}
export const groups = ['消费', '生活', '美食', '科技', '文旅', '体育', '财经'] as const
const categories: Record<(typeof groups)[number], RegExp> = {
  消费: /零售|消费|促销|购物|价格|电商|品牌|经济|商场|市集|元旦|春节|跨年|上新|新品|打折/,
  生活: /居家|装修|通勤|教育|家长|家庭|天气|健康|上班|气温|年货|睡眠|养生|宠物|婚礼|生活|礼物|节日/,
  美食: /咖啡|燕麦|巧克力|零食|美食|餐饮|早餐|午餐|晚餐|饮品|奶茶|茶叶|甜品|坚果|水果|食品|烘焙|饮食|火锅|小吃/,
  科技: /科技|人工智能|芯片|机器人|算力|手机|汽车|航天|卫星|软件|无人机|AI|大模型|数码/i,
  文旅: /文旅|旅游|旅客|旅行|出游|出行|文博|景区|游客|露营|度假|博物馆|酒店|景点|机场|户外|滑雪|徒步/,
  体育: /赛事|比赛|网球|足球|篮球|世界杯|奥运|冠军|球员|联赛|体育|乒乓|乒联|中超|马拉松|国足/,
  财经: /股市|银行|投资|期货|股票|资本|涨停|跌停|财报|基金|融资|保险|证券|资产|利率|市值/,
}
const topics = [
  ['咖啡豆', '咖啡', '手冲咖啡'],
  ['燕麦', '早餐', '全谷物'],
  ['坚果', '年货', '零食'],
  ['巧克力', '甜品', '情人节'],
  ['薯片', '休闲食品', '零食'],
  ['曲奇', '饼干', '烘焙'],
  ['普洱', '茶文化', '茶叶'],
  ['水果软', '软糖', '糖果'],
  ['马克杯', '咖啡', '办公桌'],
  ['盲盒', '潮玩', '文创'],
  ['手办', '潮玩', '动漫'],
  ['装饰画', '家居', '家装'],
  ['摆件', '家居', '文创'],
  ['八音盒', '音乐盒', '礼物'],
  ['钥匙扣', '文创', '旅行纪念品'],
  ['露营', '户外', '自驾游'],
]
export function productTerms(product: Pick<Product, 'name' | 'category'>) {
  const group = topics.find(([key]) => product.name.includes(key))
  const core = product.name
    .replace(/^(?:网红|有机|美味|家庭装|可爱|轻奢|手工|进口|高端|简约|传统|限量|特产|定制|节日)/, '')
    .replace(/\d+$/, '')
  return [...new Set(group ?? [core || product.name, product.category])].filter(Boolean)
}
export function keywordTerms(q: string) {
  const terms = [q]
  const group = topics.find(([key]) => q.includes(key))
  if (group) {
    const broader = group[0] === q ? (['咖啡豆', '普洱', '曲奇'].includes(q) ? group[1] : '') : group[0]
    if (broader) terms.push(broader)
  }
  return terms
}
function has(text: string, word: string) {
  return text.toLowerCase().includes(word.toLowerCase())
}
function matches(text: string, term: string) {
  return term.split(/\s+/).every((word) => has(text, word))
}
export function evaluate(title: string, brief: string, catalog: Product[]) {
  const text = title + ' ' + brief
  const tags = groups.filter((g) => categories[g].test(text))
  const danger =
    /遇难|死伤|丧生|坠机|发生火灾|死亡|去世|受伤|伤亡|恐袭|袭击|遇害|战争|空袭|战火|爆炸|凶杀|犯罪|性侵|车祸|重大事故|灾情|地震|家暴|救援|武装冲突|食品中毒|逝世|猝死/
  if (danger.test(text)) return { tags, suitability: '谨慎跳过', reason: '涉及事故、伤害或敏感事件' }
  if (/医疗|金融|争议|投资|理财|药物|疾病/.test(text))
    return { tags, suitability: '待判断', reason: '涉及专业或争议话题，需人工核实' }
  const direct = catalog.some((p) => has(title, productTerms(p)[0]))
  if (direct) return { tags, suitability: '商品相关', reason: '标题直接提到在库品类' }
  if (tags.some((t) => ['消费', '生活', '美食', '文旅'].includes(t)))
    return { tags, suitability: '场景相关', reason: '包含消费或生活场景，需核实商品关联' }
  return { tags, suitability: '待判断', reason: '尚无明确的商品关联' }
}
const titleKey = (title: string) => title.toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
export function rankNews(
  rows: NewsItem[],
  terms: string[],
  catalog: Product[],
  days: number,
  now: number,
) {
  const ranked: { item: NewsItem; score: number }[] = []
  for (const row of rows) {
    if (
      terms.some((t) => ['燕麦', '咖啡', '巧克力'].includes(t)) &&
      /毛衣|穿搭|撞色|燕麦色|咖啡色|巧克力色/.test(row.title) &&
      !/饮品|早餐|餐饮|烘焙/.test(row.title)
    )
      continue
    const age = row.published ? (now - row.published) / 3600000 : null
    if (terms.length && (age === null || age < -0.1 || age > days * 24)) continue
    const titleHit = terms.findIndex((t) => matches(row.title, t))
    const briefHit = terms.findIndex((t) => matches(row.brief || '', t))
    if (terms.length && titleHit < 0 && briefHit < 0) continue
    const idx = titleHit >= 0 ? titleHit : briefHit
    const info = evaluate(row.title, row.brief || '', catalog)
    const match = idx < 0 ? '' : (titleHit >= 0 ? '标题' : '摘要') + ' · ' + terms[idx]
    const score = terms.length
      ? (titleHit >= 0 ? 100 : 30) +
        (idx === 0 ? 26 : 0) +
        Math.max(0, 20 - (age ?? 0) / days) -
        (info.suitability === '谨慎跳过' ? 200 : 0)
      : 100 - (row.rank ?? 99)
    ranked.push({ item: { ...row, ...info, match, providers: [row.source] }, score })
  }
  const unique: NewsItem[] = []
  const known = new Map<string, NewsItem>()
  for (const { item } of ranked.sort((a, b) => b.score - a.score)) {
    const key = titleKey(item.title)
    if (!key) continue
    const existing = known.get(key) || known.get(item.url)
    if (existing) {
      if (!existing.providers?.includes(item.source)) existing.providers?.push(item.source)
      if (!existing.brief && item.brief && item.url === existing.url) existing.brief = item.brief
      continue
    }
    known.set(key, item)
    known.set(item.url, item)
    unique.push(item)
  }
  return unique
}
