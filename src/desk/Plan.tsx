import { useState, useEffect } from 'react'
import { common, ids, label, resolveGoods, validateGroup, missingGoods } from '../lib/bundle'
import { Spinner } from '../ui'
import { keys, names, type Key, type Match } from '../lib/ops'
import { check, evaluate } from '../lib/quality'
import { generator } from '../lib/inference'
import { parseContentCard } from '../lib/workflow-output'
import type { Product } from '../lib/adp-data'
import { auditText, getCopy, sourceCopy, issues, checks, type Entry } from './model'
import type { ViewProps } from './Workspace'
import { Publishing } from './Publishing'
export function ProductCard({ p }: { p: Product }) {
  return (
    <div className="sku-card">
      <span style={{ background: 'linear-gradient(140deg,' + (p.color || '#e1edff') + ',#fafcff)' }}>
        {p.icon || (p.category === '食品' ? '☕' : '🎁')}
      </span>
      <div>
        <b>{p.name}</b>{' '}
        <small>
          {p.category} · {p.id}
        </small>
        <p>
          {p.detail.split(/[，、]/).map((x, i) => (
            <em key={i}>{x}</em>
          ))}
        </p>
        <strong>¥{p.price}</strong> {p.original && +p.original > +p.price && <del>¥{p.original}</del>}
      </div>
    </div>
  )
}
export function material(e: Entry, p: Product) {
  return {
    title: e.card.newsTitle,
    url: e.card.newsLink,
    brief: e.brief,
    product: p,
    tags: e.plan!.tags,
    tone: e.plan!.tone,
  }
}
function pack(e: Entry, product: string, k: Key, text: string) {
  const part = '推荐决策：推荐\n推荐商品：' + product + '\n' + (k === 'weibo' ? '微博文案：' : '') + text
  const card = parseContentCard(
    e.card.raw.split('-----')[0] +
      '\n----- ' +
      names[k] +
      '发布包 -----\n' +
      part +
      '\n----- 统一审核清单 -----\n1. 核验新闻事实与来源\n2. 核验商品价格和卖点\n3. 核验合规风险和素材授权',
  )
  return { card, part }
}
export function Plan(props: ViewProps) {
  const { desk: d, step, go, inform } = props
  const e = d.item,
    c = d.channel,
    plan = e.plan!,
    cfg = d.config!.ops!,
    catalog = d.config!.catalog
  const [q, search] = useState(''),
    [message, tell] = useState('')
  const { progress, setProgress } = d
  const [seconds, tick] = useState(0)
  useEffect(() => {
    if (!progress) return
    tick(0)
    const t = setInterval(() => tick((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [progress])
  const options = plan.matches.filter((m) => catalog.some((p) => p.id === m.id))
  const p = catalog.find((x) => x.id === plan.sku),
    match = options.find((m) => m.id === plan.sku)
  const patch = (changes: Partial<typeof plan>) =>
    d.edit(e.uid, (old) => ({ ...old, plan: { ...old.plan!, ...changes } }))
  const styles = (k: Key) =>
    (plan.styles[k] ?? [cfg.styles[0].name]).filter((s) => cfg.styles.some((f) => f.name === s))
  const group = resolveGoods(plan, catalog)
  const combined = label(group)
  const available = common(plan)
  const unavailable = group.length !== ids(plan).length || !!validateGroup(group) || !available.length
  const data = p ? { ...material(e, p), extras: group.slice(1) } : undefined
  function choose(m: Match, extras: string[] = m.id === plan.sku ? plan.extras || [] : []) {
    const next = { ...plan, sku: m.id, extras }
    const channels = common(next)
    const changed = m.id !== plan.sku || ids(plan).join('|') !== ids(next).join('|')
    const selected = plan.selected.filter((k) => channels.includes(k))
    const nextPlan = {
      ...next,
      selected,
      tags: m.id === plan.sku ? plan.tags : '#' + catalog.find((x) => x.id === m.id)?.name + '#',
    }
    const channel = selected[0] || channels[0] || 'weibo'
    if (changed && Object.keys(e.edits).length) {
      const draft: Entry = {
        ...e,
        uid: crypto.randomUUID(),
        created: Date.now(),
        edits: {},
        images: [],
        film: { status: 'idle' },
        favorite: false,
        card: parseContentCard(e.card.raw.split('-----')[0]),
        plan: nextPlan,
      }
      d.update({ entries: [draft, ...d.entries], selected: draft.uid, channel })
      inform('已另建创意，原稿和审核记录已保留')
    } else {
      patch(nextPlan)
      d.choose(e, channel)
    }
  }
  function select(selected: Key[]) {
    patch({ selected })
    if (selected.length && !selected.includes(c)) d.choose(e, selected[0])
  }
  const tasks = plan.selected.flatMap((k) => styles(k).map((s) => ({ k, s })))
  async function create(batch: typeof tasks, fix = false) {
    if (
      !p ||
      !data ||
      unavailable ||
      !batch.length ||
      progress ||
      batch.some((t) => !available.includes(t.k))
    )
      return
    if (
      e.images.some((s) => s?.status === 'loading') ||
      ['polling', 'creating'].includes(e.film.status)
    ) {
      tell('请等待媒体任务完成')
      return
    }
    if (batch.some((t) => t.k === 'weibo') && !/#[^#\n]+#/.test(plan.tags)) {
      tell('请为微博填写 #话题#')
      return
    }
    const max = fix
      ? 1
      : batch.length * (1 + Number(cfg.rules.review) + (cfg.rules.auto ? cfg.rules.rounds : 0))
    if (
      cfg.model.mode !== 'mock' &&
      !confirm(
        '本次处理 ' +
          batch.length +
          ' 份稿件，含评审与返工最多 ' +
          max +
          ' 次模型请求，可能产生费用。继续吗？',
      )
    )
      return
    let done = 0
    const failures: string[] = []
    for (const { k, s } of batch) {
      setProgress(names[k] + ' · ' + s + '　' + ++done + ' / ' + batch.length)
      try {
        const copy = getCopy(e, k)
        const report = await evaluate(
          fix ? { ...cfg, rules: { ...cfg.rules, auto: true, rounds: 1, review: false } } : cfg,
          data,
          cfg.styles.find((f) => f.name === s)?.prompt || s,
          generator(cfg),
          fix ? auditText(e, k, copy) : '',
          k,
        )
        const { card, part } = pack(e, combined, k, report.text)
        const text = sourceCopy(card, k) || report.text
        if (fix && !report.rounds.some((r) => r.accepted)) {
          failures.push('没有更优修改，保留原稿')
          continue
        }
        d.edit(e.uid, (old) => {
          const versions = [
            ...(old.edits[k]?.versions || []),
            { style: s, text, checked: [], report, raw: part },
          ]
          return {
            ...old,
            card: {
              ...old.card,
              [k]: card[k],
              checklist: card.checklist,
              sections: { ...old.card.sections, [k]: part },
            },
            edits: {
              ...old.edits,
              [k]: { product: combined, versions, active: versions.length - 1, updated: Date.now() },
            },
            images: k === 'xiaohongshu' ? [] : old.images,
            film: k === 'video' ? { status: 'idle' } : old.film,
          }
        })
      } catch (err) {
        failures.push(names[k] + ' · ' + (err as Error).message)
      }
    }
    setProgress('')
    tell(failures.join(' · ') || '已完成 ' + done + ' 份，原版本已保留。')
  }
  if (progress && step < 3) return null
  if (step >= 3 && plan.selected.length && !plan.selected.includes(c))
    return (
      <div className="panel flow-card">
        当前渠道未选中。
        <button className="link" onClick={() => go(2)}>
          调整渠道
        </button>
      </div>
    )
  if (!options.length)
    return (
      <section className="panel flow-card">
        <h2>暂不推荐</h2>
        <p>{plan.matches.length ? '原推荐商品已下架或删除，请重新选品。' : plan.reason}</p>
        <button className="secondary" onClick={() => go(0)}>
          更换新闻
        </button>
        <details>
          <summary>手动选择其他商品重新评估</summary>
          <div className="plan-grid">
            {catalog.map((x) => (
              <button
                key={x.id}
                disabled={d.busy}
                onClick={() =>
                  d.submit(
                    {
                      title: e.card.newsTitle,
                      brief: e.brief,
                      url: e.card.newsLink === '未提供' ? '' : e.card.newsLink,
                    },
                    x.label,
                  )
                }
              >
                <ProductCard p={x} />
              </button>
            ))}
          </div>
        </details>
      </section>
    )
  if (step === 1 || !p || !match)
    return (
      <section className="panel flow-card">
        <h2>推荐商品 · {options.length}</h2>
        <div className="plan-grid">
          {options.map((m) => (
            <button
              key={m.id}
              aria-pressed={m.id === plan.sku}
              onClick={() => {
                choose(m)
                go(2)
              }}
            >
              <ProductCard p={catalog.find((x) => x.id === m.id)!} />
              <p>{m.basis}</p>
              <strong>{m.channels.map((k) => names[k]).join(' · ')}　→</strong>
            </button>
          ))}
        </div>
      </section>
    )
  if (
    step === 2 ||
    !plan.selected.length ||
    unavailable ||
    !data ||
    plan.selected.some((k) => !available.includes(k))
  )
    return (
      <div className="desk-results">
        <section className="panel flow-card">
          <h2>匹配商品</h2>
          <input
            className="text-field"
            placeholder="搜索商品、品类或卖点"
            value={q}
            onChange={(ev) => search(ev.target.value)}
          />
          <div className="plan-grid">
            {catalog
              .filter((x) => (x.id + x.label + x.category + x.detail).includes(q))
              .sort((a, b) => Number(b.id === plan.sku) - Number(a.id === plan.sku))
              .map((x) => {
                const m = options.find((o) => o.id === x.id)
                return (
                  <button
                    key={x.id}
                    aria-pressed={x.id === p.id}
                    disabled={d.busy}
                    onClick={() =>
                      m
                        ? choose(m)
                        : d.submit(
                            {
                              title: e.card.newsTitle,
                              brief: e.brief,
                              url: e.card.newsLink === '未提供' ? '' : e.card.newsLink,
                            },
                            x.label,
                            false,
                            e.uid,
                          )
                    }
                  >
                    <ProductCard p={x} />
                    <small>
                      {x.id === p.id
                        ? '主推商品'
                        : plan.extras?.includes(x.id)
                          ? '已搭配'
                          : m
                            ? '点击切换主推'
                            : '评估并加入候选'}
                    </small>
                  </button>
                )
              })}
          </div>
        </section>
        <section className="panel flow-card">
          <div className="row spread">
            <h2>商品组合 · {ids(plan).length} / 3</h2>
            {!!plan.extras?.length && (
              <button className="link" onClick={() => choose(match, [])}>
                恢复单品
              </button>
            )}
          </div>
          <div className="primary-sku">
            <b>主推商品</b>
            <ProductCard p={p} />
            <p>{match.basis}</p>
          </div>
          <div className="kit">
            <h3>搭配商品</h3>
            <p>可加两件，同一渠道和风格合写一稿。仅显示已通过适配评估的商品。</p>
            {options
              .filter((x) => x.id !== p.id)
              .map((x) => {
                const item = catalog.find((g) => g.id === x.id)!
                const on = !!plan.extras?.includes(x.id)
                const next = on
                  ? plan.extras!.filter((id) => id !== x.id)
                  : [...(plan.extras || []), x.id]
                const problem = on
                  ? ''
                  : validateGroup([...group, item]) ||
                    (!common({ ...plan, extras: next }).length ? '无共同渠道' : '')
                return (
                  <div className="kit-line" key={x.id}>
                    <label title={x.basis}>
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={!!problem || d.busy}
                        onChange={() => choose(match, next)}
                      />
                      <span>
                        {item.label} · ¥{item.price}
                        <small>{problem || x.channels.map((k) => names[k]).join(' / ')}</small>
                      </span>
                    </label>
                    {on && (
                      <button className="link" onClick={() => choose(x, [p.id, ...next])}>
                        设为主推
                      </button>
                    )}
                  </div>
                )
              })}
            {d.job?.related === e.uid && d.job.status === 'done' && <p role="status">{d.job.note}</p>}
            {options.length === 1 && (
              <small>当前仅一件商品通过评估。可在左侧选择其他商品进行评估。</small>
            )}
            {unavailable && <p className="desk-warning">组合已失效，请恢复单品或调整搭配后继续。</p>}
          </div>
          <h2>选择创作渠道 · {plan.selected.length} / 3</h2>
          {keys.map((k) => (
            <label className="pick" key={k}>
              <input
                type="checkbox"
                disabled={!available.includes(k) || unavailable}
                checked={plan.selected.includes(k)}
                onChange={() =>
                  select(
                    plan.selected.includes(k)
                      ? plan.selected.filter((x) => x !== k)
                      : [...plan.selected, k],
                  )
                }
              />
              {names[k]}
              <small>{available.includes(k) ? '适合推荐' : '无共同适配'}</small>
            </label>
          ))}
          <div className="row">
            <button className="link" onClick={() => select(available)}>
              全选可用
            </button>
            <button className="link" onClick={() => select([])}>
              清空
            </button>
          </div>
          <button
            className="primary next"
            disabled={unavailable || !plan.selected.length}
            onClick={() => go(3)}
          >
            下一步 · 创作文案（{plan.selected.length}）
          </button>
        </section>
      </div>
    )
  const v = e.edits[c],
    rev = v?.versions[v.active]
  const ready = plan.selected.filter((k) => {
    const copy = e.edits[k]
    if (!copy) return false
    const r = copy.versions[copy.active]
    return (
      r.approved &&
      !r.sent &&
      !issues(e, k, copy).length &&
      r.checked.length >= checks(e, k, copy).length &&
      (group.length === 1 || !missingGoods(r.text, data).length) &&
      !check(auditText(e, k, copy), data, cfg, k).hard
    )
  })
  const missing = tasks.filter(({ k, s }) => !e.edits[k]?.versions.some((r) => r.style === s))
  return (
    <>
      {step === 3 && (
        <section className="panel flow-card plan-editor">
          <div className="row spread">
            <h2>创作设置 · {combined}</h2>
            <a className="link" href="/admin#model" target="_blank">
              模型设置 · {cfg.model.mode === 'mock' ? '本地模拟' : cfg.model.name}
            </a>
          </div>
          <fieldset disabled={!!progress} className="plan-settings">
            <div className="row">
              <select
                className="text-field"
                aria-label="主打语调"
                value={plan.tone}
                onChange={(ev) => patch({ tone: ev.target.value })}
              >
                {cfg.tones.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <input
                className="text-field"
                placeholder="指定话题，如 #咖啡豆#"
                value={plan.tags}
                onChange={(ev) => patch({ tags: ev.target.value })}
              />
            </div>
            {plan.selected.map((k) => (
              <div key={k} className="row">
                <b>{names[k]}</b>
                {cfg.styles.map((f) => (
                  <label key={f.name}>
                    <input
                      type="checkbox"
                      checked={styles(k).includes(f.name)}
                      onChange={(ev) =>
                        patch({
                          styles: {
                            ...plan.styles,
                            [k]: ev.target.checked
                              ? [...styles(k), f.name]
                              : styles(k).filter((x) => x !== f.name),
                          },
                        })
                      }
                    />
                    {f.name}
                  </label>
                ))}
              </div>
            ))}
            <div className="row">
              <button
                className="primary"
                disabled={plan.selected.some((k) => !styles(k).length)}
                onClick={() => create(tasks)}
              >
                生成所选 · {tasks.length} 份
              </button>
              {missing.length > 0 && missing.length < tasks.length && (
                <button className="secondary" onClick={() => create(missing)}>
                  仅补充 {missing.length} 份
                </button>
              )}
              <button
                className="secondary"
                disabled={!styles(c).length}
                onClick={() => create(tasks.filter((t) => t.k === c))}
              >
                仅生成{names[c]}
              </button>
            </div>
          </fieldset>
          {message && <p role="status">{message}</p>}
        </section>
      )}
      {progress && (
        <div className="working" role="status">
          <Spinner /> 正在生成 {progress} · 已等待 {seconds} 秒
        </div>
      )}
      <div className="panel channel-tabs plan-tabs">
        {plan.selected.map((k) => (
          <button key={k} aria-pressed={c === k} onClick={() => d.choose(e, k)}>
            {names[k]} · {e.edits[k]?.versions.length || 0} 版
          </button>
        ))}
        {step === 4 && (
          <button
            className="link"
            disabled={!ready.length}
            onClick={() => {
              if (!confirm('模拟发送 ' + ready.map((k) => names[k]).join('、') + '？')) return
              d.edit(e.uid, (old) => {
                const edits = { ...old.edits }
                for (const k of ready) {
                  const copy = edits[k]!
                  edits[k] = {
                    ...copy,
                    versions: copy.versions.map((r, i) =>
                      i === copy.active ? { ...r, sent: Date.now() } : r,
                    ),
                  }
                }
                return { ...old, edits }
              })
              inform('已模拟发送')
            }}
          >
            批量模拟发送（{ready.length}）
          </button>
        )}
      </div>
      {rev && !progress && v && (
        <section className="panel flow-card">
          <div className="row spread">
            <b>机器校验 {check(auditText(e, c, v), data, cfg, c).score} 分</b>
            {step === 3 && (
              <button
                className="link"
                onClick={() => create([{ k: c, s: rev.style || styles(c)[0] }], true)}
              >
                一键修正
              </button>
            )}
          </div>
          <p>
            {check(auditText(e, c, v), data, cfg, c)
              .bad.map((x) => x.name + ' · ' + x.reason)
              .join('　') || '全部通过'}
          </p>
          {rev.report && (
            <details>
              <summary>
                生成记录 · 综合 {rev.report.score} 分 · 返工 {rev.report.rounds.length} 轮
              </summary>
              <p>
                {rev.report.model} · {rev.report.tokens} tokens · {rev.report.ms} ms ·{' '}
                {rev.report.passed ? '达标' : '转人工复核'} {rev.report.error}
              </p>
              {rev.report.review && (
                <p>
                  关联、还原、吸引力、自然度 · {rev.report.review.scores.join(' / ')}　
                  {rev.report.review.comment}
                </p>
              )}
              {rev.report.rounds.map((x, i) => (
                <p key={i}>
                  第 {i + 1} 轮 · {x.accepted ? '已采用' : '已回退'} · 修复 {x.fixed.join('、') || '无'}{' '}
                  · 剩余 {x.left.join('、') || '无'}
                </p>
              ))}
              <pre>{rev.report.original}</pre>
            </details>
          )}
        </section>
      )}
      {!progress &&
        (v ? (
          <Publishing key={c + e.uid} {...props} />
        ) : (
          <div className="panel empty">该渠道尚未生成文案</div>
        ))}
    </>
  )
}
