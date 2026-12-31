import { headlines } from './adp-data.ts'
import type { NewsItem } from './news.ts'

type Row = Record<string, unknown>
function list(v: unknown): Row[] {
  if (!Array.isArray(v)) throw new Error('Unexpected provider response')
  return v.filter((r) => r && typeof r === 'object')
}
function plain(v: unknown) {
  if (typeof v === 'string') v = v.replace(/<\/?(?:font|em|strong|b)\b[^>]*>/gi, '')
  return typeof v === 'string'
    ? v
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;|&#160;/gi, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '＜')
        .replace(/&gt;/g, '＞')
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    : ''
}
function date(value: unknown) {
  if (typeof value === 'number') return value < 1e12 ? value * 1000 : value
  const t = plain(value).replaceAll('/', '-').replace(' ', 'T')
  if (!/^\d{4}-\d\d-\d\d/.test(t)) return
  const n = Date.parse(
    /(?:Z|[+-]\d\d:?\d\d)$/i.test(t) ? t : (t.length === 10 ? t + 'T00:00:00' : t) + '+08:00',
  )
  return Number.isFinite(n) ? n : undefined
}
function news(
  source: string,
  title: unknown,
  url: unknown,
  fields: { brief?: unknown; publisher?: unknown; published?: unknown; rank?: number } = {},
): NewsItem[] {
  const label = plain(title)
  if (label.length < 3 || label.length > 180 || typeof url !== 'string' || /-----|=====/.test(label))
    return []
  let link: URL
  try {
    link = new URL(url)
  } catch {
    return []
  }
  if (!['http:', 'https:'].includes(link.protocol) || link.username || link.password) return []
  link.hash = ''
  for (const k of Array.from(link.searchParams.keys()))
    if (/^utm_|^(spm|from|log_pb|sa|sourceid)$/i.test(k)) link.searchParams.delete(k)
  if (link.href.length > 600) return []
  return [
    {
      source,
      title: label,
      url: link.href,
      brief: plain(fields.brief).slice(0, 320),
      publisher: plain(fields.publisher).slice(0, 36),
      published: date(fields.published),
      rank: fields.rank,
    },
  ]
}
export function sinaResults(text: string) {
  const json = JSON.parse(text)
  if (json.code !== 0) throw new Error('Sina unavailable')
  return list(json.data?.list).flatMap((r) =>
    news('新浪新闻', r.title, r.url, {
      publisher: r.media_show || r.media,
      brief: r.searchSummary || r.intro,
      published: r.dataTime || r.ctime || r.time,
    }),
  )
}
export function chinaResults(text: string) {
  const raw = text.match(/\bvar\s+docArr\s*=\s*(\[[\s\S]*?\])\s*;/)?.[1]
  if (!raw) throw new Error('China News unavailable')
  return list(JSON.parse(raw)).flatMap((r) =>
    news(
      '中新网',
      r.title,
      typeof r.url === 'string'
        ? r.url.replace(/^http:\/\/www\.chinanews\.com\.cn\//, 'https://www.chinanews.com.cn/')
        : r.url,
      {
        brief: plain(String(r.content_without_tag || '').replace(/<\/?em>/gi, '')),
        published: r.pubtime || r.createtime,
      },
    ),
  )
}
export function yuanbaoResults(text: string) {
  const data = JSON.parse(text)
  const r = data.Response ?? data
  if (r.Error) {
    const hints: Record<string, string> = {
      ResourceNotFound: '元宝搜索服务尚未开通，请在腾讯云核对服务状态。',
      UnauthorizedOperation: '元宝搜索授权失败，请核对服务密钥。',
      VersionNotEnabled: '元宝搜索版本未启用，请核对服务版本。',
      ResourceUnavailable: '元宝搜索资源不可用，请核对账户状态。',
      RequestLimitExceeded: '元宝搜索请求过于频繁，请稍后再试。',
    }
    throw new Error(
      Object.hasOwn(hints, r.Error.Code)
        ? hints[r.Error.Code]
        : '元宝搜索未返回有效结果，请核对服务状态。',
    )
  }
  if (!Array.isArray(r.Pages)) throw new Error('Invalid search response')
  return (r.Pages as unknown[]).flatMap((v) => {
    try {
      const item = typeof v === 'string' ? JSON.parse(v) : v
      return news('元宝搜索', item.title, item.url, {
        brief: item.passage || item.content,
        publisher: item.site,
        published: item.date,
      })
    } catch {
      return []
    }
  })
}
export function baiduBoard(text: string) {
  const raw = text.match(/<!--s-data:([\s\S]*?)-->/)?.[1]
  if (!raw) throw new Error('Missing board')
  return list(JSON.parse(raw).data.cards[0].content).flatMap((r, i) => {
    const title = plain(r.word || r.query)
    return news('百度热搜', title, 'https://www.baidu.com/s?wd=' + encodeURIComponent(title), {
      rank: i + 1,
      brief: r.desc,
    })
  })
}
export function toutiaoBoard(text: string) {
  return list(JSON.parse(text).data).flatMap((r, i) => news('今日头条', r.Title, r.Url, { rank: i + 1 }))
}
export function qqBoard(text: string) {
  const scripts = text.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )
  for (const match of scripts) {
    try {
      const records = list(JSON.parse(match[1]).mainEntity?.itemListElement)
      return records.flatMap((r, i) =>
        news('腾讯新闻', r.name, r.url, { rank: i + 1, published: (r.item as Row)?.datePublished }),
      )
    } catch {
      continue
    }
  }
  throw new Error('Missing Tencent news list')
}
export function sohuBoard(text: string) {
  return headlines(text, '', 30).map((r, i) => ({ ...r, source: '搜狐要闻', rank: i + 1 }))
}
type Source = { source: string; url: string; parse: (text: string) => NewsItem[]; init?: RequestInit }
export function sources(terms: string[], days: number, apiKey = ''): Source[] {
  if (!terms.length)
    return [
      { source: '百度热搜', url: 'https://top.baidu.com/board?tab=realtime', parse: baiduBoard },
      {
        source: '今日头条',
        url: 'https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc',
        parse: toutiaoBoard,
      },
      { source: '腾讯新闻', url: 'https://news.qq.com/', parse: qqBoard },
      { source: '搜狐要闻', url: 'https://www.sohu.com/', parse: sohuBoard },
    ]
  const result: Source[] = terms.flatMap((term) => {
    const q = encodeURIComponent(term)
    return [
      {
        source: '新浪新闻',
        url:
          'https://search.sina.com.cn/api/news?q=' +
          q +
          '&tp=news&sort=1&page=1&size=20&from=search_result',
        parse: sinaResults,
      },
      { source: '中新网', url: 'https://sou.chinanews.com.cn/search.do?q=' + q, parse: chinaResults },
    ]
  })
  // Include relevance-ordered results for the primary term alongside recent articles.
  if (result.length) result.unshift({ ...result[0], url: result[0].url.replace('sort=1', 'sort=0') })
  if (apiKey)
    result.unshift({
      source: '元宝搜索',
      url: 'https://api.wsa.cloud.tencent.com/SearchPro',
      parse: yuanbaoResults,
      init: {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + apiKey,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: JSON.stringify({
          Query: terms[0] + ' 新闻',
          Cnt: 10,
          Freshness: 'd' + (days + 1),
          Switch: 'close_summary',
        }),
      },
    })
  return result
}
