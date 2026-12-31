import { useState } from 'react'
import {
  ArrowUpRight,
  Search,
  Radio,
  Play,
  PackageSearch,
  Flame,
  ListFilter,
  PenLine,
  ChevronDown,
} from 'lucide-react'
import { Spinner } from '../ui'
import { groups, productTerms, type NewsItem } from '../lib/news'
import type { Desk } from './useDesk'

const tabs = [
  ['hot', '热点榜单', Flame],
  ['keyword', '关键词搜索', Search],
  ['product', '商品找热点', PackageSearch],
  ['manual', '手动录入', PenLine],
  ['coze', '扣子', Play],
] as const
const stamp = (time: number) =>
  new Date(time).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Shanghai',
  })
function Results({ d, product }: { d: Desk; product?: string }) {
  const [category, setCategory] = useState('')
  const [channel, setChannel] = useState('')
  const [limit, more] = useState(8)
  const [order, sort] = useState('')
  const feed = d.feed!
  const hot = d.source === 'hot'
  const rows = feed.stories.filter(
    (s) => (!category || s.tags?.includes(category)) && (!channel || s.providers?.includes(channel)),
  )
  if (order === 'new') rows.sort((a, b) => (b.published || 0) - (a.published || 0))
  if (order === 'fit') {
    const orderOf = (s: NewsItem) =>
      s.suitability === '商品相关'
        ? 0
        : s.suitability === '场景相关'
          ? 1
          : s.suitability === '谨慎跳过'
            ? 3
            : 2
    rows.sort((a, b) => orderOf(a) - orderOf(b))
  }
  const blocked = d.busy || d.job?.status === 'paused' || !d.config?.adp
  const prepare = (s: NewsItem) => {
    d.setStory({ title: s.title, url: s.url, brief: s.brief || '' })
    d.setSpecified(product || '')
    d.setSource('manual')
  }
  return (
    <div className="news-feed">
      <div className="feed-toolbar">
        <b>
          候选新闻 <span className="count">{rows.length}</span>
        </b>
        <span className="muted">{stamp(feed.at)} 获取</span>
        <div className="feed-filters">
          <ListFilter size={15} />
          <select
            aria-label="来源筛选"
            value={channel}
            onChange={(e) => {
              setChannel(e.target.value)
              more(8)
            }}
          >
            <option value="">全部来源</option>
            {feed.providers.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <select
            aria-label="分类筛选"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value)
              more(8)
            }}
          >
            <option value="">全部分类</option>
            {groups.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <select aria-label="新闻排序" value={order} onChange={(e) => sort(e.target.value)}>
            <option value="">{hot ? '榜单顺序' : '相关优先'}</option>
            <option value="fit">适配优先</option>
            <option value="new">最新发布</option>
          </select>
        </div>
      </div>
      {!!feed.failed.length && (
        <p className="desk-warning">
          {feed.searchWarning && (
            <>
              {feed.searchWarning}{' '}
              <a
                className="link"
                target="_blank"
                rel="noopener noreferrer"
                href="https://console.cloud.tencent.com/wsapi/index"
              >
                查看服务
              </a>{' '}
            </>
          )}
          {feed.failed.join('、')} 部分请求未成功，已展示可用结果。
        </p>
      )}
      {!!feed.stale?.length && (
        <p className="desk-warning">{feed.stale.join('、')} 暂时不可用，展示 15 分钟内的缓存。</p>
      )}
      {!rows.length && (
        <div className="news-empty">
          {feed.stories.length ? (
            <>
              <span>当前筛选条件下没有新闻。</span>
              <button
                className="link"
                onClick={() => {
                  setChannel('')
                  setCategory('')
                }}
              >
                清除筛选
              </button>
            </>
          ) : (
            <>
              <span>
                {feed.providers.join('、')} 在{d.days === 1 ? '近 24 小时' : '近 ' + d.days + ' 天'}
                内未找到包含「{feed.terms.join('、')}」的可核实结果。
              </span>
              {d.days < 7 && (
                <button className="link" onClick={() => d.setDays(7)}>
                  切换至近 7 天
                </button>
              )}
              <button
                className="link"
                onClick={() => {
                  d.setSpecified(product || '')
                  d.setSource('manual')
                }}
              >
                手动录入
              </button>
            </>
          )}
        </div>
      )}
      {rows.slice(0, limit).map((s, i) => {
        const risk = s.suitability === '谨慎跳过'
        const topic = s.source === '百度热搜' || s.source === '今日头条'
        const news = { title: s.title, url: s.url, brief: s.brief || '' }
        return (
          <article key={s.url} className="news-line">
            <span className="feed-index">{String(i + 1).padStart(2, '0')}</span>
            <div className="feed-copy">
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                title={topic ? '打开来源话题页' : '查看新闻原文'}
              >
                {s.title} <ArrowUpRight size={14} />
              </a>
              {s.brief && <p title={s.brief}>{s.brief}</p>}
              <div className="feed-meta">
                <span>
                  {s.publisher || s.source}
                  {s.rank ? ' · ' + (topic ? '热榜' : '要闻') + ' #' + s.rank : ''}
                  {topic ? ' · 话题页' : ''}
                </span>
                {s.published && <time>{stamp(s.published)}</time>}
                {!!s.providers && s.providers.length > 1 && (
                  <span title={s.providers.join('、')}>{s.providers.length} 个来源收录</span>
                )}
                {s.match && <span>{s.match}</span>}
                {s.suitability && (
                  <span
                    className={risk ? 'news-risk' : s.suitability === '待判断' ? '' : 'news-fit'}
                    title={s.reason}
                  >
                    {s.suitability}
                  </span>
                )}
              </div>
            </div>
            <div className="feed-actions">
              <button className="link" onClick={() => prepare(s)}>
                {s.brief ? '核对摘要' : '补充摘要'}
              </button>
              <button
                className="secondary"
                title={risk ? s.reason : product || '由 ADP 判断新闻和商品是否适配'}
                disabled={blocked || risk}
                onClick={() => void d.submit(news, product)}
              >
                {risk ? '暂缓营销' : product ? '按商品分析' : '分析选品'}
              </button>
            </div>
          </article>
        )
      })}
      {rows.length > limit && (
        <button className="link load-headlines" onClick={() => more(limit + 8)}>
          查看更多 · 剩余 {rows.length - limit} 条 <ChevronDown size={14} />
        </button>
      )}
      {!!rows.length && (
        <p className="feed-foot">
          适配提示基于关键词和品类。榜单序号来自各站，话题页需核实原始报道。选定后再提交 ADP。
        </p>
      )}
    </div>
  )
}
export function NewsFinder({ d }: { d: Desk }) {
  const hot = d.source === 'hot',
    manual = d.source === 'manual',
    coze = d.source === 'coze',
    reverse = d.source === 'product'
  const finding = !manual && !coze
  const catalog = d.config?.catalog ?? []
  const chosen = reverse ? catalog.find((p) => p.id === d.sku) : undefined
  const blocked = d.busy || d.job?.status === 'paused'
  const disabled = finding
    ? d.fetching || (reverse ? !chosen : !hot && !d.search.trim())
    : blocked || (manual ? !d.story.title.trim() || !d.config?.adp : !d.keyword.trim())
  const options = catalog.map((p) => (
    <option key={p.id} value={reverse ? p.id : p.label}>
      {p.label} · ¥{p.price}
    </option>
  ))
  return (
    <>
      <div className="row spread sources">
        <div className="mode source-tabs">
          {tabs.map(([key, label, Icon]) =>
            key === 'coze' && !d.config?.coze ? null : (
              <button key={key} aria-pressed={d.source === key} onClick={() => d.setSource(key)}>
                <Icon size={15} />
                {label}
              </button>
            ),
          )}
        </div>
        <span className="muted">
          {d.config?.ops && (hot || finding)
            ? d.config.ops.sources
                .filter(
                  (s) =>
                    s.enabled &&
                    (s.url ||
                      (hot
                        ? ['百度热搜', '今日头条', '腾讯新闻', '搜狐要闻'].includes(s.name)
                        : ['新浪新闻', '中新网'].includes(s.name) ||
                          (s.name === '元宝搜索' && d.config?.yuanbao && d.yuanbao))),
                )
                .map((s) => s.name)
                .join(' · ') || '请在后台启用来源'
            : hot
              ? '百度 · 头条 · 腾讯 · 搜狐'
              : finding
                ? '新浪新闻 · 中新网' + (d.config?.yuanbao && d.yuanbao ? ' · 元宝搜索' : '')
                : manual
                  ? '录入新闻后由腾讯 ADP 分析'
                  : '使用原扣子工作流'}
        </span>
      </div>
      <form
        className="find-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (disabled) return
          if (finding) void d.fetchNews()
          else void d.submit(manual ? d.story : undefined, manual ? d.specified : undefined)
        }}
      >
        {manual || coze ? (
          <label htmlFor="keyword">
            <Radio size={19} />
            {manual ? '新闻标题' : '关键词抓取'}
          </label>
        ) : null}
        {reverse ? (
          <select
            className="text-field product-query"
            aria-label="选择商品找热点"
            value={d.sku}
            onChange={(e) => d.setSku(e.target.value)}
          >
            <option value="">
              {catalog.length
                ? '选择商品，自动扩展使用场景 · ' + catalog.length + ' 件'
                : '尚未加载本机商品表'}
            </option>
            {options}
          </select>
        ) : (
          <div className="search">
            <Search size={17} />
            <input
              id="keyword"
              aria-label={manual ? '新闻标题' : '搜索关键词'}
              maxLength={manual ? 180 : 80}
              placeholder={
                manual
                  ? '输入或粘贴新闻标题'
                  : coze
                    ? '输入扣子工作流关键词'
                    : hot
                      ? '留空抓取多平台热榜，输入关键词可搜索新闻'
                      : '输入关键词，例如咖啡、露营、早餐'
              }
              value={manual ? d.story.title : coze ? d.keyword : hot ? '' : d.search}
              disabled={!finding && d.busy}
              onChange={(e) => {
                if (manual) d.setStory({ ...d.story, title: e.target.value })
                else if (coze) d.setKeyword(e.target.value)
                else {
                  if (hot) d.setSource('keyword')
                  d.setSearch(e.target.value)
                }
              }}
            />
          </div>
        )}
        {finding && !hot && (
          <select
            className="text-field news-days"
            aria-label="时间范围"
            value={d.days}
            onChange={(e) => d.setDays(Number(e.target.value))}
          >
            <option value={1}>近 24 小时</option>
            <option value={3}>近 3 天</option>
            <option value={7}>近 7 天</option>
          </select>
        )}
        <button className="primary" disabled={disabled}>
          {(finding ? d.fetching : d.busy) ? (
            <Spinner />
          ) : finding ? (
            <Search size={16} />
          ) : (
            <Play size={16} />
          )}
          {finding
            ? d.fetching
              ? '检索中'
              : hot
                ? '抓取热点'
                : reverse
                  ? '寻找热点'
                  : '搜索新闻'
            : d.busy
              ? '运行中'
              : '运行工作流'}
        </button>
      </form>
      {finding && !hot && (
        <div className="news-terms">
          {chosen && (
            <>
              <span>检索词</span>
              {productTerms(chosen).map((term) => (
                <b key={term}>{term}</b>
              ))}
            </>
          )}
          {d.config?.yuanbao && (
            <label>
              <input
                type="checkbox"
                checked={d.yuanbao}
                onChange={(e) => d.setYuanbao(e.target.checked)}
              />{' '}
              同时用元宝搜索 · 可能计费
            </label>
          )}
        </div>
      )}
      {manual && (
        <div className="story-fields">
          <input
            className="text-field"
            aria-label="新闻摘要"
            placeholder="新闻摘要（选填，建议补充关键事实）"
            maxLength={600}
            value={d.story.brief}
            onChange={(e) => d.setStory({ ...d.story, brief: e.target.value })}
          />
          <input
            className="text-field"
            aria-label="原文链接"
            placeholder="原文链接（选填）"
            maxLength={600}
            value={d.story.url}
            onChange={(e) => d.setStory({ ...d.story, url: e.target.value })}
          />
          <select
            className="text-field"
            aria-label="指定商品"
            value={d.specified}
            onChange={(e) => d.setSpecified(e.target.value)}
          >
            <option value="">自动选品 · 商品表 {catalog.length} 件</option>
            {options}
          </select>
        </div>
      )}
      {finding && d.newsError && (
        <p role="alert" className="desk-warning">
          {d.newsError}
        </p>
      )}
      {finding && d.feed && <Results d={d} product={chosen?.label} />}
    </>
  )
}
