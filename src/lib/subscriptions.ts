import { get as http } from 'node:http'
import { get as https } from 'node:https'
import { lookup } from 'node:dns/promises'
import type { NewsItem } from './news.ts'
export function feed(text: string, source: string) {
  const rows: NewsItem[] = []
  for (const match of text
    .slice(0, 1500000)
    .split(/<(?:item|entry)(?:\s[^>]*)?>/i)
    .slice(1, 101)) {
    const field = (k: string) =>
      (
        new RegExp('<(?:' + k + ')(?:\\s[^>]*)?>([\\s\\S]*?)</(?:' + k + ')>', 'i').exec(match)?.[1] ||
        ''
      )
        .replace(/<!\[CDATA\[|\]\]>/g, '')
        .replace(/<[^>]*>/g, '')
        .replace(/&amp;/g, '&')
        .trim()
    const url = (match.match(/<link\b[^>]*?\bhref=["']([^"']+)/i)?.[1] || field('link')).replace(
      /&amp;/g,
      '&',
    )
    const title = field('title')
    if (title && /^https?:\/\//i.test(url))
      rows.push({
        source,
        title: title.slice(0, 180),
        url,
        brief: field('description|summary').slice(0, 600),
        published: Date.parse(field('pubDate|published|updated')) || undefined,
        rank: rows.length + 1,
      })
  }
  return rows
}
export async function subscription(url: string, source: string) {
  const u = new URL(url)
  if (!/^https?:$/.test(u.protocol) || u.port || u.username || u.password) throw Error('订阅地址无效')
  const { address } = await lookup(u.hostname, { family: 4 })
  const [a, b] = address.split('.').map(Number)
  if (
    [0, 10, 127].includes(a) ||
    a >= 224 ||
    (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && [0, 168].includes(b)) ||
    (a === 198 && [18, 19].includes(b))
  )
    throw Error('仅支持公网订阅地址')
  return new Promise<NewsItem[]>((resolve, reject) => {
    const req = (u.protocol === 'https:' ? https : http)(
      u,
      { family: 4, lookup: (_h, _o, cb) => cb(null, address, 4), signal: AbortSignal.timeout(8000) },
      (res) => {
        if (res.statusCode !== 200) {
          res.destroy()
          reject(Error('对方拒绝或重定向 HTTP ' + res.statusCode))
          return
        }
        let raw = ''
        res.setEncoding('utf8')
        res.on('data', (s) => {
          raw += s
          if (raw.length > 1500000) req.destroy(Error('订阅文件过大'))
        })
        res.on('error', reject)
        res.on('end', () => {
          const items = feed(raw, source)
          if (items.length) resolve(items)
          else reject(Error('没有可用的 RSS 或 Atom 条目'))
        })
      },
    )
    req.on('error', reject)
  })
}
