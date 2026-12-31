import { parseWorkflowOutput } from './workflow-output.ts'
export type Product = {
  original?: string
  icon?: string
  color?: string
  active?: boolean
  id: string
  label: string
  name: string
  category: string
  price: string
  detail: string
  recent: string
  period: string
  returns: string
  margin: string
}
export type Story = { title: string; url: string; brief?: string }
export function headlines(html: string, keyword = '', limit = 5): Story[] {
  const items: Story[] = []
  const seen = new Set<string>()
  const pattern =
    /<a\b[^>]*?\bhref=["'](?:https?:)?\/\/www\.sohu\.com\/a\/(\d+_\d+)[^"']*["'][^>]*>([^<]*)<\/a>/gi
  for (const [, key, raw] of html.matchAll(pattern)) {
    const title = raw
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim()
    if (
      title.length < 6 ||
      title.length > 180 ||
      seen.has(key) ||
      seen.has(title) ||
      !title.toLowerCase().includes(keyword.toLowerCase())
    )
      continue
    items.push({ title, url: 'https://www.sohu.com/a/' + key })
    seen.add(key)
    seen.add(title)
    if (items.length === limit) break
  }
  return items
}
// A Tencent document chunk can contain many products. Rank actual records, never chunk order.
export function recall(
  query: string,
  chunks: { content?: string; docId?: string }[],
  catalog: Product[],
  docId: string,
) {
  const ids = new Set(
    chunks
      .filter((c) => !docId || c.docId === docId)
      .flatMap((c) => Array.from((c.content ?? '').matchAll(/##\s+(P\d+)\s/g), (m) => m[1])),
  )
  const grams = new Set(Array.from(query.matchAll(/(?=(..))/gu), (m) => m[1]))
  return catalog
    .filter((p) => ids.has(p.id))
    .map((p) => ({
      p,
      score: [...grams].reduce(
        (n, g) => n + (p.name.includes(g) ? 3 : p.category.includes(g) || p.detail.includes(g) ? 1 : 0),
        0,
      ),
    }))
    .filter((entry) => entry.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(a.p.returns) - Number(b.p.returns) ||
        Number(b.p.margin) - Number(a.p.margin),
    )
    .slice(0, 5)
    .map(({ p }) => p.id)
}
export function isAdpFile(value: string) {
  try {
    const u = new URL(value)
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.port &&
      /^lke-workflow-\d+\.cos\.ap-[a-z0-9-]+\.myqcloud\.com$/.test(u.hostname)
    )
  } catch {
    return false
  }
}
export function completeResult(value: unknown) {
  const parsed = parseWorkflowOutput(value)
  if (parsed.cards.length !== 1) return
  const [card] = parsed.cards
  if (!card.newsTitle || card.newsTitle === '未命名选题' || card.checklist.length !== 5) return
  for (const c of [card.weibo, card.xiaohongshu, card.video]) {
    if (
      c.decision.status === 'undecided' ||
      (c.decision.status === 'recommended' && (!c.hasContent || !c.product))
    )
      return
  }
  return parsed
}
