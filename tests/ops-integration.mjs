// Run the production API on a disposable copy. No production settings or model credentials.
import { mkdtemp, cp, mkdir, writeFile, readFile } from 'node:fs/promises'
import { resolve, join, basename } from 'node:path'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { seed } from '../src/lib/ops.ts'
await mkdir('.checks', { recursive: true })
const dir = await mkdtemp(resolve('.checks', 'api-fixture-'))
await cp('.next', join(dir, '.next'), {
  recursive: true,
  filter: (f) => !['cache', 'diagnostics', 'trace', 'types'].includes(basename(f)),
})
const target = join(dir, 'adp', 'private')
await mkdir(target, { recursive: true })
await writeFile(join(target, 'catalog.json'), JSON.stringify([seed]))
const socket = createServer().listen(0, '127.0.0.1')
await once(socket, 'listening')
const port = socket.address().port
await new Promise((ok) => socket.close(ok))
const origin = 'http://127.0.0.1:' + port
const child = spawn(
  process.execPath,
  [resolve('node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(port)],
  {
    cwd: dir,
    windowsHide: true,
    stdio: 'inherit',
    env: {
      ...process.env,
      ADP_APP_ID: 'test',
      ADP_MATCH_ID: '',
      ADP_COMPOSE_ID: '',
      TENCENTCLOUD_WSA_APIKEY: '',
      NEXT_TELEMETRY_DISABLED: '1',
    },
  },
)
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(origin + '/api/settings')).ok) break
    } catch {}
    await delay(200)
  }
  const { config, revision } = await (await fetch(origin + '/api/settings')).json()
  assert.deepEqual(config.catalog, [seed])
  config.system = '隔离联调：如实描述'
  config.catalog.push({ ...seed, id: 'test', label: '测试品', name: '测试品' })
  config.sources.forEach((s) => (s.enabled = false))
  config.tones.push('测试语调')
  config.model.mode = 'mock'
  const post = async () =>
    await (
      await fetch(origin + '/api/settings', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({ config, revision }),
      })
    ).json()
  const result = await post()
  assert.equal(result.ok, true, result.msg)
  const desk = await (await fetch(origin + '/api/config')).json()
  assert.deepEqual(desk.ops, config)
  assert.deepEqual(desk.catalog, config.catalog)
  assert.equal((await post()).ok, false)
  assert.deepEqual(JSON.parse(await readFile(join(target, 'settings.json.bak'), 'utf8')).catalog, [seed])
  console.log(
    'isolated production settings → workspace config, backup and stale write protection passed',
  )
} finally {
  child.kill()
}
