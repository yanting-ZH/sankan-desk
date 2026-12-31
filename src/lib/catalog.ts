import type { Product } from './adp-data.ts'
import { seed } from './ops.ts'
const headers = {
  name: '名称',
  price: '售价',
  original: '原价',
  category: '品类',
  detail: '卖点',
  icon: '图标',
  id: '编号',
  label: '展示名',
  color: '底色',
  recent: '月销量',
  period: '统计周期',
  returns: '退货率',
  margin: '毛利率',
  active: '启用',
}
const keys = Object.keys(headers) as (keyof Product)[]
export function csv(rows: Product[]) {
  const quote = (v: string) => '"' + (/^[=+@\-\t\r]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"'
  return (
    '\ufeff' +
    [Object.values(headers), ...rows.map((p) => keys.map((k) => String(p[k] ?? '')))]
      .map((row) => row.map(quote).join(','))
      .join('\r\n')
  )
}
function table(text: string) {
  const rows: string[][] = []
  let row: string[] = [],
    v = '',
    quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        v += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && (ch === ',' || ch === '\n')) {
      row.push(v)
      v = ''
      if (ch === '\n') {
        if (row.some(Boolean)) rows.push(row)
        row = []
      }
    } else if (ch !== '\r') v += ch
  }
  if (quoted) throw Error('第 ' + (rows.length + 1) + ' 行缺少结束引号')
  if (v || row.length) rows.push([...row, v])
  return rows
}
export function issues(p: Product, legacy = false) {
  return {
    name: !p.name?.trim() ? '名称必填' : '',
    price: !(Number.isFinite(+p.price) && +p.price > 0) ? '售价须大于零' : '',
    original:
      legacy && !p.original
        ? ''
        : !p.original || !Number.isFinite(+p.original) || +p.original <= 0
          ? '原价须大于零'
          : +p.original < +p.price
            ? '原价不能低于售价'
            : '',
    category: !p.category?.trim() ? '品类必填' : '',
  }
}
export function imported(raw: string, json: boolean, old: Product[]) {
  const text = raw.replace(/^\ufeff/, '')
  let data: Product[]
  if (json) data = JSON.parse(text)
  else {
    const [head, ...rows] = table(text)
    if (!head || !['名称', '售价', '原价', '品类', '卖点', '图标'].every((k) => head.includes(k)))
      throw Error('CSV 表头缺失，请先导出模板')
    data = rows.map((row, i) => {
      if (row.length !== head.length) throw Error('第 ' + (i + 2) + ' 行列数错误')
      const p = Object.fromEntries(
        keys.flatMap((k) => {
          const v = row[head.indexOf(headers[k])]
          return v ? [[k, k === 'active' ? v !== 'false' : v.replace(/^'(?=[=+@\-\t\r])/, '')]] : []
        }),
      )
      return { detail: '', recent: '', returns: '', period: '', margin: '', ...p } as Product
    })
  }
  if (!Array.isArray(data) || !data.length) throw Error('需要非空商品数组')
  const errors: string[] = [],
    valid: Product[] = [],
    seen = new Set<string>()
  data.forEach((v, i) => {
    try {
      const prev = old.find((p) => p.id === v.id)
      const p = {
        ...seed,
        ...v,
        detail: v.detail ?? '',
        id: v.id || crypto.randomUUID(),
        label: !v.label || (prev && prev.name !== v.name) ? v.name : v.label,
        price: String(v.price),
        name: v.name,
        category: v.category,
      }
      if (p.original != null) p.original = String(p.original)
      const problems = Object.values(
        issues(p, (!!prev && !prev.original) || (!!v.id && !!v.period && !v.original)),
      ).filter(Boolean)
      if (seen.has(p.id)) problems.push('编号重复')
      if (typeof p.detail !== 'string' || typeof p.id !== 'string') problems.push('字段类型有误')
      if (problems.length) throw Error(problems.join('、'))
      seen.add(p.id)
      valid.push(p)
    } catch (e) {
      errors.push('第 ' + (i + (json ? 1 : 2)) + ' 行 ' + (e as Error).message)
    }
  })
  return { errors, valid }
}
