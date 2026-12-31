import { useCallback, useEffect, useRef, useState } from 'react'
import { requestJson, errorMessage } from '../lib/client-api'
import { MAX_XHS_IMAGE_PROMPTS, type ShotSlot, type ImageSlot } from '../lib/media-types'
import { buildCombinedFilmShot } from '../lib/video-shots'
import { parseContentCard, type ContentCard } from '../lib/workflow-output'
import { keys, type Config, type Match } from '../lib/ops'
import type { Product, Story } from '../lib/adp-data'
import type { Feed, NewsMode } from '../lib/news'
import {
  allowMedia,
  busyFilm,
  changeProduct,
  emptyData,
  entryFrom,
  firstChannel,
  getCopy,
  restore,
  revise,
  safeHttp,
  type Channel,
  type Copy,
  type Data,
  type Entry,
  type Job,
} from './model'

class RequestFailure extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message)
  }
}
async function api<T extends object>(path: string, body?: object, signal?: AbortSignal) {
  const result = await requestJson<T>('/api/' + path, {
    method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined,
    signal,
  })
  if (!result.ok) throw new RequestFailure(result.msg || '请求失败', result.code)
  return result
}
const storage = 'hotworkbench.desk.v1'
type Results = {
  cards: ContentCard[]
  warnings?: string[]
  status: string
  selection?: { matches: Match[]; reason: string }
}
type Settings = {
  mini: boolean
  coze: boolean
  adp: boolean
  yuanbao: boolean
  catalog: Product[]
  ops?: Config
  split?: boolean
}
const timeout = 600000
const delay = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))
function initial(): Data {
  try {
    return restore(localStorage.getItem(storage))
  } catch {
    return emptyData
  }
}
export function useDesk(
  enabled: boolean,
  inform: (message: string) => void,
  onNews: boolean,
  setStep: (i: number) => void,
) {
  const viewingNews = useRef(onNews)
  useEffect(() => {
    viewingNews.current = onNews
  }, [onNews])
  const [data, setData] = useState<Data>(() => (enabled ? initial() : emptyData))
  const [config, setConfig] = useState<Settings>()
  const latest = useRef(config)
  latest.current = config
  useEffect(() => {
    if (!enabled) return
    const refresh = () =>
      api<Settings>('config')
        .then(setConfig)
        .catch(() => {})
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [enabled])
  const [error, setError] = useState('')
  const [storageError, setStorageError] = useState(false)
  const [keyword, setKeyword] = useState(data.job?.keyword ?? '')
  const [feed, setFeed] = useState<Feed & { key: string }>()
  const [search, setSearch] = useState('')
  const [days, setDays] = useState(7)
  const [sku, setSku] = useState('')
  const [specified, setSpecified] = useState('')
  const [yuanbao, setYuanbao] = useState(false)
  const [newsError, setNewsError] = useState('')
  const pending = useRef<AbortController | null>(null)
  const [fetching, setFetching] = useState(false)
  const [source, setSource] = useState<NewsMode | 'manual' | 'coze'>('hot')
  const query = source === 'keyword' ? search.trim() : source === 'product' ? sku : ''
  const premium = yuanbao && !!config?.yuanbao && (source === 'keyword' || source === 'product')
  const searchKey = JSON.stringify([source, query, source === 'hot' ? 0 : days, premium])
  useEffect(() => {
    setNewsError('')
    setFetching(false)
    return () => {
      pending.current?.abort()
      pending.current = null
    }
  }, [searchKey])
  const [story, setStory] = useState<Story>({ title: '', url: '', brief: '' })
  const [progress, setProgress] = useState('')
  const [loading, setLoading] = useState(false)
  const [tick, clock] = useState(Date.now)
  const { job, channel, entries } = data
  const item = entries.find((e) => e.uid === data.selected) ?? entries[0]
  const busy = job?.status === 'polling' || job?.status === 'submitting'
  const lock = useRef(false)
  const update = useCallback((patch: Partial<Data>) => setData((prev) => ({ ...prev, ...patch })), [])
  const edit = useCallback(
    (uid: string, fn: (e: Entry) => Entry) =>
      setData((prev) => ({ ...prev, entries: prev.entries.map((e) => (e.uid === uid ? fn(e) : e)) })),
    [],
  )
  const choose = (e: Entry, c = e.plan?.selected[0] ?? firstChannel(e.card)) =>
    update({ selected: e.uid, channel: c })
  const star = (e: Entry) => edit(e.uid, (old) => ({ ...old, favorite: !old.favorite }))
  const save = (copy: Copy) =>
    edit(item.uid, (old) => ({ ...old, edits: { ...old.edits, [channel]: copy } }))
  function bind(name: string) {
    const copy = changeProduct(item, channel, name)
    if (item.edits[channel] && item.edits[channel]?.product !== copy.product) {
      const draft = {
        ...item,
        uid: crypto.randomUUID(),
        created: Date.now(),
        favorite: false,
        edits: { [channel]: copy },
        images: [],
        film: { status: 'idle' as const },
      }
      setData((prev) => ({ ...prev, selected: draft.uid, entries: [draft, ...prev.entries] }))
    } else save(copy)
  }
  useEffect(() => {
    if (!enabled) return
    try {
      localStorage.setItem(storage, JSON.stringify(data))
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }, [enabled, data])

  const sampleMissing = !entries.some((e) => e.sample)
  useEffect(() => {
    if (!enabled) return
    const ctl = new AbortController()
    api<Settings>('config', undefined, ctl.signal)
      .then((res) => {
        if (ctl.signal.aborted) return
        setConfig(res)
        if (!res.adp && res.coze) setSource('coze')
      })
      .catch(() => {})
    if (sampleMissing) {
      setLoading(true)
      api<Results>('workflow/mock', undefined, ctl.signal)
        .then((res) => {
          if (ctl.signal.aborted) return
          const samples = res.cards.map((c) => entryFrom(c, '咖啡豆', 'demo', Date.now(), true))
          setData((prev) =>
            prev.entries.some((e) => e.sample)
              ? prev
              : { ...prev, entries: [...prev.entries, ...samples] },
          )
        })
        .catch((e) => {
          if (!ctl.signal.aborted) setError(errorMessage(e))
        })
        .finally(() => {
          if (!ctl.signal.aborted) setLoading(false)
        })
    }
    return () => ctl.abort()
  }, [enabled, sampleMissing])

  async function fetchNews() {
    if (pending.current || source === 'manual' || source === 'coze' || (source !== 'hot' && !query))
      return
    if (premium && !window.confirm('本次检索将调用 1 次腾讯元宝搜索，可能产生费用。继续吗？')) return
    const ctl = new AbortController()
    pending.current = ctl
    setNewsError('')
    setFeed(undefined)
    setFetching(true)
    try {
      const params = new URLSearchParams({ mode: source, q: query, days: String(days) })
      const res = await api<Feed>('adp/news?' + params.toString(), premium ? {} : undefined, ctl.signal)
      if (!ctl.signal.aborted) setFeed({ ...res, key: searchKey })
    } catch (e) {
      if (!ctl.signal.aborted) setNewsError(errorMessage(e))
    } finally {
      if (pending.current === ctl) {
        pending.current = null
        setFetching(false)
      }
    }
  }
  async function submit(news?: Story, product?: string, fromEditor = false, related?: string) {
    const q = news ? news.title.trim() : keyword.trim()
    if (!q || q.length > (news ? 180 : 80) || lock.current || busy || job?.status === 'paused') return
    const provider = news ? 'adp' : 'coze'
    if (
      !window.confirm(
        '使用「' +
          q +
          '」' +
          (product ? '与「' + product + '」' : '') +
          '提交一次' +
          (news ? '腾讯 ADP' : '扣子') +
          '工作流，可能产生费用。继续吗？',
      )
    )
      return
    lock.current = true
    if (news && !fromEditor) setFeed(undefined)
    setError('')
    const next: Job = {
      related,
      keyword: q,
      started: Date.now(),
      status: 'submitting',
      provider,
      url: news?.url,
      product,
      brief: news?.brief,
      rewrite: fromEditor && product ? { uid: item.uid, channel, product } : undefined,
    }
    update({ job: next })
    clock(Date.now())
    try {
      const res = await api<{ executeId: string; warning?: string; split?: boolean }>(
        news ? 'adp/run' : 'workflow/run',
        news ? { ...news, product } : { keyword: q },
      )
      if (!res.executeId) throw new Error('未收到任务编号，请核对工作流运行记录。')
      update({
        job: { ...next, id: res.executeId, status: 'polling', warning: res.warning, split: res.split },
      })
    } catch (e) {
      update({ job: { ...next, status: 'error', note: errorMessage(e) } })
    } finally {
      lock.current = false
    }
  }
  const rewrite = () =>
    submit(
      { title: item.card.newsTitle, url: safeHttp(item.card.newsLink), brief: item.brief },
      getCopy(item, channel).product,
      true,
    )
  const pause = () =>
    job?.id &&
    update({ job: { ...job, status: 'paused', note: '已暂停本地查询，云端任务仍可能在运行。' } })
  const resume = () => {
    if (!job?.id || busy) return
    clock(Date.now())
    update({ job: { ...job, status: 'polling', started: Date.now(), note: undefined } })
  }
  useEffect(() => {
    if (!busy) return
    const timer = setInterval(() => clock(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [busy])
  useEffect(() => {
    if (!job?.id || job.status !== 'polling') return
    const current = job,
      ctl = new AbortController()
    let timer: number
    const poll = async () => {
      if (Date.now() - current.started >= timeout) {
        update({ job: { ...current, status: 'paused', note: '已等待 10 分钟，可以继续查询原任务。' } })
        return
      }
      try {
        const res = await api<Results>(
          (current.provider === 'adp' ? 'adp' : 'workflow') +
            '/status?execute_id=' +
            encodeURIComponent(current.id!) +
            (current.split ? '&match=1' : ''),
          undefined,
          ctl.signal,
        )
        if (ctl.signal.aborted) return
        if (res.status === 'running') {
          timer = window.setTimeout(poll, 5000)
          return
        }
        if (current.split && res.selection) {
          const cfg = latest.current
          const matches = res.selection.matches
            .filter(
              (x) =>
                cfg?.catalog.some(
                  (p) => p.id === x.id && (!current.product || current.product === p.label),
                ) &&
                Array.isArray(x.channels) &&
                x.channels.some((k) => keys.includes(k)),
            )
            .map((x) => ({
              ...x,
              basis: typeof x.basis === 'string' ? x.basis : '',
              channels: keys.filter((k) => x.channels.includes(k)),
            }))
          if (current.related) {
            const note = matches.length
              ? '适配通过，已加入搭配候选'
              : res.selection.reason || '商品与当前热点不适配'
            setData((prev) =>
              prev.job !== current
                ? prev
                : {
                    ...prev,
                    job: { ...current, status: 'done', note },
                    entries: prev.entries.map((old) =>
                      old.uid === current.related && old.plan
                        ? {
                            ...old,
                            plan: {
                              ...old.plan,
                              matches: [
                                ...old.plan.matches,
                                ...matches.filter((x) => !old.plan!.matches.some((y) => y.id === x.id)),
                              ],
                            },
                          }
                        : old,
                    ),
                  },
            )
            inform(note)
            return
          }
          const card = parseContentCard(
            '===== 多平台内容卡片 =====\n新闻标题：' +
              current.keyword +
              '\n新闻链接：' +
              (current.url || '未提供'),
          )
          const entry = entryFrom(
            card,
            current.keyword,
            current.id!,
            Date.now(),
            false,
            'adp',
            current.brief,
          )
          const selected = keys.filter((k) => matches[0]?.channels.includes(k))
          entry.plan = {
            matches,
            reason: res.selection.reason || '没有适合的商品或渠道',
            sku: matches[0]?.id || '',
            selected,
            styles: {},
            tone: cfg?.ops?.tones[0] || '真诚自然',
            tags: '#' + (cfg?.catalog.find((p) => p.id === matches[0]?.id)?.name || '热点分享') + '#',
          }
          const note = matches.length
            ? '选品完成 · ' + matches.length + ' 件候选商品'
            : entry.plan.reason
          setData((prev) =>
            prev.job !== current
              ? prev
              : {
                  ...prev,
                  entries: [entry, ...prev.entries.filter((x) => x.uid !== entry.uid)],
                  selected: entry.uid,
                  channel: selected[0] || 'weibo',
                  job: { ...current, status: 'done', note },
                },
          )
          if (viewingNews.current || current.product) {
            setStep(1)
            window.scrollTo(0, 0)
          }
          inform(note)
          return
        }
        if (!res.cards?.length)
          throw new RequestFailure(
            res.warnings?.join(' ') || '工作流结束，但未解析到内容卡片。',
            'PARSE_EMPTY',
          )
        const now = Date.now(),
          target = current.rewrite,
          expectedProduct = current.product || target?.product
        if (
          expectedProduct &&
          res.cards.some((card) =>
            [card.weibo, card.xiaohongshu, card.video].some(
              (pkg) => pkg.decision.status === 'recommended' && pkg.product !== expectedProduct,
            ),
          )
        )
          throw new RequestFailure('返回商品不符合指定商品，已保留原稿。', 'PARSE_EMPTY')
        const fresh = res.cards.map((c) =>
          entryFrom(c, current.keyword, current.id!, now, false, current.provider, current.brief),
        )
        const note = target ? '已按指定商品重新评估，原稿已保留' : '已获取 ' + fresh.length + ' 条热点'
        setData((prev) => {
          if (prev.job !== current) return prev
          const next = fresh.filter((e) => !prev.entries.some((old) => old.uid === e.uid))
          const shouldSelect = target
            ? prev.selected === target.uid && prev.channel === target.channel
            : viewingNews.current
          return {
            ...prev,
            entries: [...next, ...prev.entries],
            selected: shouldSelect
              ? fresh[0].uid
              : prev.selected || prev.entries[0]?.uid || fresh[0].uid,
            channel: shouldSelect ? (target?.channel ?? firstChannel(fresh[0].card)) : prev.channel,
            job: {
              ...current,
              status: 'done',
              note: [note, current.warning, ...(res.warnings ?? [])].filter(Boolean).join(' · '),
            },
          }
        })
        inform(note)
      } catch (e) {
        if (ctl.signal.aborted) return
        const terminal =
          e instanceof RequestFailure && ['WORKFLOW_FAILED', 'PARSE_EMPTY'].includes(e.code ?? '')
        update({ job: { ...current, status: terminal ? 'error' : 'paused', note: errorMessage(e) } })
      }
    }
    timer = window.setTimeout(poll, Math.max(0, 5000 - (Date.now() - current.started)))
    return () => {
      ctl.abort()
      clearTimeout(timer)
    }
  }, [job, inform, update])

  function media(uid: string, c: Channel, patch: (old: Entry) => Partial<Entry>) {
    edit(uid, (old) => {
      const copy = getCopy(old, c)
      const v = copy.versions[copy.active]
      const edits =
        v.approved && !v.sent
          ? { ...old.edits, [c]: revise(copy, { ...v, approved: undefined, checked: [] }) }
          : old.edits
      return { ...old, ...patch(old), edits }
    })
  }
  async function images(indices: number[]) {
    const c = 'xiaohongshu',
      e = item
    if (!allowMedia(e, c) || e.images.some((s) => s?.status === 'loading')) return
    const prompts = e.card[c].imageSuggestions.slice(0, MAX_XHS_IMAGE_PROMPTS)
    const which = indices.filter((i) => prompts[i])
    if (
      !which.length ||
      !confirm('调用 MiniMax 生成 ' + which.length + ' 张配图，可能产生费用。继续吗？')
    )
      return
    function set(indices: number[], value: ImageSlot) {
      media(e.uid, c, (old) => {
        const images = [...old.images]
        for (const i of indices) images[i] = { ...images[i], ...value }
        return { images }
      })
    }
    set(which, { status: 'loading', error: undefined })
    for (const i of which) {
      try {
        const res = await api<{ url: string; model: string }>('image/generate', { prompt: prompts[i] })
        const url = safeHttp(res.url)
        if (!url) throw new Error('未收到有效的图片链接。')
        set([i], { status: 'success', url, model: res.model })
      } catch (err) {
        set([i], { status: 'error', error: errorMessage(err) })
      }
    }
  }
  async function video(continueQuery: boolean) {
    const e = item,
      c = 'video'
    if (!allowMedia(e, c) || busyFilm(e.film) || !e.card.video.shots.length) return
    let taskId = continueQuery ? e.film.taskId : undefined
    const film = buildCombinedFilmShot(e.card.video.shots)
    if (!taskId && !confirm('将全部分镜合并，调用一次 MiniMax 生成整片，可能产生费用。继续吗？')) return
    function set(p: Partial<ShotSlot>) {
      media(e.uid, c, (old) => ({ film: { ...old.film, ...p } }))
    }
    const start = Date.now()
    try {
      if (!taskId) {
        set({ status: 'creating', taskId: undefined, error: undefined, startedAt: start })
        const { prompt, startSeconds, endSeconds } = film
        const res = await api<{ taskId: string; duration: number }>('video/generate', {
          prompt,
          startSeconds,
          endSeconds,
        })
        taskId = res.taskId
        if (!taskId) throw new Error('未返回视频任务编号。')
        set({ duration: res.duration })
      }
      set({ status: 'polling', taskId, startedAt: start, error: undefined })
      while (Date.now() - start < timeout) {
        if (!continueQuery) await delay(10000)
        continueQuery = false
        const res = await api<{ status: string; videoUrl: string }>(
          'video/status?task_id=' + encodeURIComponent(taskId),
        )
        if (res.status !== 'success') continue
        const url = safeHttp(res.videoUrl)
        if (!url) throw new Error('未收到有效的视频链接。')
        set({ status: 'success', videoUrl: url })
        return
      }
      set({ status: 'timeout', error: '已等待 10 分钟，请继续查询原任务。' })
    } catch (err) {
      const failed = err instanceof RequestFailure && err.code === 'MINIMAX_VIDEO_FAILED'
      set({ status: taskId && !failed ? 'timeout' : 'error', error: errorMessage(err) })
    }
  }
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      inform('已复制到剪贴板')
    } catch {
      inform('无法访问剪贴板，请选中文字手动复制')
    }
  }
  return {
    item,
    progress,
    setProgress,
    edit,
    setConfig,
    channel,
    entries,
    choose,
    star,
    save,
    bind,
    feed: feed?.key === searchKey ? feed : undefined,
    newsError,
    search,
    setSearch,
    days,
    setDays,
    sku,
    setSku,
    specified,
    setSpecified,
    yuanbao,
    setYuanbao,
    fetchNews,
    fetching,
    source,
    setSource,
    story,
    setStory,
    rewrite,
    copy,
    images,
    video,
    job,
    busy,
    submit,
    pause,
    resume,
    config,
    loading,
    storageError,
    error,
    keyword,
    setKeyword,
    update,
    elapsed: job ? Math.max(0, Math.floor((tick - job.started) / 1000)) : 0,
  }
}
export type Desk = ReturnType<typeof useDesk>
