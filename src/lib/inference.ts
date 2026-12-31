import type { Config } from './ops.ts'
import type { Generate, Input, Output } from './quality.ts'
export async function compatible(
  model: Config['model'],
  input: Input,
  key: string,
  low = false,
  signal?: AbortSignal,
): Promise<Output> {
  if (!/^https:\/\//.test(model.url)) throw Error('请配置 HTTPS 模型接口地址')
  const response = await fetch(model.url.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: model.name,
      temperature: low ? 0.15 : model.temperature,
      stream: model.stream,
      messages: [
        { role: 'system', content: input.system },
        { role: 'user', content: input.user },
      ],
    }),
    signal: signal || AbortSignal.timeout(90000),
  })
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500)
    if (response.status === 401 || response.status === 403) throw Error('密钥无效或无权限')
    if (response.status === 402 || /balance|quota/i.test(detail)) throw Error('余额或额度不足')
    if (response.status === 429) throw Error('请求被限流，请稍后重试')
    if (response.status === 404 || /model/i.test(detail)) throw Error('模型名不存在或接口地址不正确')
    throw Error('服务请求失败，请核对接入参数')
  }
  const raw = await response.text()
  const chunks = model.stream
    ? raw
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:') && !l.includes('[DONE]'))
        .map((l) => JSON.parse(l.slice(5)))
    : [JSON.parse(raw)]
  const text = chunks
    .map((x) => x.choices?.[0]?.message?.content || x.choices?.[0]?.delta?.content || '')
    .join('')
  if (!text) throw Error('模型未返回有效正文')
  return { text, model: chunks[0]?.model || model.name, tokens: chunks.at(-1)?.usage?.total_tokens || 0 }
}
export const generator =
  (c: Config, signal?: AbortSignal): Generate =>
  async (input, low = false) => {
    signal?.throwIfAborted()
    const model = c.model
    if (model.mode === 'mock') {
      await new Promise((ok) => setTimeout(ok, 1500))
      signal?.throwIfAborted()
      const bundle = Array.from(input.user.matchAll(/(?:主推品|搭配品)「([^」]+)」/g), (x) => x[1])
      const product = bundle.join('、') || input.user.match(/商品 (.+?)[｜\n]/)?.[1] || '示例商品'
      const tag = input.user.match(/#[^#\n]+#/)?.[0] || '#周末生活#'
      const mock = (text: string) => ({ text, model: '本地模拟', tokens: 0 })
      if (input.system.includes('"scores"')) return mock('{"scores":[4,4,4,4],"comment":"模拟评分"}')
      if (input.system.includes('笔记标题'))
        return mock(
          [
            '笔记标题：',
            '1. 周末怎么挑' + product + '？',
            '2. 日常好物挑选笔记',
            '3. 选购前我会先看什么',
            '封面文案：从需求出发',
            '正文：周末逛市集，面对' +
              product +
              '，我会先想想使用场景，再核对商品信息。选购时你最关注什么？',
            '配图建议：',
            '1. 市集全景',
            '2. 商品特写',
            '3. 包装信息',
            '4. 使用场景',
            '话题标签：' + tag,
            '评论区引导：分享你的挑选方法吧',
            '事实依据：所选商品资料',
          ].join('\n'),
        )
      if (input.system.includes('视频标题'))
        return mock(
          [
            '视频标题：一起看' + product,
            '视频定位：日常选购',
            '建议时长：12秒',
            '开场钩子：挑选时要关注哪些信息？',
            '分镜脚本：',
            ...['先看需求', '再看包装', '核对信息', '一起聊聊'].map(
              (v, i) =>
                i +
                1 +
                '. ' +
                i * 3 +
                '-' +
                (i + 1) * 3 +
                '秒｜商品展示｜' +
                v +
                '｜' +
                v +
                '｜实拍素材',
            ),
            '完整口播稿：从包装开始了解' + product + '。',
            '发布文案：今天聊聊' + product + '，你会怎么选？',
            '话题标签：' + tag,
            '事实依据：商品表',
          ].join('\n'),
        )
      return {
        text: input.system.includes('"scores"')
          ? '{"scores":[4,4,4,4],"comment":"模拟评分"}'
          : tag +
            ' ☕ 周末给自己留一点慢下来的时间。说到' +
            product +
            '，先看看包装上的信息和自己的日常需要，再决定是否入手。挑一件真正用得上的好物，比跟风更重要。你在挑选时最关注哪一点？',
        model: '本地模拟',
        tokens: 0,
      }
    }
    if (model.mode === 'direct') {
      const token = localStorage.getItem('direct:' + model.url)
      if (!token) throw Error('未设置该地址的浏览器密钥')
      return compatible(model, input, token, low, signal)
    }
    const r = await fetch('/api/compose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, input, low }),
      signal,
    })
    const data = await r.json()
    if (!data.ok) throw Error(data.msg || '模型服务不可用')
    return data
  }
