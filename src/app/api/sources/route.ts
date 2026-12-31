import { probe } from '@/lib/news-service'
import { sameSite } from '@/lib/settings'
import { jsonOk, jsonError } from '@/lib/api-utils'
export async function POST(r: Request) {
  if (!sameSite(r)) return jsonError('来源无效', 'REQUEST', 403)
  const start = Date.now()
  try {
    const { name, url } = await r.json()
    const count = await probe(name, url, process.env.TENCENTCLOUD_WSA_APIKEY || '')
    return jsonOk({ count, ms: Date.now() - start })
  } catch (e) {
    const msg = (e as Error).message
    return jsonError(
      (/^[\u4e00-\u9fff]/.test(msg)
        ? msg
        : /abort|timeout/i.test(msg)
          ? '抓取超时'
          : '地址无效、对方拒绝或内容格式异常') +
        ' · ' +
        (Date.now() - start) +
        ' ms',
      'SOURCE',
    )
  }
}
