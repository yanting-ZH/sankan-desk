import type { ContentCard } from '../lib/workflow-output.ts'
import type { Match, Key } from '../lib/ops.ts'
import type { Report } from '../lib/quality.ts'
import type { ImageSlot, ShotSlot } from '../lib/media-types.ts'
import { isMeaningful } from '../lib/video-shots.ts'
import { marketing, maxLength } from '../services.ts'

export const labels = { weibo: '微博', xiaohongshu: '小红书', video: '短视频' } as const
export type Channel = keyof typeof labels
export type Provider = 'adp' | 'coze'
export const percent = (v: string) =>
  v && Number.isFinite(Number(v)) ? (Number(v) * 100).toFixed(2) + '%' : '待确认'
export const sourceName = (e: Entry) =>
  e.sample ? '演示样例' : e.provider === 'adp' ? '腾讯 ADP' : 'Coze'
export const channels = Object.keys(labels) as Channel[]
export const decisionText = { recommended: '推荐', skipped: '不推荐', undecided: '待判断' }
export const show = (text: string) => (isMeaningful(text) ? text.trim() : '')
export type Revision = {
  text: string
  checked: number[]
  approved?: number
  sent?: number
  style?: string
  report?: Report
  raw?: string
}
export type Copy = { product: string; versions: Revision[]; active: number; updated: number }
export type Entry = {
  plan?: {
    matches: Match[]
    reason: string
    extras?: string[]
    sku: string
    selected: Key[]
    styles: Partial<Record<Key, string[]>>
    tone: string
    tags: string
  }
  provider?: Provider
  brief?: string
  uid: string
  card: ContentCard
  keyword: string
  created: number
  sample: boolean
  favorite?: boolean
  edits: Partial<Record<Channel, Copy>>
  images: ImageSlot[]
  film: ShotSlot
}
export type Job = {
  related?: string
  split?: boolean
  url?: string
  provider?: Provider
  brief?: string
  product?: string
  rewrite?: { uid: string; channel: Channel; product: string }
  warning?: string
  keyword: string
  id?: string
  status: 'submitting' | 'polling' | 'paused' | 'error' | 'done'
  started: number
  note?: string
}
export type Data = { entries: Entry[]; selected: string; channel: Channel; job?: Job }
export const emptyData: Data = { entries: [], selected: '', channel: 'weibo' }
export const idleFilm: ShotSlot = { status: 'idle' }
export const busyFilm = (slot: ShotSlot) => slot.status === 'creating' || slot.status === 'polling'
export function entryFrom(
  card: ContentCard,
  keyword: string,
  runId: string,
  created: number,
  sample = false,
  provider: Provider = 'coze',
  brief?: string,
): Entry {
  return {
    uid: JSON.stringify([sample ? 'sample' : provider, runId, card.id]),
    provider,
    brief,
    card,
    keyword,
    created,
    sample,
    edits: {},
    images: [],
    film: idleFilm,
  }
}
export function firstChannel(card: ContentCard) {
  return (
    channels.find((c) => card[c].decision.status === 'recommended' && card[c].hasContent) ??
    channels.find((c) => card[c].decision.status !== 'skipped') ??
    'weibo'
  )
}
export function sourceCopy(card: ContentCard, c: Channel) {
  if (card[c].decision.status === 'skipped') return ''
  if (c === 'weibo') return show(card.weibo.copy)
  const pkg = card[c]
  const parts =
    c === 'xiaohongshu'
      ? [pkg.titles[0], card.xiaohongshu.body, pkg.hashtags]
      : [pkg.titles[0], show(card.video.publishCopy) || card.video.fullScript, pkg.hashtags]
  return parts
    .map((text) => show(text || ''))
    .filter(Boolean)
    .join('\n\n')
}
// Keep the supporting fields in the review even when an editor revises the published text.
export function auditText(e: Entry, c: Channel, copy: Copy) {
  const v = copy.versions[copy.active]
  if (c === 'weibo') return v.text
  const raw = v.report?.text || v.raw?.split('\n').slice(2).join('\n') || ''
  if (v.text === sourceCopy(e.card, c)) return raw || v.text
  const pkg = e.card[c]
  const field = c === 'video' ? '发布文案' : '正文'
  const title = c === 'video' ? '视频标题' : '笔记标题'
  const retained = raw
    .split(/\n(?=[^\n：:]{1,12}[：:])/)
    .filter((x) => ![title, field, '话题标签'].includes(x.split(/[：:]/)[0]))
    .join('\n')
  return (
    title +
    '：' +
    pkg.titles.map((t, i) => String(i + 1) + '. ' + t).join('\n') +
    '\n' +
    retained +
    '\n' +
    field +
    '：' +
    v.text +
    '\n话题标签：' +
    (v.text.match(/#[^#\n]+#/g) || []).join(' ')
  )
}
export function getCopy(item: Entry, c: Channel): Copy {
  return (
    item.edits[c] ?? {
      product: show(item.card[c].product),
      versions: [{ text: sourceCopy(item.card, c), checked: [] }],
      active: 0,
      updated: item.created,
    }
  )
}
export function changeProduct(item: Entry, c: Channel, name: string): Copy {
  const old = getCopy(item, c)
  if (old.product === name.trim()) return old
  const product = name.trim()
  const text = product === show(item.card[c].product) ? sourceCopy(item.card, c) : ''
  return { product, versions: [{ text, checked: [] }], active: 0, updated: Date.now() }
}
export const revise = (d: Copy, r: Revision): Copy => ({
  ...d,
  updated: Date.now(),
  versions: d.versions.map((old, i) => (i === d.active ? r : old)),
})
export function checks(item: Entry, c: Channel, d: Copy) {
  const list = item.card.checklist.map(show).filter(Boolean)
  if (!list.length) list.push('确认新闻来源、商品信息和文案表述')
  if (d.product !== show(item.card[c].product)) list.push('已核对更换后的商品与文案一致')
  if (item.card[c].decision.status === 'undecided') list.push('已人工判断该渠道适合发布')
  return list
}
export function issues(item: Entry, c: Channel, d: Copy) {
  const r = d.versions[d.active]
  const warnings = marketing.review(r.text)
  if (c !== 'weibo' && r.text.length > maxLength) {
    const i = warnings.indexOf('文案长度超出限制')
    if (i >= 0) warnings.splice(i, 1)
  }
  if (!d.product.trim()) warnings.push('请先绑定商品')
  if (item.card[c].decision.status === 'skipped') warnings.push('该渠道已被工作流跳过')
  return warnings
}
export function allowMedia(item: Entry, c: Channel) {
  return (
    !item.sample &&
    c !== 'weibo' &&
    item.card[c].decision.status === 'recommended' &&
    !!show(item.card[c].product) &&
    getCopy(item, c).product === show(item.card[c].product)
  )
}
export function safeHttp(value: string) {
  try {
    const u = new URL(value)
    return ['https:', 'http:'].includes(u.protocol) ? u.href : ''
  } catch {
    return ''
  }
}
export function restore(raw: string | null): Data {
  if (!raw) return emptyData
  const data = JSON.parse(raw) as Data
  if (data.job?.status === 'polling' || data.job?.status === 'submitting') {
    data.job.status = data.job.id ? 'paused' : 'error'
    data.job.note = data.job.id
      ? '任务查询已暂停，可继续查询原任务。'
      : '页面刷新中断了提交，请先核对工作流运行记录。'
  }
  for (const e of data.entries) {
    if (busyFilm(e.film))
      e.film = {
        ...e.film,
        status: 'timeout',
        error: e.film.taskId ? '可继续查询原视频。' : '提交结果未知，请先核对 MiniMax 控制台。',
      }
    e.images = e.images.map((s) =>
      s?.status === 'loading' ? { status: 'error', error: '已中断，请先核对调用记录。' } : s,
    )
  }
  return data
}
