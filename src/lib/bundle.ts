import type { Product } from './adp-data.ts'
import { keys, type Match, type Material } from './ops.ts'

type Selection = { sku: string; extras?: string[]; matches: Match[] }
export function ids(plan: Selection) {
  return [plan.sku, ...(plan.extras || [])]
}
export function common(plan: Selection) {
  return keys.filter((k) =>
    ids(plan).every((id) => plan.matches.find((x) => x.id === id)?.channels.includes(k)),
  )
}
export function resolveGoods(plan: Selection, catalog: Product[]) {
  return ids(plan).flatMap((id) => catalog.filter((p) => p.id === id && p.active !== false))
}
export function label(goods: Product[]) {
  return goods.map((p) => p.label).join(' + ')
}
export function validateGroup(goods: Product[]) {
  if (!goods.length || goods.length > 3) return '每组请选择 1 至 3 件商品'
  if (new Set(goods.map((x) => x.name.trim())).size !== goods.length)
    return '同名商品无法区分，请改选其他商品'
  return ''
}
export function materialGoods(m: Material) {
  return [m.product, ...(m.extras || [])]
}
export function missingGoods(text: string, m: Material) {
  return materialGoods(m)
    .filter((x) => !text.replace(/#[^#\n]+#/g, '').includes(x.name))
    .map((x) => x.name)
}
