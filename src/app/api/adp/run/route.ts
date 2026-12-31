import { appId, products, startSplit } from '@/lib/adp'
import { evaluate } from '@/lib/news'
import { candidates } from '@/lib/ops'
import { jsonError, jsonOk, isRecord, missingEnvResponse } from '@/lib/api-utils'
export const runtime = 'nodejs'
export async function POST(request: Request) {
  const origin = request.headers.get('origin')
  if (
    (origin &&
      origin !== 'http://' + request.headers.get('host') &&
      origin !== 'https://' + request.headers.get('host')) ||
    !request.headers.get('content-type')?.startsWith('application/json')
  )
    return jsonError('请求来源不受支持', 'INVALID_REQUEST', 403)
  if (!appId()) return missingEnvResponse(['ADP_APP_ID'])
  const body: unknown = await request.json().catch(() => null)
  if (!isRecord(body)) return jsonError('请填写新闻内容。', 'INVALID_JSON')
  const clean = (s: unknown) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '')
  const title = clean(body.title),
    brief = clean(body.brief),
    url = clean(body.url),
    product = clean(body.product)
  if (
    !title ||
    title.length > 180 ||
    brief.length > 600 ||
    url.length > 600 ||
    (url && !/^https?:\/\/\S+$/i.test(url)) ||
    /-----|=====/.test(title + url)
  )
    return jsonError('请核对标题、摘要和原文链接。', 'INVALID_STORY')
  if (evaluate(title, brief, []).suitability === '谨慎跳过')
    return jsonError('涉及事故或伤害，禁止营销借势', 'RISK')
  const catalog = await products()
  if (product && !catalog.some((p) => p.label === product))
    return jsonError('请从已导入的商品表中选商品。', 'UNKNOWN_PRODUCT')
  try {
    const choices = candidates(catalog, { title, url, brief }, product)
    if (!choices.length) return jsonError('没有可售商品', 'EMPTY')
    const query = JSON.stringify({
      title,
      url,
      brief,
      product: product ? choices[0].id : '',
      candidates: choices,
    })
    return jsonOk({ executeId: await startSplit('match', query), split: true })
  } catch {
    return jsonError(
      '腾讯 ADP 未返回任务编号。请检查本机 ADP 登录状态和运行记录，避免重复提交。',
      'ADP_SUBMIT',
      502,
    )
  }
}
