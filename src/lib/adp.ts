import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { settings } from './settings.ts'
import { completeResult, isAdpFile, recall, type Product, type Story } from './adp-data.ts'

const execute = promisify(execFile)
export const appId = () => process.env.ADP_APP_ID?.trim() ?? ''
export async function products(): Promise<Product[]> {
  try {
    return (await settings()).catalog.filter((p) => p.active !== false)
  } catch {
    return []
  }
}
type Result = {
  mainModelName?: string
  totalTokens?: number
  workflowRunId?: string
  state?: number
  answer?: string
  output?: string
  outputRef?: string
  nodeRuns?: { nodeId: string; nodeRunId: string; nodeType?: number; nodeName?: string }[]
  items?: { content?: string; docId?: string }[]
}
export async function startSplit(mode: 'match' | 'compose', query: string) {
  const id = (mode === 'match' ? process.env.ADP_MATCH_ID : process.env.ADP_COMPOSE_ID)?.trim()
  if (!id) throw Error('缺少 ADP 应用配置')
  const r = await adp([
    'workflow',
    'run',
    'start',
    '--app-id',
    id,
    '--query',
    query,
    '--env',
    'test',
    '--no-wait',
    '--yes',
  ])
  if (!r.workflowRunId) throw Error('提交状态未知，请检查 ADP 记录')
  return r.workflowRunId
}
export async function readSplit(mode: 'match' | 'compose', id: string) {
  const app = (mode === 'match' ? process.env.ADP_MATCH_ID : process.env.ADP_COMPOSE_ID)?.trim()
  if (!app || !/^wfr-[\w-]+$/.test(id)) throw Error('配置或任务编号错误')
  const r = await adp(['workflow', 'run', 'get', '--app-id', app, '--run-id', id])
  if (r.state === 0 || r.state === 1) return null
  if (r.state !== 2) throw Error('ADP 运行失败，请检查模型权限和剩余额度')
  let text = r.answer || ''
  if (!text || text.endsWith('...')) {
    const n = r.nodeRuns?.find((n) => n.nodeId.endsWith('reply'))
    if (n) {
      const reply = await adp(['workflow', 'run', 'node', '--app-id', app, '--node-run-id', n.nodeRunId])
      let data = reply.output
      if (reply.outputRef && isAdpFile(reply.outputRef)) {
        const file = await fetch(reply.outputRef, {
          redirect: 'error',
          cache: 'no-store',
          signal: AbortSignal.timeout(15000),
        })
        if (file.ok) data = await file.text()
      }
      if (data) text = JSON.parse(data).Answer
    }
  }
  if (!text) throw Error('没有完整的模型结果')
  return { text, model: r.mainModelName || 'Auto/auto', tokens: r.totalTokens ?? 0 }
}
async function adp(args: string[]): Promise<Result> {
  const cli = join(process.cwd(), 'node_modules', '@tencentcloudadp', 'cli', 'bin', 'adp.js')
  // The CLI uses the logged-in local profile. Never send argv, stderr, OAuth tokens or COS URLs to the browser.
  const { stdout } = await execute(process.execPath, [cli, ...args, '--format', 'json'], {
    windowsHide: true,
    timeout: 35000,
    maxBuffer: 4 * 1024 * 1024,
    encoding: 'utf8',
  })
  const response = JSON.parse(stdout)
  if (!response.ok || !response.result) throw new Error('ADP unavailable')
  return response.result
}
export async function startAdp(story: Story, product: string, catalog: Product[]) {
  let hits: string[] = []
  let warning = ''
  if (!product) {
    const question = (story.title + ' ' + (story.brief || '')).trim().slice(0, 300)
    try {
      const { items } = await adp([
        'kb',
        'search',
        '--kb-id',
        appId(),
        '--question=' + question,
        '--domain',
        '1',
        '--recall-count',
        '5',
      ])
      hits = recall(question, items ?? [], catalog, process.env.ADP_DOC_ID || '')
      if (!items?.length) warning = '知识库未命中，已使用工作流内商品快照。'
    } catch {
      warning = '知识库查询失败，已使用工作流内商品快照。'
    }
  }
  const query = JSON.stringify({ ...story, product, hits: hits.join(' ') })
  const run = await adp([
    'workflow',
    'run',
    'start',
    '--app-id',
    appId(),
    '--query',
    query,
    '--env',
    'test',
    '--no-wait',
    '--yes',
  ])
  if (!run.workflowRunId) throw new Error('Missing workflowRunId')
  return { executeId: run.workflowRunId, warning }
}
export async function getAdp(executeId: string) {
  const run = await adp(['workflow', 'run', 'get', '--app-id', appId(), '--run-id', executeId])
  if (run.workflowRunId !== executeId) throw new Error('Unexpected task ID')
  if (run.state === 0 || run.state === 1) return { status: 'running' }
  if (run.state !== 2) return { status: 'failed' }
  let parsed = completeResult(run.answer) || completeResult(run.output)
  if (!parsed) {
    const node = run.nodeRuns?.find((n) => n.nodeId === 'result' || n.nodeId === 'skip')
    if (node && /^nr-[\w-]+$/.test(node.nodeRunId)) {
      const reply = await adp([
        'workflow',
        'run',
        'node',
        '--app-id',
        appId(),
        '--node-run-id',
        node.nodeRunId,
      ])
      if (reply.workflowRunId !== executeId) throw new Error('Unexpected node')
      parsed = completeResult(reply.output)
      if (!parsed && reply.outputRef && isAdpFile(reply.outputRef)) {
        const file = await fetch(reply.outputRef, {
          redirect: 'error',
          cache: 'no-store',
          signal: AbortSignal.timeout(15000),
        })
        if (!file.ok) throw new Error('ADP output unavailable')
        parsed = completeResult(await file.text())
      }
    }
  }
  if (!parsed) throw new Error('Incomplete answer')
  return { status: 'success', ...parsed }
}
