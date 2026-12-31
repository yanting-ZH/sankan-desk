import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleDot,
  Cloud,
  Copy,
  History,
  Newspaper,
  PackageSearch,
  Star,
} from 'lucide-react'
import { dateTime } from '../media'
import { common, label, resolveGoods } from '../lib/bundle'
import { Plan } from './Plan'
import '../ops.css'
import { Spinner, SearchBox } from '../ui'
import {
  channels,
  labels,
  decisionText,
  show,
  safeHttp,
  getCopy,
  sourceName,
  percent,
  busyFilm,
  type Channel,
  type Entry,
} from './model'
import type { Desk } from './useDesk'
import { NewsFinder } from './NewsFinder'
import { Publishing } from './Publishing'

export type ViewProps = {
  desk: Desk
  go: (s: number) => void
  step: number
  name: string
  inform: (s: string) => void
}
const titles = ['新闻抓取', '建议匹配商品', '匹配商品', '创作文案', '审核并发送']
const samplePhoto = (entry: Entry) => '/demo/coffee-0' + (((entry.card.index - 1) % 3) + 1) + '.jpg'
const stamp = (e: Entry) => (e.sample ? '演示样例' : dateTime(e.created))
function State({ entry: e, c }: { entry: Entry; c: Channel }) {
  const status = e.plan
    ? common(e.plan).includes(c)
      ? 'recommended'
      : 'skipped'
    : e.card[c].decision.status
  return <span className={'decision ' + status}>{decisionText[status]}</span>
}
function SourceLink({ entry: e }: { entry: Entry }) {
  const link = safeHttp(e.card.newsLink)
  return !e.sample && link ? (
    <a className="link source-link" href={link} target="_blank" rel="noopener noreferrer">
      查看新闻原文 <ArrowUpRight size={14} />
    </a>
  ) : (
    <span className="muted">{e.sample ? '示例新闻 · 仅供演示' : '未提供有效原文链接'}</span>
  )
}
function Cover({ entry: e }: { entry: Entry }) {
  return e.sample ? (
    <img className="coffee" src={samplePhoto(e)} alt="" />
  ) : (
    <span className="coze-cover">
      <Newspaper size={25} />
    </span>
  )
}

export function DeskSide({ desk: d, open }: { desk: Desk; open: () => void }) {
  return (
    <div className="auto-box desk-side">
      <button onClick={open}>
        <Cloud size={17} />
        服务状态
        <ChevronRight size={15} />
      </button>
      {['腾讯 ADP', 'MiniMax'].map((label, i) => {
        const ready = i ? d.config?.mini : d.config?.adp
        return (
          <p key={label}>
            {label}
            <span className={ready ? 'good' : ''}>
              {ready ? '已配置' : d.config ? '未配置' : '检查中'}
            </span>
          </p>
        )
      })}
    </div>
  )
}
export function DeskDialog({ desk: d, modal, go }: { desk: Desk; modal: string; go: ViewProps['go'] }) {
  const drafts = d.entries
    .flatMap((e) => channels.flatMap((c) => (e.edits[c] ? [{ e, c, copy: getCopy(e, c) }] : [])))
    .sort((a, b) => b.copy.updated - a.copy.updated)
  if (modal === '个人中心') return null
  if (modal === '服务状态')
    return (
      <div className="modal-content">
        <h3>腾讯 ADP 草稿 · {d.config?.adp ? '已配置' : '未配置'}</h3>
        <p>
          已载入 {d.config?.catalog.length ?? 0}{' '}
          件商品。从热榜、关键词搜索、商品找热点中选择或手动录入新闻后，确认运行才会调用模型。每 5
          秒查询一次，10 分钟后可手动续查。
        </p>
        <h3>元宝搜索 · {d.config?.yuanbao ? '已配置' : '未配置'}</h3>
        <p>
          公开检索默认使用新浪新闻和中新网。配置服务密钥后，可在关键词和商品检索中勾选元宝搜索。每次调用都需确认。
        </p>
        <a
          className="link"
          href="https://console.cloud.tencent.com/wsapi/apikey"
          target="_blank"
          rel="noopener noreferrer"
        >
          管理元宝搜索 APIKEY <ArrowUpRight size={14} />
        </a>
        <h3>扣子工作流 · {d.config?.coze ? '已配置' : '未配置'}</h3>
        <p>可切换至扣子按原方式运行，历史任务仍使用原服务查询。</p>
        <h3>MiniMax · {d.config?.mini ? '已配置' : '未配置'}</h3>
        <p>在推荐的小红书与短视频稿件内生成媒体。需手动确认调用，可能产生费用。</p>
        <p className="muted">配置状态仅表明服务端有相应参数。授权、余额和实际可用性以调用结果为准。</p>
      </div>
    )
  if (modal === '使用指南')
    return (
      <div className="modal-content guide">
        {[
          '浏览热榜、搜索关键词、选择商品找热点或手动录入新闻，选定后提交腾讯 ADP。咖啡豆样例可免费走完流程。',
          '查看候选商品、推荐理由与适用渠道。没有合适商品时可以换新闻或指定商品复核。',
          '选择一件商品，勾选一个、两个或全部适用渠道。',
          '设置主打语调并为各渠道独立勾选风格，按需生成和复制。各渠道按发布格式独立校验与返工。',
          '核实原文、商品及审核清单，确认后模拟发送。',
        ].map((p, i) => (
          <div key={p}>
            <b>
              {i + 1}. {titles[i]}
            </b>
            <p>{p}</p>
          </div>
        ))}
        <p>草稿和任务记录保存在当前浏览器。切换至「热点演示」可体验模拟热榜和选品库。</p>
      </div>
    )
  if (modal === '消息通知')
    return (
      <div className="modal-content guide">
        <h3>{d.job ? '最近任务 · ' + d.job.keyword : '暂无真实工作流任务'}</h3>
        <p>{d.job?.note || (d.busy ? '正在查询任务' : '点击「运行工作流」后可查看进度。')}</p>
        {drafts.map(({ e, c, copy }) =>
          copy.versions
            .filter((v) => v.sent)
            .map((v) => (
              <p key={e.uid + c + v.sent}>
                {dateTime(v.sent!)} · {labels[c]}已模拟发送 · {e.card.newsTitle}
              </p>
            )),
        )}
      </div>
    )
  if (modal === '我的收藏')
    return (
      <div className="modal-content saved-list">
        {!d.entries.some((e) => e.favorite) && (
          <div className="empty">
            <Star />
            暂无收藏
          </div>
        )}
        {d.entries
          .filter((e) => e.favorite)
          .map((e) => (
            <div className="row" key={e.uid}>
              <button
                onClick={() => {
                  d.choose(e)
                  go(0)
                }}
              >
                <Cover entry={e} />
                {e.card.newsTitle}
              </button>
              <button aria-label="取消收藏" className="icon-btn saved" onClick={() => d.star(e)}>
                <Star size={17} fill="currentColor" />
              </button>
            </div>
          ))}
      </div>
    )
  return (
    <div className="modal-content saved-list">
      {!drafts.length && (
        <div className="empty">
          <History />
          编辑稿件后会出现在这里
        </div>
      )}
      {drafts.map(({ e, c, copy }) => {
        const v = copy.versions[copy.active]
        return (
          <button
            key={e.uid + c}
            onClick={() => {
              d.choose(e, c)
              go(v.approved ? 4 : 3)
            }}
          >
            <Cover entry={e} />
            <div>
              <b>{e.card.newsTitle}</b>
              <p>
                {labels[c]} · {v.sent ? '已模拟发送' : v.approved ? '已通过' : '未审核'} ·{' '}
                {sourceName(e)}
              </p>
              <p>{dateTime(copy.updated)}</p>
            </div>
            <ChevronRight size={16} />
          </button>
        )
      })}
    </div>
  )
}
function Task({ desk: d }: { desk: Desk }) {
  const j = d.job
  return (
    <section className="panel task">
      <NewsFinder d={d} />
      {j && (
        <div className={'status-line ' + j.status} role="status">
          <div>
            <strong>{j.keyword}</strong> ·{' '}
            {d.busy
              ? (j.status === 'submitting'
                  ? '正在提交'
                  : j.provider === 'adp'
                    ? '腾讯 ADP 正在分析'
                    : '正在查询扣子任务') +
                '，已等待 ' +
                d.elapsed +
                ' 秒'
              : j.note}
            {j.id && <small>任务编号 {j.id}</small>}
          </div>
          {d.busy && j.id && (
            <button className="link" onClick={d.pause}>
              暂停查询
            </button>
          )}
          {j.status === 'paused' && (
            <button className="link" onClick={d.resume}>
              继续查询
            </button>
          )}
          {!d.busy && (
            <button
              className="link"
              onClick={() => {
                if (j.status !== 'paused' || confirm('移除本地任务编号后无法继续查询。确定移除吗？'))
                  d.update({ job: undefined })
              }}
            >
              {j.status === 'paused' ? '移除任务' : '关闭'}
            </button>
          )}
        </div>
      )}
      {d.error && <p className="desk-warning">{d.error}</p>}
    </section>
  )
}

function Discover({ desk: d, go }: ViewProps) {
  const [q, set] = useState('')
  const e = d.item
  const rows = d.entries.filter((e) =>
    [
      e.keyword,
      e.card.newsTitle,
      e.plan ? label(resolveGoods(e.plan, d.config?.catalog || [])) : '',
      ...channels.map((c) => e.card[c].product),
    ]
      .join(' ')
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  )
  if (!e)
    return (
      <div className="panel empty">
        {d.loading ? <Spinner /> : <Newspaper />} {d.loading ? '正在载入工作台' : '输入关键词获取新闻'}
      </div>
    )
  return (
    <div className="desk-results">
      <div className="panel desk-list">
        <div className="row spread block-title">
          <div className="row">
            <h2>分析记录</h2>
            <span className="count">{rows.length}</span>
          </div>
          <SearchBox value={q} onChange={set} placeholder="搜索标题或商品" />
        </div>
        {rows.map((row, i) => {
          const selected = row.uid === e.uid
          return (
            <button
              key={row.uid}
              aria-pressed={selected}
              className="desk-entry"
              onClick={() => {
                d.choose(row)
                if (innerWidth < 841)
                  document.querySelector('.desk-detail')?.scrollIntoView({ behavior: 'smooth' })
              }}
            >
              <span className="rank">{i + 1}</span>
              <Cover entry={row} />
              <div>
                <strong>{row.card.newsTitle}</strong>
                <p>
                  {sourceName(row)} · {row.provider === 'adp' ? stamp(row) : row.keyword} ·{' '}
                  {row.plan
                    ? common(row.plan).length
                    : channels.filter((c) => row.card[c].decision.status === 'recommended').length}{' '}
                  个推荐渠道
                  {row.plan?.extras?.length ? ' · ' + (row.plan.extras.length + 1) + ' 件组合' : ''}
                </p>
              </div>
              {row.favorite ? (
                <Star size={15} className="saved" fill="currentColor" />
              ) : (
                <ChevronRight size={16} />
              )}
            </button>
          )
        })}
        {!rows.length && (
          <div className="empty">
            没有找到相关结果
            <button className="link" onClick={() => set('')}>
              清除搜索
            </button>
          </div>
        )}
        <div className="desk-note">
          按生成时间排列 · {d.entries.filter((e) => !e.sample).length} 条工作流结果，
          {d.entries.filter((e) => e.sample).length} 条演示样例
        </div>
      </div>
      <section className="panel flow-card desk-detail">
        <div className="row spread">
          <h2>热点详情</h2>
          <button className={'favorite ' + (e.favorite ? 'saved' : '')} onClick={() => d.star(e)}>
            <Star size={16} fill={e.favorite ? 'currentColor' : 'none'} />
            {e.favorite ? '已收藏' : '收藏'}
          </button>
        </div>
        {e.sample && <Cover entry={e} />}
        <h2>{e.card.newsTitle}</h2>
        {e.brief && <p className="story-brief">{e.brief}</p>}
        <div className="row spread">
          <span className="muted">{e.sample ? '关键词 · ' + e.keyword : stamp(e)}</span>
          <SourceLink entry={e} />
        </div>
        <div className="channel-summary">
          {channels.map((c) => (
            <div key={c}>
              <b>{labels[c]}</b>
              <span>
                {(e.plan
                  ? common(e.plan).includes(c)
                    ? label(resolveGoods(e.plan, d.config?.catalog || []))
                    : ''
                  : show(e.card[c].product)) || '无推荐商品'}
              </span>
              <State entry={e} c={c} />
            </div>
          ))}
        </div>
        <button className="primary next" onClick={() => go(1)}>
          下一步 · 建议匹配商品 <ArrowRight size={18} />
        </button>
      </section>
    </div>
  )
}
function Recommend({ desk: d, go }: ViewProps) {
  const e = d.item
  return (
    <section className="panel flow-card recommend">
      <div className="row spread">
        <h2>各渠道推荐决策</h2>
        <span className="muted">{sourceName(e)}</span>
      </div>
      <div className="recommendations">
        {channels.map((c) => {
          const pkg = e.card[c],
            skip = pkg.decision.status === 'skipped'
          const product = e.provider === 'adp' && d.config?.catalog.find((p) => p.label === pkg.product)
          return (
            <button
              className="channel-card"
              key={c}
              aria-pressed={d.channel === c}
              onClick={() => d.choose(e, c)}
            >
              <div className="row spread">
                <b>{labels[c]}</b>
                <State entry={e} c={c} />
              </div>
              <h3>{show(pkg.product) || '暂无推荐商品'}</h3>
              {product && (
                <p className="sku-info">
                  ¥{product.price} · {product.category} · {product.detail}
                </p>
              )}
              <p>{pkg.decision.reason || pkg.decision.raw || '工作流未提供决策说明'}</p>
              <h4>{c === 'weibo' ? '商品依据' : '事实依据'}</h4>
              <p>{show(c === 'weibo' ? e.card.weibo.basis : e.card[c].factBasis) || '未提供'}</p>
              {product && (
                <>
                  <h4>商品表 · 内部参考</h4>
                  <p>
                    退货率 {percent(product.returns)}　毛利率 {percent(product.margin)}
                  </p>
                </>
              )}
              {!product && c === 'weibo' && show(e.card.weibo.metrics) && (
                <>
                  <h4>经营指标</h4>
                  <p>{e.card.weibo.metrics}</p>
                </>
              )}
              <span className="channel-mark">
                {skip ? '已跳过该渠道' : d.channel === c ? '已选择' : '选择此渠道'}
                {d.channel === c && <Check size={16} />}
              </span>
            </button>
          )
        })}
      </div>
      <div className="desk-end">
        <button
          className="primary"
          disabled={e.card[d.channel].decision.status === 'skipped'}
          onClick={() => go(2)}
        >
          下一步 · 匹配商品 <ArrowRight size={17} />
        </button>
      </div>
    </section>
  )
}
function Binding({ desk: d, go }: ViewProps) {
  const e = d.item,
    c = d.channel,
    copy = getCopy(e, c),
    base = show(e.card[c].product)
  const [value, set] = useState(copy.product)
  const [query, search] = useState('')
  const catalog = e.provider === 'adp' ? (d.config?.catalog ?? []) : []
  const options = [
    ...new Set([
      base,
      copy.product,
      ...catalog.map((p) => p.label),
      ...d.entries
        .filter((o) => !catalog.length && o.sample === e.sample && o.provider === e.provider)
        .flatMap((o) =>
          channels.map((k) => (o.card[k].decision.status === 'skipped' ? '' : show(o.card[k].product))),
        ),
    ]),
  ].filter((s) => {
    const p = catalog.find((p) => p.label === s)
    return (
      s &&
      [s, p?.id, p?.category, p?.detail].join(' ').toLowerCase().includes(query.trim().toLowerCase())
    )
  })
  const changed = value.trim() !== copy.product
  const selected = catalog.find((p) => p.label === value.trim())
  return (
    <div className="desk-results">
      <section className="panel flow-card">
        <div className="row spread">
          <h2>候选商品 {catalog.length > 0 && <span className="count">{options.length}</span>}</h2>
          <SearchBox
            value={query}
            onChange={search}
            placeholder={catalog.length ? '搜索商品、分类或编号' : '搜索已返回商品'}
          />
        </div>
        <p className="muted">
          {catalog.length
            ? '商品表参考价 · 请在发布前核实库存和价格'
            : '来自' + (e.sample ? '样例' : '工作流') + '的商品名称，可在右侧手动填写。'}
        </p>
        <div className="candidates">
          {options.map((product) => {
            const p = catalog.find((p) => p.label === product)
            return (
              <button key={product} aria-pressed={value === product} onClick={() => set(product)}>
                <PackageSearch />
                <span>
                  {product}
                  {p && (
                    <small className="sku-detail">
                      {p.id} · {p.category} · ¥{p.price} · {p.detail}
                    </small>
                  )}
                </span>
                {product === base && <small>本条推荐</small>}
                {product === value && <Check size={18} />}
              </button>
            )
          })}
          {!options.length && <p className="muted">无匹配商品</p>}
        </div>
      </section>
      <section className="panel flow-card bind">
        <h2>绑定商品 · {labels[c]}</h2>
        <label>
          商品名称
          <input
            className="text-field"
            value={value}
            onChange={(event) => set(event.target.value)}
            placeholder="输入商品名称或型号"
          />
        </label>
        <p>{base ? '原始推荐商品为「' + base + '」。' : '当前渠道未返回推荐商品。'}</p>
        {selected && (
          <p className="sku-info">
            {selected.category} · ¥{selected.price} · {selected.detail}
          </p>
        )}
        {value.trim() !== base && (
          <p className="desk-warning">
            {selected ? '可在下一步按新商品生成文案。' : '表外商品仅支持手动写稿。'}
            原稿与媒体建议仍保留在原记录中。
          </p>
        )}
        {base && (
          <button className="link" onClick={() => set(base)}>
            恢复推荐商品
          </button>
        )}
        <button
          className="primary next"
          disabled={!value.trim() || busyFilm(e.film) || e.images.some((i) => i?.status === 'loading')}
          onClick={() => {
            if (changed || !e.edits[c]) d.bind(value)
            go(3)
          }}
        >
          确认商品并创作文案 <ArrowRight size={17} />
        </button>
      </section>
    </div>
  )
}

export function Workspace(props: ViewProps) {
  const { desk: d, step, go } = props
  const e = d.item,
    c = d.channel
  return (
    <main className="studio">
      <div className="page-title row spread">
        <div className="row title-info">
          <h1>{titles[step]}</h1>
          <span className="last-time">
            <i className={(d.source === 'coze' ? d.config?.coze : d.config?.adp) ? '' : 'paused'} />
            {d.busy
              ? '工作流运行中'
              : step === 0
                ? d.source === 'coze'
                  ? '扣子工作流'
                  : '腾讯 ADP 工作流'
                : e?.sample
                  ? '演示样例'
                  : d.channel && labels[c]}
          </span>
        </div>
        {step > 0 ? (
          <button className="secondary" onClick={() => go(step - 1)}>
            上一步
          </button>
        ) : (
          <span className="muted">手动运行 · 按渠道独立审核</span>
        )}
      </div>
      {d.progress && (!e?.plan || step < 3) && (
        <div className="working" role="status">
          <Spinner /> 正在创作 {d.progress}
        </div>
      )}
      {d.busy && (
        <div className="working" role="status">
          <Spinner /> {d.job?.rewrite ? '正在重新生成' : '正在分析热点并匹配商品'} · 已等待 {d.elapsed}{' '}
          秒 {d.job?.id && <button onClick={d.pause}>暂停本地查询</button>}
        </div>
      )}
      {step > 0 && ['paused', 'error'].includes(d.job?.status || '') && (
        <button className="desk-warning" onClick={() => go(0)}>
          {d.job?.note} · 返回任务
        </button>
      )}
      {d.storageError && (
        <p className="desk-warning">浏览器存储不可用或空间不足。请复制重要稿件后再刷新。</p>
      )}
      <div className="flow">
        {step === 0 ? (
          <>
            <Task desk={d} />
            <Discover {...props} />
          </>
        ) : !e ? (
          <div className="panel empty">
            尚未选择热点
            <button className="primary" onClick={() => go(0)}>
              返回新闻抓取
            </button>
          </div>
        ) : (
          <>
            <div className="panel context">
              <div className="topic row">
                <Cover entry={e} />
                <div>
                  <SourceLink entry={e} />
                  <h3>{e.card.newsTitle}</h3>
                </div>
                <button className="link" onClick={() => go(0)}>
                  更换热点
                </button>
              </div>
              {!e.plan && step >= 2 && (
                <div className="channel-tabs">
                  {channels.map((k) => (
                    <button key={k} aria-pressed={k === c} onClick={() => d.choose(e, k)}>
                      {labels[k]} <State entry={e} c={k} />
                    </button>
                  ))}
                </div>
              )}
            </div>
            {e.plan ? (
              d.config?.ops ? (
                <Plan key={e.uid} {...props} />
              ) : (
                <Spinner />
              )
            ) : step === 1 ? (
              <Recommend {...props} />
            ) : e.card[c].decision.status === 'skipped' ? (
              <div className="empty panel">
                <CircleDot />
                <h2>已跳过{labels[c]}</h2>
                {e.card[c].decision.reason || '工作流判定为不推荐'}
                <button className="link" onClick={() => go(1)}>
                  查看其他渠道
                </button>
              </div>
            ) : step === 2 ? (
              <Binding key={e.uid + c} {...props} />
            ) : (
              <Publishing key={e.uid + c} {...props} />
            )}
            {!e.plan && (
              <details className="panel raw">
                <summary>原始工作流卡片</summary>
                <button className="secondary" onClick={() => d.copy(e.card.raw)}>
                  <Copy size={15} />
                  复制原始资料
                </button>
                <pre>{e.card.raw}</pre>
              </details>
            )}
          </>
        )}
      </div>
    </main>
  )
}
