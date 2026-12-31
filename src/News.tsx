import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, SearchX, Star, ListFilter } from 'lucide-react'
import { platforms, stories, type Story } from './catalog'
import { newsPhoto, relative } from './media'
import { Dropdown, Fire, SearchBox, Source } from './ui'
import type { Capture } from './services'

type NewsProps = {
  feed: Capture
  story: Story
  now: number
  favorite: boolean
  toggleFavorite: () => void
  selectStory: (id: number) => void
  next: () => void
}
const hours = ['近 24 小时', '近 12 小时', '近 6 小时']
const points = [
  8, 11, 10, 16, 21, 20, 29, 38, 34, 32, 43, 54, 52, 51, 61, 76, 72, 62, 65, 76, 81, 79, 88, 91, 98,
]
function Trend({ heat, id }: { heat: number; id: number }) {
  const [period, setPeriod] = useState(hours[0])
  const [hover, setHover] = useState<number>()
  const n = hours.indexOf(period)
  const length = 24 / 2 ** n
  const peak = Math.ceil(heat / (heat > 400 ? 200 : 50)) * (heat > 400 ? 200 : 50)
  const data = points.map((v, i) => {
    const progress = i / 24
    const wobble = Math.sin(i * 1.45 + id) * 6 * Math.sin(id * 2) + Math.sin(i * 2.5) * 2
    const value = i === 24 ? heat : Math.min(heat * 0.975, ((v + wobble) * heat) / 100)
    return { x: progress * 300, y: 99 - (93 * value) / peak, value }
  })
  const slice = data.slice(-length - 1).map((pt, i) => ({ ...pt, x: (i / length) * 300 }))
  const d = slice
    .map(({ x, y }, i) => {
      if (!i) return 'M0 ' + y
      const prev = slice[i - 1]
      const dx = (x - prev.x) / 3
      const y1 = prev.y + (y - (slice[i - 2]?.y ?? prev.y)) / 6
      const y2 = y - ((slice[i + 1]?.y ?? y) - prev.y) / 6
      return 'C' + (prev.x + dx) + ' ' + y1 + ' ' + (x - dx) + ' ' + y2 + ' ' + x + ' ' + y
    })
    .join(' ')
  const pt = slice[hover ?? length] ?? slice[length]
  return (
    <div className="trend">
      <div className="row spread">
        <h3>热度趋势</h3>
        <Dropdown
          value={period}
          options={hours}
          onChange={(p) => {
            setPeriod(p)
            setHover(undefined)
          }}
        />
      </div>
      <div className="chart">
        <div className="y-axis">
          <span>{peak}万</span>
          <span>{peak / 2}万</span>
          <span>0</span>
        </div>
        <div
          className="plot"
          onMouseLeave={() => setHover(undefined)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            setHover(
              Math.max(0, Math.min(length, Math.round(((e.clientX - rect.left) / rect.width) * length))),
            )
          }}
        >
          <svg
            viewBox="0 0 300 105"
            preserveAspectRatio="none"
            role="img"
            aria-label={period + '热度走势，当前 ' + heat + ' 万'}
          >
            <defs>
              <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="#2B6DFF" stopOpacity=".25" />
                <stop offset="1" stopColor="#2B6DFF" stopOpacity=".015" />
              </linearGradient>
            </defs>
            {[6, 52.5, 99].map((y) => (
              <path key={y} d={'M0 ' + y + 'H300'} stroke="#e3e8f0" strokeDasharray="4 4" />
            ))}
            <path d={d + 'V99H0Z'} fill="url(#area)" />
            <path
              d={d}
              fill="none"
              stroke="#326BFF"
              strokeWidth="2.5"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <i style={{ left: pt.x / 3 + '%', top: pt.y / 1.05 + '%' }} />
          {hover !== undefined && (
            <b style={{ left: Math.min(84, Math.max(16, pt.x / 3)) + '%' }}>
              {hover === length ? '现在' : length - hover + '小时前'} · {pt.value.toFixed(1)}万
            </b>
          )}
          <div className="x-axis">
            {Array.from({ length: n === 2 ? 4 : 5 }, (_, i) => {
              const h = length - i * (n === 2 ? 2 : length / 4)
              return <span key={h}>{h ? h + '小时前' : '现在'}</span>
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export function News({ feed, story, now, favorite, toggleFavorite, selectStory, next }: NewsProps) {
  const [query, setQuery] = useState('')
  const [source, setSource] = useState('全部平台')
  const [category, setCategory] = useState('全部分类')
  const [order, setOrder] = useState('热度优先')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(7)
  const list = useRef<HTMLDivElement>(null)
  const firstLayout = useRef(true)
  const stamp = (s: Story) => feed.fetched[s.id] ?? feed.start - s.minutes * 60000
  const heat = (s: Story) =>
    Number((s.heat + (feed.fetched[s.id] ? (feed.round % 6) * 0.2 : 0)).toFixed(1))
  const date = (s: Story) => relative(stamp(s), now)
  const entries = feed.ids
    .map((id) => stories[id])
    .filter(
      (s) =>
        (source === '全部平台' || source === s.source) &&
        (category === '全部分类' || category === s.category) &&
        [s.title, s.source, s.category, ...s.tags]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => (order === '热度优先' ? heat(b) - heat(a) : stamp(b) - stamp(a)))
  const pages = Math.max(1, Math.ceil(entries.length / size))
  const activePage = Math.min(page, pages)
  const start = (activePage - 1) * size
  const shown = entries.slice(start, start + size)
  useLayoutEffect(() => {
    const el = list.current!
    const update = () => {
      const newSize = Math.max(5, Math.round(el.clientHeight / 85))
      setSize(newSize)
      if (firstLayout.current) {
        setPage(
          1 +
            Math.floor(
              Math.max(
                0,
                entries.findIndex((s) => s.id === story.id),
              ) / newSize,
            ),
        )
        firstLayout.current = false
      }
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const clear = () => {
    setQuery('')
    setCategory('全部分类')
    setSource('全部平台')
    setPage(1)
  }
  const categories = ['全部分类', ...new Set(stories.map((s) => s.category))]
  return (
    <div className="news-grid">
      <section className="panel board">
        <div className="board-top row spread">
          <div className="row">
            <h2>热点新闻</h2>
            <span className="count">{entries.length}</span>
          </div>
          <div className="row controls">
            <SearchBox
              placeholder="搜索热点新闻"
              value={query}
              onChange={(s) => {
                setPage(1)
                setQuery(s)
              }}
            />
            <div className={'filter ' + (category !== '全部分类' ? 'on' : '')} title={category}>
              <Dropdown
                icon={<ListFilter size={17} />}
                label={'分类筛选，' + category}
                value={category === '全部分类' ? '筛选' : category}
                options={categories}
                onChange={(s) => {
                  setPage(1)
                  setCategory(s)
                }}
              />
            </div>
          </div>
        </div>
        <div className="board-tabs row spread">
          <div className="tab-group">
            {['全部平台', ...platforms].map((p) => (
              <button
                key={p}
                aria-pressed={p === source}
                onClick={() => {
                  setPage(1)
                  setSource(p)
                }}
              >
                {p}
              </button>
            ))}
          </div>
          <Dropdown
            value={order}
            options={['热度优先', '最新优先']}
            onChange={(s) => {
              setOrder(s)
              setPage(1)
            }}
          />
        </div>
        <div className="news-list" ref={list} style={{ '--size': size } as CSSProperties}>
          {!entries.length && (
            <div className="empty">
              <SearchX />
              <h3>未找到相关热点</h3>
              <button className="link" onClick={clear}>
                清除搜索与筛选
              </button>
            </div>
          )}
          {shown.map((s, i) => (
            <button
              className={'entry ' + (s.id === story.id ? 'selected' : '')}
              key={s.id}
              onClick={() => selectStory(s.id)}
              aria-pressed={s.id === story.id}
              title={s.title}
            >
              <span className={'rank rank-' + (i + start + 1)}>{i + start + 1}</span>
              <img src={newsPhoto(s.image)} alt="" />
              <div className="info">
                <div className="headline row">
                  <strong>{s.title}</strong>
                  {s.label && <span className={'flag flag-' + s.label}>{s.label}</span>}
                </div>
                <div className="meta row">
                  <Source source={s.source} />
                  {s.source}
                  <span className="bullet" /> {date(s)}
                  <span className="category">{s.category}</span>
                </div>
              </div>
              <span className="heat row">
                <Fire />
                {heat(s).toFixed(1)}万
              </span>
            </button>
          ))}
        </div>
        <footer className="pages row spread">
          <span>共 {entries.length} 条</span>
          <div className="row">
            <button
              aria-label="上一页"
              disabled={activePage === 1}
              onClick={() => setPage(activePage - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            {Array.from({ length: pages }, (_, i) => (
              <button
                className={activePage === i + 1 ? 'current' : ''}
                key={i}
                onClick={() => setPage(i + 1)}
              >
                {i + 1}
              </button>
            ))}
            <button
              aria-label="下一页"
              disabled={activePage === pages}
              onClick={() => setPage(activePage + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </footer>
      </section>
      <section className="panel detail" aria-label="热点详情">
        <div className="detail-header row spread">
          <h2>热点详情</h2>
          <button
            className={'favorite ' + (favorite ? 'saved' : '')}
            aria-pressed={favorite}
            onClick={toggleFavorite}
          >
            <Star size={17} fill={favorite ? 'currentColor' : 'none'} />
            {favorite ? '已收藏' : '收藏'}
          </button>
        </div>
        <div className="story-info" key={story.id}>
          <img className="hero" src={newsPhoto(story.image)} alt={story.tags[0]} />
          <h2>{story.title}</h2>
          <div className="meta row">
            <Source source={story.source} />
            {story.source}
            <span className="bullet" />
            {date(story)}
            <span className="bullet" />
            <span className="row hot">
              <Fire size={14} />
              {heat(story).toFixed(1)}万
            </span>
          </div>
          <p>{story.summary}</p>
          <div className="row tags">
            {story.tags.map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </div>
        </div>
        <Trend heat={heat(story)} id={story.id} />
        <button className="primary next" onClick={next}>
          下一步 · 建议匹配商品 <ArrowRight size={18} />
        </button>
      </section>
    </div>
  )
}
