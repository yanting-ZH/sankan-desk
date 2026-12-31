import { sameSite } from '@/lib/settings'
import { jsonError, jsonOk } from '@/lib/api-utils'
import { compatible } from '@/lib/inference'
import { startSplit, readSplit } from '@/lib/adp'
export async function POST(r: Request) {
  if (!sameSite(r)) return jsonError('来源无效', 'REQUEST', 403)
  try {
    const { model, input, low } = await r.json()
    if (
      !input?.system ||
      !input.user ||
      typeof input.system !== 'string' ||
      typeof input.user !== 'string' ||
      input.system.length + input.user.length > 10000
    )
      return jsonError('请检查输入内容或缩短模板', 'INPUT')
    if (model.provider !== '腾讯 ADP') {
      if (
        !process.env.LLM_API_KEY ||
        !process.env.LLM_BASE_URL ||
        model.url !== process.env.LLM_BASE_URL
      )
        return jsonError('请在服务端配置对应的 LLM_BASE_URL 和 LLM_API_KEY', 'CONFIG')
      if (!/^https:\/\//.test(model.url)) return jsonError('请使用 HTTPS 模型地址', 'URL')
      return jsonOk(await compatible(model, input, process.env.LLM_API_KEY, low))
    }
    if (model.name !== 'Auto/auto')
      return jsonError('模型名不存在，当前 ADP 草稿使用 Auto/auto', 'MODEL')
    const id = await startSplit(
      'compose',
      (low ? '[LOW_TEMP]\n' : '') + input.system + '\n' + input.user,
    )
    for (let i = 0; i < 35 && !r.signal.aborted; i++) {
      await new Promise((ok) => setTimeout(ok, 2500))
      const result = await readSplit('compose', id)
      if (result) return jsonOk(result)
    }
    return jsonError('等待超时，请查看 ADP 任务 ' + id, 'TIMEOUT')
  } catch (e) {
    const msg = (e as Error).message
    return jsonError(
      /^(密钥|余额|模型|ADP |请求被|缺少|服务请求)/.test(msg) ? msg : '调用失败，请检查连接和登录状态',
      'UPSTREAM',
      502,
    )
  }
}
