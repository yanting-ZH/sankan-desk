import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  History,
  Newspaper,
  PackageSearch,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  RefreshCw,
  Send,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  Star,
} from 'lucide-react'
import { initialIds, platforms, products, stories, type Platform } from './catalog'
import { draftKey, marketing, type Draft, type Capture } from './services'
import { avatar, dateTime, newsPhoto, time } from './media'
import { Logo, Modal, Source, Switch } from './ui'
import { News } from './News'
import { Workflow } from './Workflow'
import { useDesk } from './desk/useDesk'
import { Workspace, DeskDialog, DeskSide } from './desk/Workspace'
import './style.css'
import './workflow.css'
import './responsive.css'
import './desk/desk.css'

const steps = [
  { label: '新闻抓取', icon: Newspaper, help: '按平台和热度浏览模拟新闻，点击任意新闻查看详情。' },
  { label: '建议匹配商品', icon: Sparkles, help: '查看当前热点推荐的四件商品，选择一件作为创作对象。' },
  { label: '匹配商品', icon: PackageSearch, help: '按分类、价格或关键词筛选商品库，确认要推广的商品。' },
  { label: '创作文案', icon: PenLine, help: '选择微博语气和文案元素，生成三个版本，可分别编辑和复制。' },
  { label: '审核并发送', icon: Send, help: '预览微博，检查提示并人工审核，审核通过后即可模拟发送。' },
]
type Settings = { auto: boolean; interval: number; sources: Platform[] }
type Store = {
  name: string
  storyId: number
  bindings: Record<number, number>
  favorites: number[]
  drafts: Record<string, Draft>
  settings: Settings
  feed: Capture
  read: number
}
const storageKey = 'hotworkbench.v1'
function initialize(): Store {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) return JSON.parse(saved)
  } catch {
    /* A private browser may disable storage. */
  }
  const now = Date.now()
  return {
    name: '陈宇航',
    storyId: 0,
    bindings: {},
    favorites: [],
    drafts: {},
    read: 0,
    settings: { auto: true, interval: 10, sources: [...platforms] },
    feed: { start: now, last: now, round: 0, ids: initialIds, fetched: {} },
  }
}

function CaptureSettings({ settings, save }: { settings: Settings; save: (s: Settings) => void }) {
  const [local, set] = useState(settings)
  return (
    <div className="modal-content">
      <div className="row spread">
        <h3>自动抓取</h3>
        <Switch
          active={local.auto}
          toggle={() => set({ ...local, auto: !local.auto })}
          label="开启自动抓取"
        />
      </div>
      <label>抓取频率</label>
      <div className="chips">
        {[5, 10, 15, 30, 60].map((n) => (
          <button
            key={n}
            aria-pressed={n === local.interval}
            onClick={() => set({ ...local, interval: n })}
          >
            {n} 分钟
          </button>
        ))}
      </div>
      <label>抓取平台</label>
      <div className="chips">
        {platforms.map((p) => {
          const chosen = local.sources.includes(p)
          return (
            <button
              key={p}
              aria-pressed={chosen}
              onClick={() =>
                set({
                  ...local,
                  sources: chosen ? local.sources.filter((s) => s !== p) : [...local.sources, p],
                })
              }
            >
              <Source source={p} />
              {p}
              {chosen && <Check size={13} />}
            </button>
          )
        })}
      </div>
      <p className="muted">
        {!local.sources.length
          ? '请至少选择一个平台。'
          : '设置将用于下一次模拟抓取，已抓取的新闻将保留。'}
      </p>
      <button className="primary next" disabled={!local.sources.length} onClick={() => save(local)}>
        保存设置
      </button>
    </div>
  )
}
function Wave() {
  return (
    <svg viewBox="0 0 196 50" preserveAspectRatio="none" className="wave" aria-hidden="true">
      <defs>
        <linearGradient id="sky">
          <stop stopColor="#93d3ff" />
          <stop offset=".52" stopColor="#458aff" />
          <stop offset="1" stopColor="#495fff" />
        </linearGradient>
      </defs>
      {Array.from({ length: 19 }, (_, i) => (
        <path
          d={
            'M-8 ' +
            (22 + i * 1.6) +
            ' C38 ' +
            (2 + i * 3.4) +
            ' 56 ' +
            (60 - i * 1.8) +
            ' 103 ' +
            (24 + i * 0.8) +
            'S164 ' +
            (6 + i * 2.6) +
            ' 210 ' +
            (18 - i * 1.05)
          }
          key={i}
          stroke="url(#sky)"
          fill="none"
          opacity={0.22 + i * 0.014}
          strokeWidth=".72"
        />
      ))}
    </svg>
  )
}
export default function App({ connected = false }: { connected?: boolean }) {
  const [studio, setStudio] = useState(connected)
  const [store, setStore] = useState(initialize)
  const { name, storyId, settings, feed, drafts, bindings, favorites } = store
  const story = stories[storyId]
  const product = products[bindings[storyId] ?? story.picks[0]]
  const key = draftKey(story, product)
  const [step, setStep] = useState(0)
  const [modal, setModal] = useState('')
  const [compact, setCompact] = useState(false)
  const [now, setNow] = useState(Date.now)
  const [busy, setBusy] = useState(false)
  const [jobs, setJobs] = useState<Record<string, 'generate' | 'publish' | undefined>>({})
  const [toast, setToast] = useState('')
  const toastId = useRef(0)
  const capturing = useRef(false)
  const update = useCallback((patch: Partial<Store>) => setStore((old) => ({ ...old, ...patch })), [])
  const inform = useCallback((message: string) => {
    setToast(message)
    window.clearTimeout(toastId.current)
    toastId.current = window.setTimeout(() => setToast(''), 2600)
  }, [])
  const desk = useDesk(connected, inform, studio && step === 0, setStep)
  const capture = useCallback(async () => {
    if (capturing.current) return
    capturing.current = true
    setBusy(true)
    try {
      const result = await marketing.capture(feed, settings.sources)
      update({ feed: result })
      setNow(result.last)
      inform(
        '抓取完成，已' +
          (feed.ids.includes(result.ids[0]) ? '更新' : '新增') +
          ' 1 条' +
          stories[result.ids[0]].source +
          '热点',
      )
    } catch {
      inform('抓取失败，请稍后重试')
    } finally {
      setBusy(false)
      capturing.current = false
    }
  }, [feed, settings.sources, inform, update])
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(store))
    } catch {
      /* Keep the session usable in memory. */
    }
  }, [store])
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15000)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    if (!settings.auto || studio) return
    const milliseconds = settings.interval * 60000
    const timer = window.setInterval(capture, milliseconds)
    return () => clearInterval(timer)
  }, [capture, settings.auto, settings.interval, studio])
  useEffect(() => {
    document.title = steps[step].label + ' · 热点营销助手'
  }, [step])
  const close = () => setModal('')
  const go = (s: number) => {
    close()
    setStep(s)
    window.scrollTo(0, 0)
  }
  const select = (id: number) => {
    update({ storyId: id })
    if (innerWidth < 840)
      window.setTimeout(
        () => document.querySelector('.detail')?.scrollIntoView({ behavior: 'smooth' }),
        0,
      )
  }
  const toggleFavorite = (id: number) => {
    const saved = favorites.includes(id)
    update({ favorites: saved ? favorites.filter((i) => i !== id) : [id, ...favorites] })
    if (!modal) inform(saved ? '已取消收藏' : '已添加到我的收藏')
  }
  const records = Object.entries(drafts).sort(([, a], [, b]) => b.updated - a.updated)
  const lastNotice = Math.max(feed.last, ...records.map(([, d]) => d.sent ?? 0))
  const stars = studio ? desk.entries.filter((e) => e.favorite).length : favorites.length
  const toggleMode = (on: boolean) => {
    if (studio !== on) {
      setStudio(on)
      go(0)
    }
  }
  return (
    <div className={'shell' + (compact ? ' compact' : '')}>
      <header className="top">
        <div className="row brand-row">
          <div className="identity">
            <Logo />
            热点营销助手
          </div>
          {connected && (
            <div className="mode">
              <button aria-pressed={studio} onClick={() => toggleMode(true)}>
                三刊工作流
              </button>
              <button aria-pressed={!studio} onClick={() => toggleMode(false)}>
                热点演示
              </button>
            </div>
          )}
        </div>
        <div className="row account">
          {connected ? (
            <a className="link" href="/admin">
              管理后台
            </a>
          ) : (
            <a
              className="link"
              href={location.hostname.endsWith('.github.io') ? './admin.html' : './运营后台.html'}
            >
              管理后台
            </a>
          )}
          <button onClick={() => setModal('使用指南')} className="help">
            <BookOpen size={18} />
            使用指南
          </button>
          <button
            className="icon-btn bell"
            aria-label="消息通知"
            onClick={() => {
              setModal('消息通知')
              update({ read: lastNotice })
            }}
          >
            <Bell size={20} />
            {(studio ? desk.busy : store.read < lastNotice) && <i />}
          </button>
          <span className="separator" />
          <button className="person" aria-label="个人中心，已登录" onClick={() => setModal('个人中心')}>
            <span className="avatar">
              <img src={avatar} alt="" />
              <i title="已登录" />
            </span>
            <span>{name}</span>
            <ChevronDown size={16} />
          </button>
        </div>
      </header>
      <aside className="sidebar">
        <div className="sidebar-label row spread">
          <span>工作流程</span>
          <button
            className="icon-btn"
            title={compact ? '展开侧栏' : '收起侧栏'}
            onClick={() => setCompact(!compact)}
          >
            {compact ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>
        <nav>
          {steps.map(({ label, icon: Icon }, i) => (
            <button
              key={label}
              className={step === i ? 'active' : ''}
              aria-current={step === i ? 'step' : undefined}
              onClick={() => go(i)}
              title={label}
            >
              <span className="nav-icon">
                <Icon size={20} />
              </span>
              <span>{label}</span>
              <small>0{i + 1}</small>
            </button>
          ))}
        </nav>
        <div className="side-extra">
          <button title="我的收藏" onClick={() => setModal('我的收藏')}>
            <Star size={19} />
            <span>我的收藏</span>
            {stars > 0 && <small>{stars}</small>}
          </button>
          <button title="创作记录" onClick={() => setModal('创作记录')}>
            <History size={20} />
            <span>创作记录</span>
          </button>
        </div>
        {studio ? (
          <DeskSide desk={desk} open={() => setModal('服务状态')} />
        ) : (
          <div className="auto-box">
            <div className="row spread">
              <b>自动抓取</b>
              <Switch
                active={settings.auto}
                label="自动抓取"
                toggle={() => {
                  update({ settings: { ...settings, auto: !settings.auto } })
                  inform(settings.auto ? '自动抓取已暂停' : '自动抓取已开启')
                }}
              />
            </div>
            <button className="auto-text" onClick={() => setModal('抓取设置')}>
              {settings.auto ? '每 ' + settings.interval + ' 分钟抓取一次' : '已暂停自动抓取'}
            </button>
            <Wave />
          </div>
        )}
      </aside>
      {studio ? (
        <Workspace {...{ desk, go, step, name, inform }} />
      ) : (
        <main>
          <div className="page-title row spread">
            <div className="row title-info">
              <h1>{steps[step].label}</h1>
              {step === 0 && (
                <span className="last-time">
                  <i className={settings.auto ? '' : 'paused'} />
                  {busy ? '正在抓取热点…' : '上次更新 ' + time(feed.last)}
                </span>
              )}
            </div>
            {step === 0 ? (
              <div className="row actions">
                <button className="secondary" onClick={() => setModal('抓取设置')}>
                  <SlidersHorizontal size={17} />
                  抓取设置
                </button>
                <button className="primary" disabled={busy} onClick={capture}>
                  <RefreshCw size={17} className={busy ? 'spin' : ''} />
                  {busy ? '抓取中…' : '立即抓取'}
                </button>
              </div>
            ) : (
              <button className="secondary" onClick={() => go(step - 1)}>
                上一步
              </button>
            )}
          </div>
          {step === 0 ? (
            <News
              feed={feed}
              now={now}
              story={story}
              favorite={favorites.includes(storyId)}
              toggleFavorite={() => toggleFavorite(storyId)}
              selectStory={select}
              next={() => go(1)}
            />
          ) : (
            <Workflow
              {...{ story, product, step, go, inform, name }}
              draft={drafts[key]}
              pending={jobs[key]}
              setPending={(value) => setJobs((prev) => ({ ...prev, [key]: value }))}
              select={(id) => update({ bindings: { ...bindings, [storyId]: id } })}
              save={(d) => setStore((prev) => ({ ...prev, drafts: { ...prev.drafts, [key]: d } }))}
            />
          )}
        </main>
      )}
      {modal && (
        <Modal title={modal} close={close}>
          {modal === '抓取设置' && (
            <CaptureSettings
              settings={settings}
              save={(s) => {
                update({ settings: s })
                close()
                inform('抓取设置已保存')
              }}
            />
          )}
          {modal === '个人中心' && (
            <form
              className="modal-content"
              onSubmit={(e) => {
                e.preventDefault()
                const name = String(new FormData(e.currentTarget).get('name')).trim()
                if (name) {
                  update({ name })
                  close()
                  inform('个人资料已保存')
                }
              }}
            >
              <div className="row profile">
                <img src={avatar} alt="" />
                <div>
                  <h3>{name}</h3>
                  <span className="good">已登录 · 运营账号</span>
                </div>
              </div>
              <label>
                账号名称
                <input
                  name="name"
                  className="text-field"
                  defaultValue={name}
                  required
                  pattern=".*\S.*"
                  maxLength={12}
                />
              </label>
              <p>注册邮箱　chen.yuhang@example.com</p>
              <p>注册时间　2025-03-18</p>
              <button className="primary next">保存资料</button>
            </form>
          )}
          {studio && <DeskDialog {...{ desk, modal, go }} />}
          {!studio && modal === '使用指南' && (
            <div className="modal-content guide">
              {steps.map(({ label, help, icon: Icon }, i) => (
                <div className="row" key={label}>
                  <Icon />
                  <div>
                    <b>
                      0{i + 1}　{label}
                    </b>
                    <p>{help}</p>
                  </div>
                </div>
              ))}
              <p>本工作台使用演示数据，内容保存在当前浏览器中，模拟发送不会发布至真实微博。</p>
            </div>
          )}
          {!studio && modal === '消息通知' && (
            <div className="modal-content guide">
              <div className="row">
                <Settings2 />
                <div>
                  <b>热点新闻已更新</b>
                  <p>
                    {dateTime(feed.last)} · 已收录 {feed.ids.length} 条新闻
                  </p>
                </div>
              </div>
              {records
                .filter(([, d]) => d.sent)
                .map(([id, d]) => (
                  <div className="row" key={id}>
                    <CircleCheck />
                    <div>
                      <b>{stories[Number(id.split('-')[0])].title}</b>
                      <p>{dateTime(d.sent!)} · 微博已模拟发送</p>
                    </div>
                  </div>
                ))}
            </div>
          )}
          {!studio && modal === '我的收藏' && (
            <div className="modal-content saved-list">
              {!favorites.length && (
                <div className="empty">
                  <Star />
                  <h3>暂无收藏</h3>在热点详情中点击星标即可收藏新闻
                </div>
              )}
              {favorites.map((id) => (
                <div className="row" key={id}>
                  <button
                    onClick={() => {
                      update({ storyId: id })
                      go(0)
                    }}
                  >
                    <img src={newsPhoto(stories[id].image)} alt="" />
                    {stories[id].title}
                  </button>
                  <button
                    className="icon-btn saved"
                    aria-label="取消收藏"
                    onClick={() => toggleFavorite(id)}
                  >
                    <Star size={18} fill="currentColor" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {!studio && modal === '创作记录' && (
            <div className="modal-content saved-list">
              {!records.length && (
                <div className="empty">
                  <History />
                  <h3>暂无创作记录</h3>生成的微博文案将自动保存在这里
                </div>
              )}
              {records.map(([k, d]) => {
                const [s, p] = k.split('-').map(Number)
                return (
                  <button
                    key={k}
                    onClick={() => {
                      update({ storyId: s, bindings: { ...bindings, [s]: p } })
                      go(d.sent || d.approved ? 4 : 3)
                    }}
                  >
                    <img src={newsPhoto(stories[s].image)} alt="" />
                    <div>
                      <b>{stories[s].title}</b>
                      <p>
                        {products[p].name} · {d.sent ? '已发送' : d.approved ? '已通过' : '未审核'}
                      </p>
                      <p>{dateTime(d.updated)}</p>
                    </div>
                    <ChevronRight size={16} />
                  </button>
                )
              })}
            </div>
          )}
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}
