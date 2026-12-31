import { appId, getAdp, readSplit } from '@/lib/adp'
import { decode } from '@/lib/ops'
import { jsonError, jsonOk, missingEnvResponse } from '@/lib/api-utils'
export const runtime = 'nodejs'
export async function GET(request: Request) {
  if (!appId()) return missingEnvResponse(['ADP_APP_ID'])
  const id = new URL(request.url).searchParams.get('execute_id') ?? ''
  if (!/^wfr-[\w-]{1,128}$/.test(id)) return jsonError('任务编号格式不正确。', 'INVALID_EXECUTE_ID')
  try {
    if (new URL(request.url).searchParams.has('match')) {
      const r = await readSplit('match', id)
      if (!r) return jsonOk({ status: 'running' })
      const out = decode(r.text)
      if (!Array.isArray(out.matches)) throw Error('Invalid result')
      return jsonOk({ status: 'success', selection: out })
    }
    const result = await getAdp(id)
    if (result.status === 'failed')
      return jsonError('腾讯 ADP 任务未成功，请在应用运行记录中查看节点详情。', 'WORKFLOW_FAILED', 502)
    return jsonOk(result)
  } catch (e) {
    if ((e as Error).message.startsWith('ADP 运行失败'))
      return jsonError('ADP 选品失败，请检查应用运行记录', 'WORKFLOW_FAILED', 502)
    return jsonError('未能读取完整的 ADP 结果。请检查网络、登录状态后继续查询原任务。', 'ADP_RETRY', 502)
  }
}
