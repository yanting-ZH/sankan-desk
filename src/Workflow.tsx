import { useState } from 'react'
import {
  ArrowRight,
  BadgeCheck,
  Check,
  CircleCheck,
  CircleAlert,
  Copy,
  Heart,
  MessageCircle,
  PenLine,
  Repeat2,
  SearchX,
  Send,
  ShieldCheck,
  Sparkles,
  WandSparkles,
} from 'lucide-react'
import { products, type Story, type Product } from './catalog'
import {
  defaults,
  draftKey,
  editDraft,
  marketing,
  maxLength,
  styles,
  type Draft,
  type Options,
} from './services'
import { avatar, dateTime, newsPhoto, productPhoto } from './media'
import { Dropdown, SearchBox, Source, Spinner, Switch } from './ui'

type Props = {
  story: Story
  product: Product
  step: number
  name: string
  draft?: Draft
  pending: 'generate' | 'publish' | undefined
  setPending: (job?: 'generate' | 'publish') => void
  go: (s: number) => void
  inform: (msg: string) => void
  select: (id: number) => void
  save: (d: Draft) => void
}

function Topic({ story, go }: Props) {
  return (
    <div className="topic row">
      <img src={newsPhoto(story.image)} alt="" />
      <div>
        <span className="muted row">
          <Source source={story.source} />
          {story.source} · 当前热点
        </span>
        <h3>{story.title}</h3>
      </div>
      <button className="link" onClick={() => go(0)}>
        更换热点
      </button>
    </div>
  )
}
function Picked({ product: p, go }: Props) {
  return (
    <div className="row picked">
      <img src={productPhoto(p.id)} alt="" />
      <div>
        <span className="muted">已选商品</span>
        <h3>
          {p.name} <em>¥{p.price}</em>
        </h3>
      </div>
      <button className="link" onClick={() => go(2)}>
        更换商品
      </button>
    </div>
  )
}
const prices = ['全部价格', '100 元以下', '100–299 元', '300 元及以上']
function Match(props: Props) {
  const { story, product, select, go, step } = props
  const suggested = step === 1
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('全部分类')
  const [price, setPrice] = useState(prices[0])
  const [sort, setSort] = useState('匹配优先')
  const rec = marketing.recommend(story, products)
  const rank = (p: Product) => rec.find((r) => r.product === p)?.score ?? 0
  const items = suggested
    ? rec.map((r) => r.product)
    : products
        .filter(
          (p) =>
            (category === '全部分类' || category === p.category) &&
            [true, p.price < 100, p.price >= 100 && p.price < 300, p.price >= 300][
              prices.indexOf(price)
            ] &&
            [p.name, p.category, ...p.features].join(' ').includes(q.trim()),
        )
        .sort((a, b) =>
          sort === '匹配优先'
            ? rank(b) - rank(a)
            : sort === '价格从低到高'
              ? a.price - b.price
              : b.price - a.price,
        )
  return (
    <div className="flow">
      <div className="panel context">
        <Topic {...props} />
      </div>
      <div className="panel library">
        <div className="row spread library-title">
          <div className="row">
            <h2>{suggested ? '智能推荐' : '商品库'}</h2>
            <span className="count">{items.length}</span>
          </div>
          {suggested ? (
            <span className="muted">按热点相关度排序</span>
          ) : (
            <div className="row filters">
              <SearchBox value={q} onChange={setQ} placeholder="搜索商品或卖点" />
              <Dropdown
                value={category}
                options={['全部分类', ...new Set(products.map((p) => p.category))]}
                onChange={setCategory}
              />
              <Dropdown value={price} options={prices} onChange={setPrice} />
              <Dropdown
                value={sort}
                options={['匹配优先', '价格从低到高', '价格从高到低']}
                onChange={setSort}
              />
            </div>
          )}
        </div>
        <div className={'goods-grid ' + (suggested ? 'suggested' : '')}>
          {items.map((p) => (
            <button
              key={p.id}
              className="goods"
              aria-pressed={product.id === p.id}
              onClick={() => select(p.id)}
            >
              <div className="goods-img">
                <img src={productPhoto(p.id)} alt={p.name} />
                {rank(p) > 0 && (
                  <span>
                    <Sparkles size={13} />
                    {rank(p)}% 匹配
                  </span>
                )}
              </div>
              <div className="goods-info">
                <h3>{p.name}</h3>
                <div className="features">
                  {p.features.map((f) => (
                    <span key={f}>{f}</span>
                  ))}
                </div>
                <div className="row spread">
                  <em>¥{p.price}</em>
                  <span className="select-mark">{product.id === p.id && <Check size={15} />}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
        {!items.length && (
          <div className="empty">
            <SearchX />
            <h3>没有符合条件的商品</h3>
            <button
              className="link"
              onClick={() => {
                setQ('')
                setCategory('全部分类')
                setPrice(prices[0])
              }}
            >
              重置筛选条件
            </button>
          </div>
        )}
      </div>
      <div className="panel selection-bar row spread">
        <div className="row">
          <img src={productPhoto(product.id)} alt="" />
          <div>
            <span className="muted">已选商品</span>
            <h3>
              {product.name} <em>¥{product.price}</em>
            </h3>
          </div>
        </div>
        <div className="row actions">
          {suggested && (
            <button className="secondary" onClick={() => go(3)}>
              直接创作文案
            </button>
          )}
          <button className="primary" onClick={() => go(suggested ? 2 : 3)}>
            {suggested ? '下一步 · 匹配商品' : '确认商品并创作文案'} <ArrowRight size={17} />
          </button>
        </div>
      </div>
    </div>
  )
}
async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    const el = document.createElement('textarea')
    el.value = value
    el.style.cssText = 'position:fixed;top:-1000px'
    document.body.append(el)
    el.select()
    try {
      if (!document.execCommand('copy')) throw new Error()
    } finally {
      el.remove()
    }
  }
}
function Compose(props: Props) {
  const { story, product, draft: d, save, go, inform } = props
  const [options, set] = useState<Options>(d?.options ?? defaults)
  const busy = props.pending === 'generate'
  const current = d?.versions[d.active] ?? ''
  async function generate() {
    if (props.pending) return
    props.setPending('generate')
    try {
      const round = (d?.round ?? 0) + 1
      const versions = await marketing.generate({ story, product, round, options })
      save({ versions, round, options, approved: false, active: 0, updated: Date.now() })
    } catch {
      inform('生成失败，请稍后重试')
    } finally {
      props.setPending()
    }
  }
  return (
    <div className="create-grid">
      <div className="panel settings flow-card">
        <h2>创作设置</h2>
        <Topic {...props} />
        <Picked {...props} />
        <h3>文案风格</h3>
        <div className="chips">
          {styles.map((style) => (
            <button
              key={style}
              onClick={() => set({ ...options, style })}
              aria-pressed={options.style === style}
            >
              {style}
            </button>
          ))}
        </div>
        <h3>文案元素</h3>
        {(
          [
            ['topic', '话题标签'],
            ['emoji', 'Emoji 表情'],
            ['price', '展示商品价格'],
          ] as const
        ).map(([key, label]) => (
          <div className="row spread option" key={key}>
            {label}
            <Switch
              label={label}
              active={options[key]}
              toggle={() => set({ ...options, [key]: !options[key] })}
            />
          </div>
        ))}
        <button className="primary next" disabled={busy} onClick={generate}>
          {busy ? <Spinner /> : <WandSparkles size={18} />}
          {busy ? '生成中…' : d ? '重新生成文案' : '生成文案'}
        </button>
      </div>
      <div className="panel editor flow-card">
        <div className="row spread">
          <h2>微博文案</h2>
          <button
            className="secondary"
            disabled={busy || !current.trim()}
            onClick={async () => {
              try {
                await copyText(current)
                inform('文案已复制')
              } catch {
                inform('浏览器无法访问剪贴板，请选中文字手动复制')
              }
            }}
          >
            <Copy size={16} />
            一键复制
          </button>
        </div>
        {busy ? (
          <div className="empty loading" role="status">
            <Spinner size={37} />
            <h3>正在生成 3 个版本的微博文案…</h3>正在结合热点和商品卖点
          </div>
        ) : d ? (
          <>
            <div className="tab-group versions">
              {d.versions.map((_, i) => (
                <button
                  key={i}
                  aria-pressed={i === d.active}
                  onClick={() => {
                    if (i !== d.active)
                      save({ ...d, active: i, approved: false, sent: undefined, updated: Date.now() })
                  }}
                >
                  版本 {i + 1}
                </button>
              ))}
            </div>
            <textarea
              aria-label="微博文案"
              maxLength={maxLength}
              value={current}
              onChange={(e) => save(editDraft(d, e.target.value))}
            />
            <div className="row spread muted">
              <span>已自动保存 · 可直接编辑</span>
              <span>
                {current.length} / {maxLength}
              </span>
            </div>
          </>
        ) : (
          <div className="empty">
            <Sparkles />
            <h3>等待生成文案</h3>点击「生成文案」，获取 3 个可编辑版本
          </div>
        )}
        <div className="editor-actions">
          <button disabled={busy || !current.trim()} className="primary next" onClick={() => go(4)}>
            下一步 · 审核并发送 <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </div>
  )
}

function Review(props: Props) {
  const { story, product, draft: d, name, go, save, inform } = props
  const sending = props.pending === 'publish'
  if (!d)
    return (
      <div className="panel empty missing">
        <PenLine />
        <h2>当前热点和商品还没有文案</h2>
        <button className="primary" onClick={() => go(3)}>
          前往创作文案 <ArrowRight size={17} />
        </button>
      </div>
    )
  const text = d.versions[d.active]
  const warnings = marketing.review(text)
  async function publish(draft: Draft) {
    if (!draft.approved || draft.sent || sending || warnings.length) return
    props.setPending('publish')
    try {
      const sent = await marketing.publish({ story, product, text })
      save({ ...draft, sent, updated: sent })
      inform('微博已模拟发送')
    } catch {
      inform('模拟发送失败，请重试')
    } finally {
      props.setPending()
    }
  }
  return (
    <div className="flow review">
      <div className="panel context">
        <Topic {...props} />
      </div>
      <div className="review-grid">
        <div className="panel flow-card preview">
          <div className="row spread">
            <h2>微博预览</h2>
            <span className="muted">版本 {d.active + 1}</span>
          </div>
          <article>
            <div className="row profile">
              <img src={avatar} alt="" />
              <div>
                <h3 className="row">
                  {name}
                  <BadgeCheck size={17} fill="#ffad26" color="#fff" />
                </h3>
                <span className="muted">{d.sent ? dateTime(d.sent) : '刚刚'}　来自 微博网页版</span>
              </div>
            </div>
            <div className="post">
              {text.split(/(#[^#\n]+#)/g).map((s, i) => (i % 2 ? <span key={i}>{s}</span> : s))}
            </div>
            <div className="row post-product">
              <img src={productPhoto(product.id)} alt="" />
              <div>
                <h3>{product.name}</h3>
                <em>¥{product.price}</em>
              </div>
            </div>
            <footer>
              <span>
                <Repeat2 />
                转发
              </span>
              <span>
                <MessageCircle />
                评论
              </span>
              <span>
                <Heart />赞
              </span>
            </footer>
          </article>
        </div>
        <div className="panel flow-card approval">
          <div className="row spread">
            <h2>合规审核</h2>
            <span className={'state ' + (d.approved ? 'approved' : '')}>
              {d.sent ? '已发送' : d.approved ? '已通过' : '未审核'}
            </span>
          </div>
          <div className="rules">
            <h3 className="row">
              <ShieldCheck size={19} />
              文案检查
            </h3>
            {warnings.length ? (
              warnings.map((w) => (
                <p key={w} className="row error">
                  <CircleAlert size={17} />
                  {w}
                </p>
              ))
            ) : (
              <>
                <p className="row">
                  <CircleCheck size={17} />
                  字数符合要求（{text.length} / {maxLength}）
                </p>
                <p className="row">
                  <CircleCheck size={17} />
                  未发现预设敏感词和联系方式
                </p>
              </>
            )}
          </div>
          <p className="muted">
            仅使用本地示例规则。请人工核对新闻来源、商品卖点、价格及文案表述后再通过审核。
          </p>
          <div className="approval-actions">
            {d.sent ? (
              <div className="success">
                <CircleCheck />
                <h3>已模拟发送</h3>
                {dateTime(d.sent)}
              </div>
            ) : (
              <>
                <button className="secondary next" disabled={sending} onClick={() => go(3)}>
                  <PenLine size={16} />
                  返回修改
                </button>
                {!d.approved && (
                  <button
                    className="primary next"
                    disabled={warnings.length > 0}
                    onClick={() => save({ ...d, approved: true, updated: Date.now() })}
                  >
                    <Check size={17} />
                    审核通过
                  </button>
                )}
                <button
                  className="primary next"
                  disabled={!d.approved || sending || !!warnings.length}
                  onClick={() => publish(d)}
                >
                  {sending ? <Spinner /> : <Send size={17} />}
                  {sending ? '模拟发送中…' : '一键发送'}
                </button>
              </>
            )}
            <p className="muted">仅模拟发布，不会发送至真实微博</p>
            {d.sent && (
              <button className="secondary next" onClick={() => go(0)}>
                返回新闻抓取
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
export function Workflow(props: Props) {
  if (props.step < 3) return <Match key={props.step} {...props} />
  if (
    (props.step === 3 && props.pending === 'publish') ||
    (props.step === 4 && props.pending === 'generate')
  ) {
    return (
      <div className="panel empty missing" role="status">
        <Spinner />
        <h3>{props.pending === 'publish' ? '正在模拟发送微博…' : '正在生成微博文案…'}</h3>
      </div>
    )
  }
  const key = draftKey(props.story, props.product)
  return props.step === 3 ? <Compose key={key} {...props} /> : <Review key={key} {...props} />
}
