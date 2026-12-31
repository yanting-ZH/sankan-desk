'use client'
import { useEffect, useRef, useState } from 'react'
import {
  PanelsTopLeft,
  Box,
  SlidersHorizontal,
  Newspaper,
  FlaskConical,
  TextCursorInput,
  Palette,
} from 'lucide-react'
import {
  builtIn,
  configKey,
  localConfig,
  validate,
  providers,
  demo,
  render,
  names,
  keys,
  type Config,
  type Key,
} from '../../lib/ops'
import { check } from '../../lib/quality'
import { compatible, generator } from '../../lib/inference'
import { Catalog } from './Catalog'
import { Extras } from './Extras'
import { Bench } from './Bench'
import { download } from './files'
import '../../style.css'
import '../../ops.css'
const pages = [
  [
    'prompts',
    '提示词管理',
    TextCursorInput,
    ['写作规范', '素材模板', '商品格式', '评审与返工', '试运行'],
  ],
  ['styles', '风格与语调', Palette, ['创作风格', '主打语调']],
  ['model', '模型接入', SlidersHorizontal, ['连接参数', '生成偏好']],
  ['catalog', '商品库', Box, ['商品管理']],
  ['sources', '新闻来源', Newspaper, ['来源管理', '使用说明']],
  ['bench', '多渠道评测台', FlaskConical, ['实验室']],
] as const
const prompts = {
  system: '写作规范',
  template: '素材模板',
  item: '商品格式',
  judge: '模型评审',
  fix: '返工说明',
}
const hints = {
  title: '热点标题',
  brief: '摘要',
  url: '原文地址',
  tags: '指定话题',
  products: '商品清单',
  tone: '语调',
  style: '创作要求',
  channel: '渠道',
  name: '商品名',
  price: '售价',
  original: '原价',
  category: '品类',
  detail: '卖点',
}
type Field = keyof typeof prompts
const publicDemo = typeof window !== 'undefined' && location.hostname.endsWith('.github.io')
export default function Admin() {
  const [c, set] = useState<Config>(builtIn),
    [original, base] = useState(builtIn),
    [source, from] = useState('读取中'),
    [page, nav] = useState('prompts'),
    [msg, tell] = useState(''),
    [busy, lock] = useState(false)
  const [saved, remember] = useState(''),
    revision = useRef(''),
    [token, key] = useState(''),
    [prior, was] = useState('')
  const [history, records] = useState([])
  const [sample, example] = useState(0)
  const [sku, select] = useState(''),
    [channel, platform] = useState<Key>('weibo'),
    [style, pick] = useState(0),
    [tone, voice] = useState(''),
    [result, show] = useState(''),
    [testing, test] = useState(false)
  const [statuses, status] = useState<Record<string, string>>({})
  const focus = useRef<{ node: HTMLTextAreaElement; field: Field } | null>(null)
  const [, title, , parts] = pages.find((x) => x[0] === page) || pages[0]
  const dirty = saved !== '' && (saved !== JSON.stringify(c) || token !== prior)
  const model = c.model,
    adp = model.provider === '腾讯 ADP' && model.mode === 'relay'
  const patch = (v: Partial<Config>) => {
    if (publicDemo && v.model) v = { ...v, model: { ...v.model, mode: 'mock' } }
    set({ ...c, ...v })
    tell('')
  }
  const change = (v: Partial<typeof model>) => patch({ model: { ...model, ...v } })
  const [extraIds, setExtras] = useState<string[]>([])
  const material = {
    extras: extraIds.flatMap((id) => c.catalog.filter((x) => x.id === id && x.active !== false)),
    ...demo(
      c.catalog.find((x) => x.id === sku) ||
        c.catalog.find((x) => x.name.includes('咖啡')) ||
        c.catalog[0],
    ),
    ...(sample === 1
      ? {
          title: '城市市集推出周末体验活动',
          brief: '市集设置了本地好物展示区，邀请市民了解商品制作过程。',
          tags: '#逛市集#',
        }
      : sample === 2
        ? {
            title: '年轻人分享通勤包里的日常好物',
            brief: '上班族在社交平台交流选购物品的经验。',
            tags: '#通勤日常#',
          }
        : {}),
    tone: tone || c.tones[0],
  }
  const input = render(c, material, c.styles[style]?.prompt || c.styles[0].prompt, channel)
  useEffect(() => {
    function route() {
      nav(pages.find((p) => p[0] === location.hash.slice(1))?.[0] || 'prompts')
      window.scrollTo(0, 0)
      show('')
    }
    route()
    window.addEventListener('hashchange', route)
    async function load() {
      let value = localConfig(),
        label = value === builtIn ? '内置默认值' : '本机浏览器'
      if (!publicDemo && location.protocol !== 'file:')
        try {
          const d = await (await fetch('/api/settings', { cache: 'no-store' })).json()
          if (!d.ok) throw Error()
          value = validate(
            d.config.catalog?.length
              ? d.config
              : { ...d.config, catalog: builtIn.catalog, model: builtIn.model },
          )
          records(d.history || [])
          revision.current = d.revision
          label = '服务端'
          base({
            ...builtIn,
            model: { ...builtIn.model, mode: 'relay' },
            catalog: d.original.length ? d.original : value.catalog,
          })
        } catch {
          tell('服务端配置不可用，当前为离线配置')
        }
      if (publicDemo) value = { ...value, model: { ...value.model, mode: 'mock' } }
      set(value)
      remember(JSON.stringify(value))
      from(label)
    }
    void load()
    return () => window.removeEventListener('hashchange', route)
  }, [])
  useEffect(() => {
    const v = publicDemo ? '' : localStorage.getItem('direct:' + model.url) || ''
    key(v)
    was(v)
  }, [model.url])
  async function save() {
    if (busy || !saved) return
    lock(true)
    try {
      validate(c)
      if (source === '服务端') {
        const d = await (
          await fetch('/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ config: c, revision: revision.current }),
          })
        ).json()
        if (!d.ok) throw Error(d.msg || '保存失败')
        revision.current = d.revision
      } else from('本机浏览器')
      remember(JSON.stringify(c))
      if (token !== prior) {
        localStorage.setItem('direct:' + model.url, token)
        was(token)
      }
      localStorage.setItem(configKey, JSON.stringify(c))
      tell('已保存到' + (source === '服务端' ? '服务端' : '本机浏览器'))
    } catch (e) {
      tell((e as Error).message)
    } finally {
      lock(false)
    }
  }
  useEffect(() => {
    function leave(e: BeforeUnloadEvent) {
      if (dirty) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    function hot(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void save()
      }
    }
    window.addEventListener('beforeunload', leave)
    window.addEventListener('keydown', hot)
    return () => {
      window.removeEventListener('beforeunload', leave)
      window.removeEventListener('keydown', hot)
    }
  })
  function reset(k: keyof Config) {
    return (
      <button
        className="push"
        onClick={() => {
          if (confirm('恢复该区块默认值？保存后生效。')) patch({ [k]: original[k] })
        }}
      >
        恢复默认
      </button>
    )
  }
  async function run(probe = false) {
    if (
      model.mode !== 'mock' &&
      !confirm('将向 ' + model.provider + ' 发起一次模型调用，可能产生费用。继续？')
    )
      return
    test(true)
    show('正在等待模型响应…')
    const start = Date.now()
    try {
      const i = probe ? { system: '只回答 OK', user: 'OK' } : input
      const out = model.mode === 'direct' ? await compatible(model, i, token) : await generator(c)(i)
      show(
        [
          out.model,
          model.mode,
          Date.now() - start + ' ms',
          out.tokens ? out.tokens + ' tokens' : '消耗未计量',
          out.text,
        ].join(' · '),
      )
    } catch (e) {
      const s = (e as Error).message
      show(/密钥|余额|模型|请求|ADP|服务端/.test(s) ? s : '连接失败，请核对接口地址、网络和跨域权限')
    } finally {
      test(false)
    }
  }
  function editor(field: Field, i: number) {
    return (
      <section key={field} id={'part' + i}>
        <div className="bar">
          <h2>{prompts[field]}</h2>
          {field === 'system' && (
            <button
              onClick={() => {
                const example =
                  '周末手冲课里，大家围着滤杯讨论怎么选豆。☕ 想在家慢慢试，可以从示例咖啡豆开始，中度烘焙、独立包装，每次打开一份，记下水温和研磨粗细，看看哪一杯更合口味。#周末生活# 你平时会先调整哪个参数？'
                if (check(example, demo(), c).bad.length) {
                  tell('当前规则与范例不符，未插入')
                  return
                }
                patch({
                  system:
                    c.system +
                    '\n仅用于微博：首句点明新闻的具体事实，不暗示商品与报道有关。写完自己数一遍，超了就删，宁可少写一个卖点也不能超。金额只能原样使用素材中的数字，未给的价格、折扣、销量、库存一律不写。以下只示范格式，不得复用示例事实和话题。\n' +
                    example,
                })
              }}
            >
              追加微博约束与范例
            </button>
          )}
          {reset(field)}
        </div>
        <textarea
          rows={field === 'template' ? 9 : 4}
          aria-label={prompts[field]}
          value={c[field]}
          onFocus={(e) => (focus.current = { node: e.target, field })}
          onChange={(e) => patch({ [field]: e.target.value })}
        />
        {!['judge', 'fix'].includes(field) && (
          <div className="bar">
            {Object.entries(hints)
              .filter(
                ([k]) =>
                  ['name', 'price', 'original', 'category', 'detail'].includes(k) === (field === 'item'),
              )
              .map(([k, v]) => (
                <button
                  key={k}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const t =
                      focus.current?.field === field
                        ? focus.current.node
                        : document.querySelector<HTMLTextAreaElement>('#part' + i + ' textarea')!
                    t.setRangeText('{{' + k + '}}', t.selectionStart, t.selectionEnd, 'end')
                    patch({ [field]: t.value })
                    t.focus()
                  }}
                >
                  {v} <small>{'{{' + k + '}}'}</small>
                </button>
              ))}
          </div>
        )}
      </section>
    )
  }
  async function probe(s: Config['sources'][number]) {
    const write = (v: string) => status((prev) => ({ ...prev, [s.name]: v }))
    if (publicDemo) return write('需本地服务')
    write('检测中…')
    try {
      const data = await (
        await fetch('/api/sources', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(s),
        })
      ).json()
      write(data.ok ? '成功 · ' + data.count + ' 条 · ' + data.ms + ' ms' : data.msg)
    } catch {
      write('本地服务未连接')
    }
  }
  return (
    <div className="ops">
      <header>
        <PanelsTopLeft />
        <b>热点营销 · 运营后台</b>
        <mark>{source}</mark>
        {publicDemo && <mark>公开演示 · 仅模拟 · 请勿输入敏感数据</mark>}
        <a className="push" href={publicDemo ? './' : source === '服务端' ? '/' : './热点营销助手.html'}>
          ← 返回工作台
        </a>
      </header>
      <nav>
        <small>本页目录</small>
        {parts.map((x, i) => (
          <a
            key={x}
            href={'#part' + i}
            onClick={(e) => {
              e.preventDefault()
              document.getElementById('part' + i)?.scrollIntoView({ behavior: 'smooth' })
            }}
          >
            {x}
          </a>
        ))}
        <small>运营管理</small>
        {pages.map(([id, x, Icon]) => (
          <a key={id} href={'#' + id} aria-current={page === id}>
            <Icon size={17} />
            {x}
          </a>
        ))}
      </nav>
      <h1>{title}</h1>
      {saved && (
        <>
          {page === 'prompts' && (
            <div className="split">
              <div>
                {editor('system', 0)}
                {editor('template', 1)}
                {editor('item', 2)}
                {editor('judge', 3)}
                {editor('fix', 5)}
              </div>
              <section
                id="part4"
                style={{
                  position: 'sticky',
                  top: 82,
                  maxHeight: 'calc(100vh - 186px)',
                  overflow: 'auto',
                }}
              >
                <h2>实时预览</h2>
                <p>示例热点 · {material.title}。未知变量保持原样。</p>
                <div className="bar">
                  <select
                    aria-label="示例热点"
                    value={sample}
                    onChange={(e) => example(+e.target.value)}
                  >
                    <option value={0}>手冲体验课</option>
                    <option value={1}>周末市集</option>
                    <option value={2}>通勤好物</option>
                  </select>
                  <select
                    value={material.product.id}
                    onChange={(e) => {
                      select(e.target.value)
                      setExtras([])
                    }}
                  >
                    {c.catalog.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                  <select value={channel} onChange={(e) => platform(e.target.value as Key)}>
                    {keys.map((k) => (
                      <option key={k} value={k}>
                        {names[k]}
                      </option>
                    ))}
                  </select>
                  <select value={style} onChange={(e) => pick(+e.target.value)}>
                    {c.styles.map((s, i) => (
                      <option key={i} value={i}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <select value={material.tone} onChange={(e) => voice(e.target.value)}>
                    {c.tones.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <Extras
                  product={material.product}
                  values={material.extras}
                  catalog={c.catalog}
                  onChange={(v) => setExtras(v.map((x) => x.id))}
                />
                {Object.entries(input).map(([k, v]) => (
                  <div key={k}>
                    <b>
                      {k === 'system' ? '系统规范' : '用户素材'} · {Array.from(v).length} 字
                    </b>
                    <pre>{v}</pre>
                  </div>
                ))}
                <button className="main" disabled={testing} onClick={() => run()}>
                  试运行
                </button>{' '}
                {model.name} · 仅供调试
                {model.mode === 'mock' && <p>现在是模拟输出，不代表真实模型效果。</p>}
                <pre>{result}</pre>
              </section>
            </div>
          )}
          {page === 'styles' && (
            <>
              <section id="part0">
                <div className="bar">
                  <h2>创作风格</h2>
                  {reset('styles')}
                </div>
                <p>工作台按所选渠道和风格分别生成，每个组合独立调用一次。</p>
                {c.styles.map((s, i) => (
                  <div className="tile" key={i}>
                    <div className="bar">
                      <input
                        value={s.name}
                        onChange={(e) =>
                          patch({
                            styles: c.styles.map((v, j) =>
                              i === j ? { ...v, name: e.target.value } : v,
                            ),
                          })
                        }
                      />
                      {[-1, 1].map((d) => (
                        <button
                          key={d}
                          disabled={!c.styles[i + d]}
                          onClick={() => {
                            const a = c.styles.slice()
                            a.splice(i, 1)
                            a.splice(i + d, 0, s)
                            patch({ styles: a })
                          }}
                        >
                          {d < 0 ? '上移' : '下移'}
                        </button>
                      ))}
                      <button
                        onClick={() =>
                          c.styles.length === 1
                            ? tell('至少保留一个创作风格')
                            : patch({ styles: c.styles.filter((x) => x !== s) })
                        }
                      >
                        删除
                      </button>
                    </div>
                    <textarea
                      value={s.prompt}
                      onChange={(e) =>
                        patch({
                          styles: c.styles.map((v, j) =>
                            i === j ? { ...v, prompt: e.target.value } : v,
                          ),
                        })
                      }
                    />
                  </div>
                ))}
                <button onClick={() => patch({ styles: [...c.styles, { name: '新风格', prompt: '' }] })}>
                  ＋ 添加风格
                </button>
              </section>
              <section id="part1">
                <div className="bar">
                  <h2>主打语调</h2>
                  {reset('tones')}
                </div>
                <p>语调与风格独立选择。</p>
                <div className="bar">
                  {c.tones.map((t) => (
                    <button
                      key={t}
                      onClick={() =>
                        c.tones.length > 1
                          ? patch({ tones: c.tones.filter((x) => x !== t) })
                          : tell('至少保留一个语调')
                      }
                    >
                      {t} ×
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      const v = prompt('新语调')?.trim()
                      if (v && !c.tones.includes(v)) patch({ tones: [...c.tones, v] })
                    }}
                  >
                    ＋ 新增语调
                  </button>
                </div>
              </section>
            </>
          )}
          {page === 'model' && (
            <>
              <section id="part0">
                <div className="bar">
                  <h2>连接参数</h2>
                  {reset('model')}
                </div>
                <p>文案生成、评审与返工共用这里的设置。新闻选品独立使用 ADP。</p>
                <div className="bar">
                  {Object.entries({ mock: '本地模拟', relay: '本地服务中转', direct: '浏览器直连' }).map(
                    ([k, v]) => (
                      <button
                        key={k}
                        disabled={publicDemo && k !== 'mock'}
                        aria-pressed={k === model.mode}
                        onClick={() => change({ mode: k })}
                      >
                        {v}
                      </button>
                    ),
                  )}
                </div>
                <label>
                  服务商
                  <select
                    value={model.provider}
                    onChange={(e) => {
                      const provider = e.target.value
                      const [url, name] = providers[provider as keyof typeof providers]
                      change({
                        provider,
                        url,
                        name,
                        mode: provider === '腾讯 ADP' ? 'relay' : model.mode,
                      })
                    }}
                  >
                    {Object.keys(providers).map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
                <label>
                  接口地址
                  <input
                    disabled={adp}
                    placeholder="ADP 使用本机 CLI"
                    value={model.url}
                    onChange={(e) => change({ url: e.target.value })}
                  />
                </label>
                <label>
                  模型名
                  <input value={model.name} onChange={(e) => change({ name: e.target.value })} />
                </label>
                {model.mode === 'direct' ? (
                  <>
                    <label>
                      密钥
                      <input
                        type="password"
                        autoComplete="off"
                        value={token}
                        onChange={(e) => key(e.target.value)}
                      />
                    </label>
                    <p className="warn">
                      密钥只存在本机浏览器，按地址保存。正式使用请走服务端中转，把密钥放在服务端配置里。
                    </p>
                  </>
                ) : (
                  <p>
                    {adp
                      ? '使用本机 ADP 登录身份，模型与温度由云端工作流固定。'
                      : model.mode === 'mock'
                        ? '模拟输出，不代表真实模型效果。'
                        : '在 .env.local 配置 LLM_BASE_URL 和 LLM_API_KEY。'}
                  </p>
                )}
                <button disabled={testing} className="main" onClick={() => run(true)}>
                  测试连接
                </button>
                <pre>{result}</pre>
              </section>
              <section id="part1">
                <h2>生成偏好</h2>
                <p>
                  创作推荐 0.6 至 0.9，抽取、评审和返工推荐 0.1 至
                  0.2。兼容接口支持流式接收，完成后展示全文。
                </p>
                <label>
                  创作温度
                  <input
                    disabled={adp}
                    type="number"
                    min="0"
                    max="2"
                    step=".1"
                    value={adp ? 0.6 : model.temperature}
                    onChange={(e) => change({ temperature: +e.target.value })}
                  />
                </label>
                <label>
                  <input
                    disabled={adp}
                    type="checkbox"
                    checked={!adp && model.stream}
                    onChange={(e) => change({ stream: e.target.checked })}
                  />
                  流式输出
                </label>
              </section>
            </>
          )}
          {page === 'catalog' && (
            <Catalog
              rows={c.catalog}
              update={(catalog) => patch({ catalog })}
              tell={tell}
              reset={reset('catalog')}
            />
          )}
          {page === 'sources' && (
            <>
              <section id="part0">
                <div className="bar">
                  <h2>来源管理</h2>
                  {reset('sources')}
                </div>
                <p>
                  公开热榜用于浏览，新浪、中新网和元宝搜索用于关键词与商品查询。订阅源支持 RSS 和 Atom。
                </p>
                <div className="bar">
                  <button
                    className="main"
                    onClick={() => {
                      const paid =
                        c.sources.some((s) => s.name === '元宝搜索') &&
                        confirm(
                          '是否同时测试元宝搜索？会发出一次可能计费的搜索请求。取消则只测公开来源。',
                        )
                      c.sources.forEach((s) => {
                        if (s.name !== '元宝搜索' || paid) void probe(s)
                      })
                    }}
                  >
                    测试全部来源
                  </button>
                  <button
                    onClick={() => {
                      const name = prompt('订阅源名称')?.trim(),
                        url = prompt('完整订阅地址')?.trim()
                      if (!name || !url) return
                      try {
                        const u = new URL(url)
                        if (
                          !/^https?:$/.test(u.protocol) ||
                          u.username ||
                          u.password ||
                          u.port ||
                          c.sources.some((s) => s.name === name)
                        )
                          throw Error()
                        patch({ sources: [...c.sources, { name, url, enabled: true }] })
                      } catch {
                        tell('请使用不重复的名称和有效的公网 HTTP(S) 地址')
                      }
                    }}
                  >
                    ＋ 添加订阅源
                  </button>
                </div>
                {c.sources.map((s) => (
                  <div className="bar tile" key={s.name}>
                    <label>
                      <input
                        type="checkbox"
                        checked={s.enabled}
                        onChange={() =>
                          patch({
                            sources: c.sources.map((v) => (v === s ? { ...v, enabled: !v.enabled } : v)),
                          })
                        }
                      />
                      {s.name}
                    </label>
                    <small>{s.url || '内置'}</small>
                    <span className="push">{statuses[s.name]}</span>
                    {s.url && (
                      <button onClick={() => patch({ sources: c.sources.filter((x) => x !== s) })}>
                        删除
                      </button>
                    )}
                  </div>
                ))}
              </section>
              <section id="part1">
                <h2>使用说明</h2>
                <p>
                  公开热榜仅适合原型演示。正式上线请改用官方开放平台或商业舆情服务，遵守各平台爬虫协议和服务条款。
                </p>
                <p>
                  灾难伤亡、暴力犯罪等禁止借势。医疗、金融与争议内容需人工核查。自动判断仅供初筛，发布前请复核原文。
                </p>
              </section>
            </>
          )}
          <div hidden={page !== 'bench'}>
            <Bench history={history} c={c} patch={patch} tell={tell} reset={reset('rules')} />
          </div>
        </>
      )}
      <footer>
        <b role="status" className={dirty ? 'warn' : ''}>
          {msg} {dirty ? '● 未保存修改' : !msg ? '已同步' : ''}
        </b>
        <button className="push" onClick={() => download('运营配置.json', JSON.stringify(c, null, 2))}>
          导出配置
        </button>
        <button onClick={() => document.getElementById('upload')?.click()}>导入配置</button>
        <input
          hidden
          type="file"
          id="upload"
          accept=".json"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f)
              try {
                patch(validate(JSON.parse(await f.text())))
                tell('已载入，请确认后保存')
              } catch (x) {
                tell(
                  '配置格式错误，请检查文件和必填字段。' +
                    (x instanceof SyntaxError ? 'JSON 无效' : (x as Error).message),
                )
              }
          }}
        />
        <button className="main" disabled={busy || !dirty} onClick={save}>
          保存修改　Ctrl S
        </button>
      </footer>
    </div>
  )
}
