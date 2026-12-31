import type { Product } from './adp-data.ts'
import { keywordTerms, productTerms, rankNews, type Feed, type NewsItem, type NewsMode } from './news.ts'
import { settings } from './settings.ts'
import { subscription } from './subscriptions.ts'
import { sources } from './news-sources.ts'

type Cached = { at: number; rows: NewsItem[] }
const cached = new Map<string, Cached>()
const active = new Map<string, Promise<Cached>>()
const ttl = 3 * 60_000
type Source = ReturnType<typeof sources>[number]
async function retrieve(s: Source, hot: boolean) {
  const res = await fetch(s.url, {
    cache: 'no-store',
    redirect: 'error',
    headers: { 'Accept-Language': 'zh-CN,zh;q=0.9' },
    signal: AbortSignal.timeout(8000),
    ...s.init,
  })
  if (!res.ok) throw new Error('对方拒绝 HTTP ' + res.status)
  const text = await res.text()
  const rows = s.parse(text)
  if (hot && !rows.length) throw new Error('No headlines')
  return { rows, at: Date.now() }
}
async function read(s: Source, hot: boolean) {
  if (s.init) return { ...(await retrieve(s, hot)), stale: false }
  const old = cached.get(s.url)
  if (old && Date.now() - old.at < ttl) return { ...old, stale: false }
  let pending = active.get(s.url)
  if (!pending) {
    pending = retrieve(s, hot)
      .then((entry) => {
        if (cached.size >= 100) cached.delete(cached.keys().next().value!)
        cached.set(s.url, entry)
        return entry
      })
      .finally(() => active.delete(s.url))
    active.set(s.url, pending)
  }
  try {
    return { ...(await pending), stale: false }
  } catch (e) {
    if (old && Date.now() - old.at < 15 * 60_000) return { ...old, stale: true }
    throw e
  }
}
export async function probe(name: string, url: string, key: string) {
  if (url) return (await subscription(url, name)).length
  const s = [...sources([], 7), ...sources(['咖啡'], 7, key)].find((x) => x.source === name)
  if (!s) throw Error('请核对来源或搜索密钥')
  return (await retrieve(s, false)).rows.length
}
export async function discover(
  mode: NewsMode,
  q: string,
  days: number,
  catalog: Product[],
  apiKey = '',
): Promise<Feed> {
  const product = catalog.find((p) => p.id === q)
  if (mode === 'product' && !product) throw new Error('Missing product')
  const hot = mode === 'hot'
  const terms = hot ? [] : mode === 'product' ? productTerms(product!) : keywordTerms(q)
  const enabled = (await settings()).sources.filter((s) => s.enabled)
  const requests = sources(terms, days, apiKey).filter((s) =>
    enabled.some((x) => !x.url && x.name === s.source),
  )
  const subs = enabled.filter((x) => x.url)
  const status = await Promise.allSettled([
    ...requests.map((s) => read(s, hot)),
    ...subs.map(async (s) => ({
      rows: await subscription(s.url, s.name),
      at: Date.now(),
      stale: false,
    })),
  ])
  const rows: NewsItem[] = []
  const providers = new Set<string>(),
    failed = new Set<string>(),
    stale = new Set<string>()
  let at = Date.now()
  let searchWarning = ''
  status.forEach((resp, i) => {
    const source = requests[i]?.source || subs[i - requests.length].name
    if (resp.status === 'rejected') {
      if (
        source === '元宝搜索' &&
        resp.reason instanceof Error &&
        resp.reason.message.startsWith('元宝搜索')
      )
        searchWarning = resp.reason.message
      failed.add(source)
      return
    }
    providers.add(source)
    if (resp.value.stale) stale.add(source)
    at = Math.min(at, resp.value.at)
    rows.push(...resp.value.rows)
  })
  if (!providers.size) throw new Error('No available providers')
  return {
    stories: rankNews(rows, terms, catalog, days, Date.now()).slice(0, 160),
    terms,
    searchWarning,
    providers: [...providers],
    failed: [...failed],
    stale: [...stale],
    at,
  }
}
