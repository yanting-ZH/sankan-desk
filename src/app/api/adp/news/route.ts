import { jsonError, jsonOk } from '@/lib/api-utils'
import { products } from '@/lib/adp'
import { discover } from '@/lib/news-service'
export const runtime = 'nodejs'
async function handle(request: Request, paid: boolean) {
  const params = new URL(request.url).searchParams
  const q = params.get('q')?.trim() ?? ''
  const mode = params.get('mode') ?? (q ? 'keyword' : 'hot')
  const days = Number(params.get('days') ?? 7)
  if (mode !== 'hot' && mode !== 'keyword' && mode !== 'product')
    return jsonError('未知的新闻来源。', 'INVALID_MODE')
  if (q.length > 80 || (!q && mode !== 'hot') || ![1, 3, 7].includes(days))
    return jsonError('请核对搜索词和时间范围。', 'INVALID_SEARCH')
  const key = paid ? process.env.TENCENTCLOUD_WSA_APIKEY?.trim() : ''
  if (paid && (!key || mode === 'hot'))
    return jsonError('元宝搜索未配置或不适用于热榜。', 'SEARCH_UNAVAILABLE')
  const catalog = await products()
  if (mode === 'product' && !catalog.some((p) => p.id === q))
    return jsonError('请从商品表中选择商品。', 'UNKNOWN_PRODUCT')
  try {
    return jsonOk(await discover(mode, q, days, catalog, key))
  } catch {
    return jsonError('新闻来源暂时无法访问，请稍后重试或手动录入新闻。', 'NEWS_FETCH', 502)
  }
}
export async function GET(request: Request) {
  return handle(request, false)
}
export async function POST(request: Request) {
  const origin = request.headers.get('origin'),
    host = request.headers.get('host')
  if (
    !host ||
    !origin ||
    ![`http://${host}`, `https://${host}`].includes(origin) ||
    !request.headers.get('content-type')?.startsWith('application/json')
  )
    return jsonError('请从工作台发起搜索。', 'INVALID_REQUEST', 403)
  return handle(request, true)
}
