import { useState, useRef, useEffect, type ReactNode } from 'react'
import { type Key, keys, names, type Material, type Config, demo, validate } from '../../lib/ops'
import { type Report, summary, evaluate, check } from '../../lib/quality'
import { resolveGoods, materialGoods, label } from '../../lib/bundle'
import { Extras } from './Extras'
import { generator } from '../../lib/inference'
import type { Entry } from '../../desk/model'
import { download } from './files'
type Case = { m: Material; on: boolean; id: string }
type Row = {
  id: string
  m: Material
  style: string
  report?: Report
  error?: string
  vote?: string
  note?: string
}
type Run = {
  channel?: Key
  id: string
  label: string
  c: Config
  rows: Row[]
  ms: number
  count: number
}
type Real = { config: Config; m: Material; report: Report }
const hash = (s: string) =>
  Array.from(s)
    .reduce((n, ch) => (Math.imul(n, 31) + ch.charCodeAt(0)) >>> 0, 0)
    .toString(36)
function prompts(c: Config) {
  return {
    规范: c.system,
    素材: c.template,
    商品: c.item,
    风格: JSON.stringify(c.styles),
    评审: c.judge,
    返工: c.fix,
    规则: JSON.stringify(c.rules),
  }
}
function metrics(run: Run) {
  const reports = run.rows.flatMap((x) => (x.report ? [x.report] : []))
  const data = summary(reports)
  return {
    ...data,
    耗时秒: +(run.ms / 1000).toFixed(2),
    预计费用元: +((run.c.rules.price * data.Tokens) / 1000).toFixed(5),
    失败数: run.rows.length - reports.length,
  }
}
function summaryPanel(run: Run) {
  return (
    <div className="metrics">
      {Object.entries(metrics(run)).map(([k, v]) => (
        <div key={k}>
          {k}
          <b>
            {(k === '评审均分' && !run.rows.some((x) => x.report?.review)) ||
            (k === '预计费用元' && !run.c.rules.price)
              ? '—'
              : v + (k === '机器通过率' ? '%' : '')}
          </b>
        </div>
      ))}
    </div>
  )
}
const score = (v?: number) => (
  <b className={v === undefined ? '' : v >= 80 ? 'good' : v >= 60 ? 'warn' : 'bad'}>{v ?? '—'}</b>
)
function detail(r: Report) {
  return (
    <>
      <pre>{r.text}</pre>
      <p>
        {r.model} · {r.ms} ms · {r.tokens} tokens · {r.passed ? '达标' : '转人工'} {r.error}
      </p>
      {r.audit.issues.map((x) => (
        <div className={x.ok ? 'good' : 'bad'} key={x.name}>
          {x.ok ? '✓' : '×'} {x.name} · {x.reason}
        </div>
      ))}
      {r.review && (
        <p>
          {r.review.scores
            .map((n, i) => ['热点关联', '素材还原', '传播吸引', '语气自然'][i] + ' ' + n)
            .join(' / ')}
          　{r.review.comment}
        </p>
      )}
      {!!r.rounds.length && (
        <>
          <b>原稿</b>
          <pre>{r.original}</pre>
          {r.rounds.map((v, i) => (
            <div key={i}>
              第 {i + 1} 轮 · {v.accepted ? '采用' : '保留上一稿'} · {v.score} 分 · 修复{' '}
              {v.fixed.join('、') || '无'} · 剩余 {v.left.join('、') || '无'}
              <pre>{v.text}</pre>
            </div>
          ))}
        </>
      )}
    </>
  )
}
function read<T>(k: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null') ?? fallback
  } catch {
    return fallback
  }
}
function identity(c: Config) {
  return hash(JSON.stringify(prompts(c)))
}
export function Bench({
  history,
  c,
  patch,
  tell,
  reset,
}: {
  history: Real[]
  c: Config
  patch: (v: Partial<Config>) => void
  tell: (s: string) => void
  reset: ReactNode
}) {
  const [cases, update] = useState<Case[]>(() =>
    read(
      'bench.cases',
      history.length
        ? [{ id: 'coffee', m: history[0].m, on: true }]
        : [{ id: 'example', m: demo(c.catalog[0]), on: true }],
    ),
  )
  const [runs, record] = useState<Run[]>(() =>
    read(
      'bench.runs',
      history.map(({ m, report, config }, i) => ({
        id: 'real' + i,
        label: 'ADP 实测 ' + (i ? 'B' : 'A') + ' · ' + identity(config),
        c: config,
        rows: [{ id: 'coffee-热点借势-0', m, style: '热点借势', report }],
        ms: report.ms,
        count: 1,
      })),
    ),
  )
  const [channel, platform] = useState<Key>('weibo')
  const [tab, view] = useState(0),
    [styles, pick] = useState([c.styles[0].name]),
    [parallel, workers] = useState(3),
    [repeat, repeats] = useState(1),
    [current, set] = useState<Run>(),
    [busy, lock] = useState(false)
  const [a, first] = useState(0),
    [b, second] = useState(1),
    [draft, write] = useState(''),
    [fixed, fix] = useState<Report>()
  const ctl = useRef<AbortController | null>(null)
  useEffect(() => {
    try {
      localStorage.setItem('bench.cases', JSON.stringify(cases))
      localStorage.setItem('bench.runs', JSON.stringify(runs))
    } catch {
      tell('评测历史空间不足，请导出记录')
    }
  }, [cases, runs])
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (busy) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [busy])
  const chosen = cases.filter((x) => x.on),
    selected = c.styles.filter((s) => styles.includes(s.name)),
    r = c.rules
  const count = chosen.length * selected.length * repeat,
    max = count * (1 + Number(r.review) + (r.auto ? r.rounds : 0))
  const A = runs[a],
    B = runs[b]
  function seed() {
    const entries: Entry[] = read<{ entries: Entry[] }>('hotworkbench.desk.v1', { entries: [] }).entries
    const more = entries.flatMap((e) => {
      if (e.sample || cases.some((t) => t.id === e.uid)) return []
      const products = e.plan
        ? resolveGoods(e.plan, c.catalog)
        : c.catalog.filter((x) => x.label === e.card.weibo.product)
      const p = products[0]
      if (e.plan && products.length !== 1 + (e.plan.extras?.length || 0)) return []
      return p
        ? [
            {
              id: e.uid,
              on: true,
              m: {
                title: e.card.newsTitle,
                url: e.card.newsLink,
                brief: e.brief,
                product: p,
                extras: products.slice(1),
                tone: e.plan?.tone || c.tones[0],
                tags: e.plan?.tags || '#' + p.name + '#',
              },
            },
          ]
        : []
    })
    update([...cases, ...more])
    tell('从已匹配记录新增 ' + more.length + ' 条用例')
  }
  function store(next: Run) {
    record((old) => [next, ...old.filter((x) => x.id !== next.id)].slice(0, 30))
    set(next)
  }
  function details(run: Run) {
    return run.rows.map((x) => {
      function annotate(v: Partial<Row>) {
        const next = { ...run, rows: run.rows.map((y) => (y === x ? { ...x, ...v } : y)) }
        record((old) => old.map((t) => (t.id === next.id ? next : t)))
        if (current?.id === next.id) set(next)
      }
      return (
        <details key={x.id}>
          <summary>
            {score(x.report?.score)}　{x.m.title} · {label(materialGoods(x.m))} · {x.style}　{x.vote}{' '}
            {x.error}
          </summary>
          {x.report && detail(x.report)}
          <div className="bar">
            {['赞', '踩'].map((v) => (
              <button
                key={v}
                disabled={busy}
                aria-pressed={x.vote === v}
                onClick={() => annotate({ vote: v })}
              >
                {v}
              </button>
            ))}
            <input
              disabled={busy}
              placeholder="人工备注"
              value={x.note || ''}
              onChange={(e) => annotate({ note: e.target.value })}
            />
          </div>
        </details>
      )
    })
  }
  async function run(manual = false) {
    if (busy || !count) return
    try {
      validate(c)
    } catch (e) {
      tell((e as Error).message)
      return
    }
    if (
      c.model.mode !== 'mock' &&
      !confirm('最多 ' + (manual ? 1 : max) + ' 次模型调用，可能产生费用。继续？')
    )
      return
    const controller = new AbortController()
    ctl.current = controller
    lock(true)
    const send = generator(c, controller.signal)
    try {
      if (manual) {
        fix(undefined)
        fix(
          await evaluate(
            { ...c, rules: { ...r, auto: true, rounds: 1, review: false } },
            chosen[0].m,
            selected[0].prompt,
            send,
            draft,
            channel,
          ),
        )
        return
      }
      const tasks = chosen.flatMap(({ id, m }) =>
        selected.flatMap((style) =>
          Array.from({ length: repeat }, (_, i) => ({
            id: id + '-' + style.name + '-' + i,
            m,
            style: style.name,
            prompt: style.prompt,
          })),
        ),
      )
      const start = Date.now()
      let state: Run = {
        id: crypto.randomUUID(),
        channel,
        label: names[channel] + ' · ' + new Date().toLocaleString() + ' · ' + identity(c),
        rows: [],
        ms: 0,
        c,
        count,
      }
      set(state)
      async function work() {
        while (!controller.signal.aborted) {
          const task = tasks.shift()
          if (!task) return
          const row: Row = { ...task }
          try {
            row.report = await evaluate(c, task.m, task.prompt, send, '', channel)
          } catch (e) {
            row.error = (e as Error).message
          }
          if (controller.signal.aborted) return
          state = { ...state, ms: Date.now() - start, rows: [...state.rows, row] }
          set(state)
          await new Promise((ok) => setTimeout(ok, 30))
        }
      }
      await Promise.all(Array.from({ length: parallel }, work))
      if (controller.signal.aborted) state = { ...state, label: state.label + ' · 已停止' }
      store(state)
      first(1)
      second(0)
    } catch (e) {
      tell((e as Error).message)
    } finally {
      lock(false)
    }
  }
  return (
    <section id="part0">
      <div className="bar">
        {['用例管理', '跑评测', '历史与对比'].map((s, i) => (
          <button key={s} aria-pressed={i === tab} onClick={() => view(i)}>
            {s}
          </button>
        ))}
        <mark>{c.model.mode === 'mock' ? '模拟输出' : c.model.provider + ' · ' + c.model.name}</mark>
      </div>
      <p>评测使用当前编辑中的配置。用例、人工反馈及最近 30 轮实验保存在本机浏览器，自动保存。</p>
      {tab === 0 && (
        <>
          <div className="bar">
            <button
              className="main"
              onClick={() =>
                update([...cases, { m: demo(c.catalog[0]), on: true, id: crypto.randomUUID() }])
              }
            >
              ＋ 新用例
            </button>
            <button onClick={seed}>从业务记录生成</button>
          </div>
          {cases.map((x, i) => {
            const change = (v: Partial<Material>) =>
              update(cases.map((y) => (y === x ? { ...x, m: { ...x.m, ...v } } : y)))
            return (
              <div className="tile" key={x.id}>
                <div className="bar">
                  <label>
                    <input
                      type="checkbox"
                      checked={x.on}
                      onChange={() => update(cases.map((y) => (x === y ? { ...x, on: !x.on } : y)))}
                    />
                    用例 {i + 1}
                  </label>
                  <select
                    value={x.m.product.id}
                    onChange={(e) =>
                      change({ product: c.catalog.find((p) => p.id === e.target.value)!, extras: [] })
                    }
                  >
                    {c.catalog.map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <select value={x.m.tone} onChange={(e) => change({ tone: e.target.value })}>
                    {c.tones.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                  <button className="push" onClick={() => update(cases.filter((y) => x !== y))}>
                    删除
                  </button>
                </div>
                <Extras
                  product={x.m.product}
                  values={x.m.extras || []}
                  catalog={c.catalog}
                  onChange={(extras) => change({ extras })}
                />
                {(['title', 'brief', 'url', 'tags'] as const).map((k, j) => (
                  <label key={k}>
                    {['标题', '摘要', '来源', '话题'][j]}
                    <input value={x.m[k] || ''} onChange={(e) => change({ [k]: e.target.value })} />
                  </label>
                ))}
                <small>
                  {materialGoods(x.m)
                    .map((p) => p.label + ' ¥' + p.price)
                    .join(' + ')}{' '}
                  · 商品快照，重新选择可刷新
                </small>
              </div>
            )
          })}
        </>
      )}
      {tab !== 2 && (
        <>
          <div className="bar">
            <b>评测渠道</b>
            {keys.map((k) => (
              <button
                key={k}
                disabled={busy}
                aria-pressed={channel === k}
                onClick={() => {
                  platform(k)
                  write('')
                  fix(undefined)
                  set(undefined)
                }}
              >
                {names[k]}
              </button>
            ))}
          </div>
          <p>
            {channel === 'weibo'
              ? '检查字数、话题、表情和互动引导。'
              : channel === 'xiaohongshu'
                ? '检查三个备选标题、封面、千字内正文、四条配图建议、话题和评论区引导。'
                : '检查视频标题、开场钩子、四段连续分镜、口播、发布文案、定位、时长和话题。'}
            各渠道均核对商品、金额和风险词。每轮只运行当前渠道。
          </p>
        </>
      )}
      {tab === 1 && (
        <>
          <div className="bar">
            {c.styles.map((s) => (
              <label key={s.name}>
                <input
                  type="checkbox"
                  checked={styles.includes(s.name)}
                  onChange={(e) =>
                    pick(e.target.checked ? [...styles, s.name] : styles.filter((v) => v !== s.name))
                  }
                />
                {s.name}
              </label>
            ))}
          </div>
          <div className="bar">
            <label>
              并发数
              <input
                type="number"
                min="1"
                max="8"
                value={parallel}
                onChange={(e) => workers(Math.max(1, Math.min(8, Math.floor(+e.target.value))))}
              />
            </label>
            <label>
              重复次数
              <input
                type="number"
                min="1"
                max="10"
                value={repeat}
                onChange={(e) => repeats(Math.max(1, Math.min(10, Math.floor(+e.target.value))))}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={r.review}
                onChange={() => patch({ rules: { ...r, review: !r.review } })}
              />
              模型评审
            </label>
            <label>
              <input
                type="checkbox"
                checked={r.auto}
                onChange={() => patch({ rules: { ...r, auto: !r.auto } })}
              />
              自动返工
            </label>
            {reset}
          </div>
          <div className="bar">
            {(['weight', 'price', 'rounds', 'pass', 'min', 'max', 'emoji', 'tags'] as const)
              .filter((_, i) => channel === 'weibo' || i < 4)
              .map((k, i) => (
                <label key={k}>
                  {
                    [
                      '机器权重 %',
                      '元 / 千 tokens',
                      '返工上限',
                      '及格分',
                      '最少字数',
                      '最多字数',
                      '表情上限',
                      '话题上限',
                    ][i]
                  }
                  <input
                    style={{ width: 135 }}
                    type="number"
                    min={0}
                    value={r[k]}
                    onChange={(e) =>
                      patch({
                        rules: {
                          ...r,
                          [k]: Math.min(
                            k === 'rounds' ? 5 : k === 'weight' || k === 'pass' ? 100 : 100000,
                            Math.max(0, k === 'price' ? +e.target.value : Math.floor(+e.target.value)),
                          ),
                        },
                      })
                    }
                  />
                </label>
              ))}
          </div>
          <label>
            风险词
            <textarea value={r.ban} onChange={(e) => patch({ rules: { ...r, ban: e.target.value } })} />
          </label>
          <p>
            评审权重 {r.review ? 100 - r.weight : 0}
            %。单价为参考价，以服务商官网为准，可自行修改。每次估算 2,100
            tokens，按最多调用次数预估，实际可能不同。
          </p>
          <div className="bar">
            <b>
              {count} 项任务 · 最多 {max} 次调用 ·{' '}
              {c.model.mode === 'mock'
                ? '模拟免费'
                : r.price
                  ? '约 ¥' + (max * 2.1 * r.price).toFixed(4)
                  : '单价未填，费用未知'}
            </b>
            <button className="main" disabled={!count || busy} onClick={() => run()}>
              开始评测
            </button>
            <button disabled={!busy} onClick={() => ctl.current?.abort()}>
              停止
            </button>
          </div>
          <small>停止后不再派发新请求，已提交的云端任务可能继续计费。</small>
          {current && (
            <>
              <p>
                {current.label} · {current.rows.length}/{current.count}
              </p>
              <progress value={current.rows.length} max={current.count} />
              {summaryPanel(current)}
              {details(current)}
            </>
          )}
          {chosen[0] && (
            <>
              <h2>单稿校验 · {label(materialGoods(chosen[0].m))}</h2>
              <textarea
                rows={4}
                value={draft}
                placeholder={
                  channel === 'weibo'
                    ? '粘贴微博文案，以首条已选用例为准'
                    : '粘贴' + names[channel] + '完整发布包，保留字段名和编号'
                }
                onChange={(e) => {
                  write(e.target.value)
                  fix(undefined)
                }}
              />
              {draft && (
                <p>
                  {check(draft, chosen[0].m, c, channel)
                    .bad.map((x) => x.name + ' · ' + x.reason)
                    .join(' / ') || '全部通过'}
                </p>
              )}
              <button disabled={!draft || busy || !count} onClick={() => run(true)}>
                一键修正
              </button>
              {fixed && detail(fixed)}
            </>
          )}
        </>
      )}
      {tab === 2 && (
        <>
          <div className="bar">
            {[a, b].map((v, i) => (
              <label key={i}>
                {i ? 'B' : 'A'}
                <select value={v} onChange={(e) => (i ? second : first)(+e.target.value)}>
                  {runs.map((x, j) => (
                    <option key={x.id} value={j}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <button onClick={() => download('评测历史.json', JSON.stringify(runs, null, 2))}>
              导出历史
            </button>
          </div>
          {A && B && (A.channel || 'weibo') !== (B.channel || 'weibo') ? (
            <p className="warn">两个渠道的评分规则不同，请选择同一渠道进行对比。</p>
          ) : A && B && a !== b ? (
            <>
              <h2>提示词差异</h2>
              {identity(A.c) === identity(B.c)
                ? '提示词与规则相同'
                : Object.entries(prompts(A.c)).map(([k, v]) => {
                    const w = prompts(B.c)[k as keyof ReturnType<typeof prompts>]
                    return v === w ? null : (
                      <div key={k}>
                        {k}
                        <pre>
                          A　{v}
                          {'\n'}B　{w}
                        </pre>
                      </div>
                    )
                  })}
              <table>
                <thead>
                  <tr>
                    <th>指标</th>
                    <th>A</th>
                    <th>B</th>
                    <th>变化</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(metrics(A)).map(([k, v], i) => {
                    const w = metrics(B)[k as keyof ReturnType<typeof metrics>],
                      n = +(w - v).toFixed(5)
                    return (
                      <tr key={k}>
                        <td>{k}</td>
                        <td>{v}</td>
                        <td>{w}</td>
                        <td className={!n ? '' : (i < 3 ? n > 0 : n < 0) ? 'good' : 'bad'}>
                          {n > 0 ? '↑ ' : n < 0 ? '↓ ' : '— '}
                          {Math.abs(n)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <h2>逐条对比</h2>
              {Array.from(new Set([...A.rows, ...B.rows].map((x) => x.id))).map((id) => {
                const x = A.rows.find((t) => t.id === id),
                  y = B.rows.find((t) => t.id === id),
                  v = x?.report?.score,
                  w = y?.report?.score
                const down = v !== undefined && w !== undefined && v > w
                return (
                  <div className="tile" key={id} style={{ background: down ? '#fff0ed' : '' }}>
                    {(x || y)?.m.title} · {(x || y)?.style}　{score(v)} → {score(w)}{' '}
                    {down && <b className="bad">下降 {v - w} 分</b>}{' '}
                    {JSON.stringify(x?.m) !== JSON.stringify(y?.m) && '素材不同或缺少对应任务'}
                  </div>
                )
              })}
            </>
          ) : (
            <p>选择两次不同的运行进行对比。</p>
          )}
          {[A, B].filter(Boolean).map((run, i) => (
            <div key={i}>
              <h2>{run.label}</h2>
              {summaryPanel(run)}
              {details(run)}
            </div>
          ))}
        </>
      )}
    </section>
  )
}
