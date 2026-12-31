import { useState, type ReactNode } from 'react'
import { ProductCard } from '../../desk/Plan'
import { seed } from '../../lib/ops'
import { csv, issues, imported } from '../../lib/catalog'
import type { Product } from '../../lib/adp-data'
import type { Entry } from '../../desk/model'
import { download } from './files'
const discount = (p: Product) =>
  p.original && +p.original > 0 ? 100 - (100 * +p.price) / +p.original : 0
export function Catalog({
  rows,
  update,
  tell,
  reset,
}: {
  rows: Product[]
  update: (r: Product[]) => void
  tell: (s: string) => void
  reset: ReactNode
}) {
  const [q, search] = useState(''),
    [cat, filter] = useState(''),
    [sort, order] = useState(''),
    [grid, toggle] = useState(false),
    [checked, select] = useState<string[]>([]),
    [p, edit] = useState<Product>(),
    [tag, write] = useState('')
  const cats = [...new Set(rows.map((x) => x.category))]
  const list = rows
    .filter(
      (x) => (!cat || x.category === cat) && (x.name + x.detail).toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) =>
      sort === '品类'
        ? a.category.localeCompare(b.category, 'zh')
        : sort
          ? (+a.price - +b.price) * (sort === '价格升序' ? 1 : -1)
          : 0,
    )
  const priced = list.filter((x) => x.original),
    prices = list.map((x) => +x.price)
  const prev = rows.find((x) => x.id === p?.id)
  const err = p ? issues(p, !!prev && !prev.original) : {}
  function batch(del: boolean) {
    const selected = rows.filter((x) => checked.includes(x.id))
    if (!selected.length) return
    if (del) {
      if (selected.length === rows.length) return tell('不能清空商品库')
      const entries: Entry[] =
        JSON.parse(localStorage.getItem('hotworkbench.desk.v1') || '{}').entries || []
      const n = entries.filter((e) =>
        selected.some(
          (x) =>
            e.plan?.matches.some((m) => m.id === x.id) ||
            Object.values(e.edits).some((v) => v.product === x.label) ||
            [e.card.weibo, e.card.video, e.card.xiaohongshu].some((ch) => ch.product === x.label),
        ),
      ).length
      if (
        !confirm(
          '确定删除 ' +
            selected.length +
            ' 件商品？被 ' +
            n +
            ' 条本机热点推荐引用，删除后这些推荐会失效。',
        )
      )
        return
      update(rows.filter((x) => !selected.includes(x)))
    } else {
      const category = prompt('修改为哪个品类？')?.trim()
      if (!category) return
      update(rows.map((x) => (selected.includes(x) ? { ...x, category } : x)))
      filter('')
    }
    select([])
    tell('完成 ' + selected.length + ' 件，跳过 0 件')
  }
  function choose(x: Product) {
    return (
      <input
        type="checkbox"
        aria-label={'选择' + x.label}
        checked={checked.includes(x.id)}
        onChange={(e) =>
          select(e.target.checked ? [...checked, x.id] : checked.filter((id) => id !== x.id))
        }
      />
    )
  }
  function start(x: Product) {
    edit(x)
    write('')
  }
  return (
    <section id="part0">
      <div className="bar">
        <h2>商品管理</h2>
        {reset}
        <button
          className="main"
          onClick={() =>
            start({
              ...seed,
              id: 'P' + crypto.randomUUID().slice(0, 12),
              name: '',
              label: '',
              category: '',
              detail: '',
              price: '',
              original: '',
            })
          }
        >
          ＋ 新增商品
        </button>
      </div>
      <p>统计随筛选变化，折扣按有原价的 {priced.length} 件计算。导出包含全部商品。</p>
      <div className="metrics">
        {Object.entries({
          商品总数: list.length,
          品类: new Set(list.map((x) => x.category)).size,
          价格区间: prices.length ? '¥' + Math.min(...prices) + ' – ' + Math.max(...prices) : '—',
          平均降幅: priced.length
            ? (priced.reduce((n, x) => n + discount(x), 0) / priced.length).toFixed(1) + '%'
            : '—',
        }).map(([k, v]) => (
          <div key={k}>
            {k}
            <b>{v}</b>
          </div>
        ))}
      </div>
      <div className="bar">
        <input placeholder="搜索名称或卖点" value={q} onChange={(e) => search(e.target.value)} />
        <select value={cat} onChange={(e) => filter(e.target.value)}>
          <option value="">全部品类</option>
          {cats.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select value={sort} onChange={(e) => order(e.target.value)}>
          <option value="">默认排序</option>
          {['价格升序', '价格降序', '品类'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button onClick={() => toggle(!grid)}>{grid ? '表格' : '卡片'}视图</button>
        <button className="push" onClick={() => download('商品库.csv', csv(rows))}>
          导出 CSV
        </button>
        <button onClick={() => download('商品库.json', JSON.stringify(rows, null, 2))}>导出 JSON</button>
        <button onClick={() => document.getElementById('goods')?.click()}>导入商品</button>
        <input
          hidden
          id="goods"
          type="file"
          accept=".json,.csv"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              const { errors, valid } = imported(await f.text(), f.name.endsWith('.json'), rows)
              if (!valid.length) return alert(errors.join('\n'))
              if (
                confirm(
                  errors.join('\n') +
                    '\n合并 ' +
                    valid.length +
                    ' 件商品，按编号更新，跳过 ' +
                    errors.length +
                    ' 行，继续？',
                )
              ) {
                const merged = new Map(rows.map((x) => [x.id, x]))
                valid.forEach((x) => merged.set(x.id, x))
                update([...merged.values()])
                tell('已载入 ' + valid.length + ' 件，跳过 ' + errors.length + ' 行')
              }
            } catch (x) {
              tell('导入失败，' + (x as Error).message)
            }
          }}
        />
      </div>
      <div className="bar">
        <label>
          <input
            type="checkbox"
            checked={!!list.length && list.every((x) => checked.includes(x.id))}
            onChange={(e) => select(e.target.checked ? list.map((x) => x.id) : [])}
          />
          全选当前列表 · 已选 {checked.length}
        </label>
        <button disabled={!checked.length} onClick={() => batch(false)}>
          批量改品类
        </button>
        <button disabled={!checked.length} onClick={() => batch(true)}>
          删除所选
        </button>
      </div>
      {grid ? (
        <div className="tiles">
          {list.map((x) => (
            <div className="tile" key={x.id}>
              <ProductCard p={x} />
              {choose(x)}
              <button onClick={() => start(x)}>编辑</button>
            </div>
          ))}
        </div>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {['选择', '编号', '商品名称', '品类', '卖点', '售价', '原价', '月销量', '操作'].map(
                  (x) => (
                    <th key={x}>{x}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {list.map((x) => (
                <tr key={x.id}>
                  <td>{choose(x)}</td>
                  <td>{x.id}</td>
                  <td>
                    {x.icon} {x.name}
                    {x.active === false ? ' · 已停用' : ''}
                  </td>
                  <td>{x.category}</td>
                  <td>{x.detail}</td>
                  <td>{x.price}</td>
                  <td>{x.original || '—'}</td>
                  <td>{x.recent}</td>
                  <td>
                    <button onClick={() => start(x)}>编辑</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {p && (
        <dialog open>
          <h2>商品编辑 · {p.id}</h2>
          <div className="split">
            <div>
              {(['name', 'price', 'original', 'category'] as const).map((k, i) => (
                <label key={k}>
                  {['名称', '售价', '原价', '品类'][i]}
                  <input
                    aria-label={['名称', '售价', '原价', '品类'][i]}
                    value={p[k] || ''}
                    list={k === 'category' ? 'cats' : undefined}
                    onChange={(e) => edit({ ...p, [k]: e.target.value })}
                  />
                  <small className="bad">{err[k as keyof typeof err]}</small>
                </label>
              ))}
              <datalist id="cats">
                {cats.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </datalist>
              <label>
                卖点 · 回车添加，建议 2 至 4 个
                <input
                  value={tag}
                  onChange={(e) => write(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing && tag.trim()) {
                      edit({ ...p, detail: [p.detail, tag.trim()].filter(Boolean).join('、') })
                      write('')
                    }
                  }}
                />
              </label>
              {p.detail
                .split(/[、，]/)
                .filter(Boolean)
                .map((x, i, a) => (
                  <button
                    key={i}
                    onClick={() => edit({ ...p, detail: a.filter((_, j) => i !== j).join('、') })}
                  >
                    {x} ×
                  </button>
                ))}
              <label>
                <input
                  type="checkbox"
                  checked={p.active !== false}
                  onChange={(e) => edit({ ...p, active: e.target.checked })}
                />
                参与推荐
              </label>
            </div>
            <div>
              <ProductCard p={p} />
              <p>降幅 {p.original ? discount(p).toFixed(1) + '%' : '暂无原价'}</p>
              <label>
                图标
                <input value={p.icon || ''} onChange={(e) => edit({ ...p, icon: e.target.value })} />
              </label>
              <div className="bar">
                {Array.from('🎁🛍☕🍪🍫🥜🍵🍊🌿🧸🎧👟📱').map((icon) => (
                  <button key={icon} onClick={() => edit({ ...p, icon })}>
                    {icon}
                  </button>
                ))}
              </div>
              卡片底色
              <div className="bar">
                {'bad5ff ffcfc2 c1f4e1 e1cbff ffe49e ffcbde c2f0fd bfc8ef dce7ae fdd1ad e2e6ed b2dfcf'
                  .split(' ')
                  .map((h) => (
                    <button
                      key={h}
                      style={{ background: '#' + h }}
                      onClick={() => edit({ ...p, color: '#' + h })}
                    >
                      {p.color === '#' + h ? '✓' : '　'}
                    </button>
                  ))}
              </div>
            </div>
          </div>
          <div className="bar">
            <button className="push" onClick={() => edit(undefined)}>
              取消
            </button>
            <button
              className="main"
              disabled={Object.values(err).some(Boolean)}
              onClick={() => {
                const label =
                  prev?.name === p.name
                    ? prev.label
                    : rows.some((x) => x.name === p.name)
                      ? p.name + ' · ' + p.id
                      : p.name
                const next = { ...p, label, detail: [p.detail, tag.trim()].filter(Boolean).join('、') }
                update(prev ? rows.map((x) => (x === prev ? next : x)) : [next, ...rows])
                edit(undefined)
                filter('')
                search('')
                tell('已更新商品，请保存修改')
              }}
            >
              确认商品
            </button>
          </div>
        </dialog>
      )}
    </section>
  )
}
