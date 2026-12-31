import { readFile } from 'node:fs/promises'
import { baseCatalog, settings, sameSite, persist, version } from '@/lib/settings'
import { jsonError, jsonOk } from '@/lib/api-utils'
export const dynamic = 'force-dynamic'
export async function GET() {
  try {
    const config = await settings()
    return jsonOk({
      history: await readFile('adp/private/bench.json', 'utf8')
        .then((v) => JSON.parse(v))
        .catch(() => []),
      config,
      revision: version(config),
      original: await baseCatalog(),
    })
  } catch {
    return jsonError('服务端配置不可读', 'SETTINGS', 500)
  }
}
export async function POST(r: Request) {
  if (!sameSite(r)) return jsonError('来源无效', 'REQUEST', 403)
  try {
    const { config, revision } = await r.json()
    await persist(config, revision)
    return jsonOk({ revision: version(config) })
  } catch (e) {
    return jsonError((e as Error).message, 'INVALID')
  }
}
