import { readFile, writeFile, mkdir, rename, copyFile } from 'node:fs/promises'
import { join } from 'node:path'
import { defaults, validate, type Config } from './ops.ts'
const dir = join(process.cwd(), 'adp', 'private')
const file = join(dir, 'settings.json')
export async function baseCatalog(): Promise<Config['catalog']> {
  try {
    return JSON.parse(await readFile(join(dir, 'catalog.json'), 'utf8'))
  } catch {
    return []
  }
}
export async function settings(): Promise<Config> {
  const catalog = await baseCatalog()
  let saved: Partial<Config> = {}
  try {
    saved = JSON.parse(await readFile(file, 'utf8'))
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw Error('配置文件无法读取，请检查备份')
  }
  const full = {
    ...defaults,
    catalog,
    ...saved,
    model: { ...defaults.model, ...saved.model },
    rules: { ...defaults.rules, ...saved.rules },
  }
  if (!full.catalog?.length) full.catalog = catalog
  if (!full.styles?.length) full.styles = defaults.styles
  if (!full.tones?.length) full.tones = defaults.tones
  if (!full.sources) full.sources = defaults.sources
  return full
}
let saving = false
export async function persist(c: Config, revision: string) {
  if (saving) throw Error('正在保存，请稍后再试')
  saving = true
  try {
    validate(c)
    const old = await settings()
    if (revision !== version(old)) throw Error('配置已在别处更新，请先导出当前修改，再刷新页面')
    await mkdir(dir, { recursive: true })
    const tmp = file + '.tmp'
    await writeFile(tmp, JSON.stringify(c, null, 2))
    try {
      await copyFile(file, file + '.bak')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
      await writeFile(file + '.bak', JSON.stringify(old))
    }
    await rename(tmp, file)
  } finally {
    saving = false
  }
}
export function version(c: Config) {
  let v = 0
  for (const ch of JSON.stringify(c)) v = (Math.imul(31, v) + ch.charCodeAt(0)) | 0
  return (v >>> 0).toString(36)
}
export function sameSite(r: Request) {
  const origin = r.headers.get('origin'),
    host = r.headers.get('host')
  return Boolean(
    host &&
    origin &&
    (origin === 'http://' + host || origin === 'https://' + host) &&
    r.headers.get('content-type')?.startsWith('application/json'),
  )
}
