import { existsSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const host = '127.0.0.1',
  port = '3267',
  url = 'http://' + host + ':' + port
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }
const cli = 'node_modules/next/dist/bin/next'
async function ready() {
  try {
    const info = await (await fetch(url + '/api/config', { signal: AbortSignal.timeout(1500) })).json()
    return info.ok === true && typeof info.adp === 'boolean' && typeof info.mini === 'boolean'
  } catch {
    return false
  }
}
function open() {
  console.log('热点营销助手已运行于 ' + url)
  if (process.platform === 'win32' && !process.argv.includes('--no-open')) {
    spawn('explorer.exe', [url], { stdio: 'ignore', windowsHide: true }).unref()
  }
}
if (await ready()) open()
else {
  if (!existsSync(cli)) {
    console.error('首次安装请在当前目录运行 npm ci，再重新启动。')
    process.exit(1)
  }
  if (!existsSync('.next/BUILD_ID')) {
    const result = spawnSync(process.execPath, [cli, 'build', '--webpack'], {
      stdio: 'inherit',
      windowsHide: true,
      env,
    })
    if (result.status !== 0) process.exit(1)
  }
  const child = spawn(process.execPath, [cli, 'start', '-H', host, '-p', port], {
    stdio: 'inherit',
    windowsHide: true,
    env,
  })
  child.on('exit', (code) => {
    process.exitCode = code ?? 0
  })
  process.on('SIGINT', () => child.kill())
  for (let i = 0; i < 60 && child.exitCode === null; i++) {
    if (await ready()) {
      open()
      console.log('保持此窗口打开，按 Ctrl+C 停止服务。')
      break
    }
    await delay(400)
  }
}
