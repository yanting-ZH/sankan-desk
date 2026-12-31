import { envValue, jsonOk } from '@/lib/api-utils'
import { appId } from '@/lib/adp'
import { settings } from '@/lib/settings'
export const dynamic = 'force-dynamic'
export async function GET() {
  const ops = await settings(),
    catalog = ops.catalog.filter((p) => p.active !== false)
  return jsonOk({
    ops: { ...ops, catalog },
    split: Boolean(process.env.ADP_MATCH_ID && process.env.ADP_COMPOSE_ID),
    adp: Boolean(appId()),
    yuanbao:
      ops.sources.some((s) => s.name === '元宝搜索' && s.enabled) &&
      Boolean(process.env.TENCENTCLOUD_WSA_APIKEY?.trim()),
    catalog: appId() ? catalog : [],
    coze: Boolean(envValue('APP_COZE_API_TOKEN') && envValue('COZE_WORKFLOW_ID')),
    mini: Boolean(envValue('MINIMAX_API_KEY')),
  })
}
