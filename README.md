# 三刊分发编辑室

> 从热点发现，到三平台发布包，再到配图与短视频的 AI 内容生产台。

输入一个关键词，扣子工作流完成新闻发现、商品匹配、推荐决策与文案生成；编辑在同一张桌面上审阅微博、小红书、短视频三个渠道，再按需用 MiniMax 生成小红书配图和一条完整短视频。

[![在线演示](https://img.shields.io/badge/ONLINE%20DEMO-LIVE-B42318?style=for-the-badge&logo=githubpages&logoColor=white)](https://yanting-ZH.github.io/sankan-desk/)
[![Next.js](https://img.shields.io/badge/Next.js-16.4-000000?style=flat-square&logo=nextdotjs)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS%204-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Tests](https://img.shields.io/badge/tests-25%20passed-2F6B4F?style=flat-square)](tests/parser.test.ts)

**仓库：** [github.com/yanting-ZH/sankan-desk](https://github.com/yanting-ZH/sankan-desk)  
**在线演示：** [yanting-ZH.github.io/sankan-desk](https://yanting-ZH.github.io/sankan-desk/)

> 在线演示是 **Mock 静态演示**：使用预置内容和本地示例素材，不调用扣子或 MiniMax，不需要 API Key，也不会产生费用。真实版本通过服务端代理接入大模型。

---

## 它能做什么

| 能力 | 说明 |
| --- | --- |
| 关键词触发工作流 | 输入“咖啡豆”等关键词，服务端创建扣子异步任务，5 秒轮询、最长等待 10 分钟 |
| 多平台内容卡片 | 一次返回多条“多平台内容卡片”，每条包含微博、小红书、短视频三个发布包 |
| 变体翻页 | 工作流返回 N 张卡片，三个渠道就各有 N 个版本，可分别翻页审阅 |
| 推荐 / 跳过决策 | 每个渠道独立判断；明确“不推荐 / skip / skipped / 跳过”时不生成任何媒体 |
| 编辑审阅 | 商品、卖点、经营指标、事实依据、人工审核提醒、统一审核清单集中展示 |
| 小红书配图 | 按配图建议拆成独立 Prompt，每篇最多生成 3 张 3:4 竖图 |
| 短视频整片 | 把全部分镜合并为一条连续视频，最多 10 秒，提示词要求自然转场 |
| 一键复制 | 发布包、正文、原始工作流卡片均可复制；长文本可展开查看 |
| 异常处理 | 令牌无效、频率限制、余额不足、系统繁忙、超时、空内容等都有中文错误提示 |
| 静态演示 | GitHub Pages 上的 Mock 交互演示，方便招聘方、合作方或评审直接体验界面 |

### 推荐决策不是字符串包含判断

“不推荐”包含“推荐”两个字，但系统不会误判。解析器会先提取“推荐决策”冒号后的内容，再切出第一个状态词并做全等比较：

```text
推荐决策：不推荐，进口豆与保山本土豆不匹配  → 跳过，不调用 MiniMax
推荐决策：推荐，适合图文笔记                → 推荐
```

跳过渠道会展示真实原因，并隐藏生图/视频按钮，避免无意义费用。

---

## 产品流程

```mermaid
flowchart LR
    A[关键词] --> B[Next.js API Route]
    B --> C[扣子异步工作流]
    C -->|running| B
    C -->|Success| D[递归解析多层 JSON]
    D --> E[微博发布包]
    D --> F[小红书发布包]
    D --> G[短视频发布包]
    F --> H[MiniMax 文生图 3:4]
    G --> I[分镜合并提示词]
    I --> J[MiniMax 视频 10s / 768P]
    E --> K[编辑审阅 / 复制]
    H --> K
    J --> K
```

1. **提交**：POST `/api/workflow/run`，使用 `is_async: true` 创建扣子任务。
2. **轮询**：GET `/api/workflow/status?execute_id=...`，前端每 5 秒查询一次。
3. **解析**：`src/lib/workflow-output.ts` 递归 8 层，兼容 `output`、`Output`、`outputList`、`data.result.output` 等包装。
4. **审阅**：三渠道多版本翻页，显示推荐/跳过状态、原因、审核清单。
5. **媒体**：小红书配图与短视频全部走服务端代理，API Key 不出现在浏览器。
6. **短视频**：MiniMax-Hailuo-2.3 单段最长 10 秒；多个分镜会合并为一条 10 秒整片，并明确要求自然转场，而不是生成 4 个独立视频。

---

## 在线演示

**演示地址：** [https://yanting-ZH.github.io/sankan-desk/](https://yanting-ZH.github.io/sankan-desk/)

演示模式可以体验：

- 3 张 Mock 内容卡片与三渠道变体翻页
- 推荐 / 不推荐状态与原因
- 配图工作台、示例图片与单张重试按钮的禁用状态
- 整片工作台、4 个分镜的衔接顺序与本地示例视频
- 审核清单、发布包复制、原始文案展开

演示模式的边界：

- 不请求 `/api/*`，不连接扣子或 MiniMax
- 演示图片来自 Unsplash，示例视频来自 Coverr，均为本地静态素材
- 在线演示只用于展示界面、内容结构与交互，不等于真实模型生成质量

本地构建同一份静态演示：

```bash
NEXT_DEMO_STATIC=1 NEXT_DEMO_BASE_PATH=/sankan-desk pnpm build
# PowerShell:
$env:NEXT_DEMO_STATIC="1"
$env:NEXT_DEMO_BASE_PATH="/sankan-desk"
pnpm build
```

部署工作流见 [.github/workflows/deploy-demo.yml](.github/workflows/deploy-demo.yml)。

---

## 技术栈

- **框架**：Next.js 16 App Router、React 19、TypeScript 5.9
- **样式**：Tailwind CSS 4 + 编辑部/杂志排版风格自定义 CSS
- **服务端**：Next.js Route Handlers，所有第三方请求均在服务端
- **内容生成**：扣子异步工作流（新闻搜索、商品匹配、推荐决策、文案）
- **媒体生成**：MiniMax `image-01`（文生图）、`MiniMax-Hailuo-2.3`（文生视频）
- **测试**：Node.js Test Runner + TypeScript 编译，25 个解析与媒体规则测试
- **部署**：Cloudflare Workers / OpenNext、GitHub Pages（静态演示）

---

## 本地运行

环境要求：Node.js >= 20.9，pnpm 10/11。

```bash
pnpm install
cp .env.example .env.local
# 编辑 .env.local，填入服务端密钥
pnpm dev
```

打开 `http://localhost:3000`。

生产模式：

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm start
```

如果构建机是受限沙箱（无法派生 Next worker）：

```powershell
$env:NEXT_SANDBOX_BUILD="1"; pnpm build
```

> `NEXT_SANDBOX_BUILD` 只会影响构建阶段的类型检查与 worker 数，不改变应用行为；类型检查由 `pnpm typecheck` 独立执行。

---

## 环境变量

复制 `.env.example` 为 `.env.local`。**不要提交真实 `.env.local`，不要使用 `NEXT_PUBLIC_` 存放密钥。**

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `APP_COZE_API_TOKEN` | 是 | 扣子个人访问令牌 PAT |
| `COZE_WORKFLOW_ID` | 是 | 工作流 ID |
| `COZE_API_BASE` | 否 | 默认 `https://api.coze.cn` |
| `COZE_INPUT_PARAM` | 否 | 工作流开始节点参数名，默认 `input` |
| `MINIMAX_API_KEY` | 是 | MiniMax API Key |
| `MINIMAX_API_BASE` | 否 | 默认 `https://api.minimaxi.com` |
| `MINIMAX_VIDEO_MODEL` | 否 | 默认 `MiniMax-Hailuo-2.3` |
| `MINIMAX_IMAGE_MODEL` | 否 | 默认 `image-01` |

> 当前扣子工作流实际输入参数名是 **`input`**，不是 `keyword`。页面仍输入关键词，服务端映射为 `parameters: { input: keyword }`；替换工作流时可通过 `COZE_INPUT_PARAM` 覆盖。

`.gitignore` 已忽略 `.env` / `.env.*`，只保留 `.env.example`。

---

## 核心实现

### 1. 递归解析扣子输出

`src/lib/workflow-output.ts`

- 递归对象、数组、JSON 字符串，最多 8 层
- 字段名大小写不敏感
- 优先识别 `output`、`Output`、`outputList`、`output_list`、`result`、`results`、`data`
- 用 `===== 多平台内容卡片 =====` 识别有效卡片
- 不会把外层 JSON 包装误判为一张卡片
- 卡片去重、多卡片拆分
- 兼容只有三段发布包、没有卡片大标题的输出

### 2. 分镜解析与整片提示词

`src/lib/video-shots.ts`

- 按“分镜脚本”到下一个固定字段之间的**完整多行文本块**解析
- 兼容 `1.`、`1、`、`1)`、全角/半角冒号与竖线
- 兼容无字段标签的写法 `<0-3s｜画面｜口播｜字幕｜素材>`
- 分镜按编号升序排列
- 4 个分镜合并为一条 10 秒整片，提示词要求动作、视线、运镜、光影自然衔接，禁止硬切、黑场、闪白、分屏
- 如果分镜脚本为“无”，返回空结果，不伪造镜头

### 3. 小红书配图

- 每条配图建议独立请求一次
- 每篇最多 3 张，控制调用次数
- 服务端自动补充：竖版 3:4、编辑杂志感、自然光、高清、色彩克制、不生成无关文字、不伪造品牌标识
- 单张失败不影响其他图片，可单张重试
- 每个内容变体独立保存配图结果

### 4. MiniMax 视频

- 一个内容变体只创建 **1 个**视频任务
- 分镜全部进入同一条提示词
- 时长映射：原始分镜 ≤6 秒 → 6 秒；>6 秒 → 10 秒
- 10 秒任务固定 768P
- 前端每 10 秒轮询，最长等待 10 分钟
- 超时保留 `task_id`，继续查询，不重复创建
- 失败不清空已有成功结果

> 官方约束：`MiniMax-Hailuo-2.3` 单段最长 10 秒。45 秒分镜会被压缩成一条 10 秒概念片，界面会明确显示“原始 45s → 实际请求 10s”。若必须保留 45 秒逐镜时长，需要额外的服务端视频拼接与转场能力。

---

## API 路由

| 路由 | 方法 | 说明 |
| --- | --- | --- |
| `/api/workflow/run` | POST | 创建扣子异步任务，返回 `executeId` |
| `/api/workflow/status` | GET | 查询运行状态，成功后解析并返回卡片 |
| `/api/workflow/mock` | GET/POST | 演示数据，不调用扣子 |
| `/api/image/generate` | POST | 代理 MiniMax 文生图 |
| `/api/video/generate` | POST | 创建 MiniMax 视频任务 |
| `/api/video/status` | GET | 查询任务并检索视频文件地址 |

统一返回：

```json
{ "ok": true, "status": "success", "cards": [] }
```

失败：

```json
{ "ok": false, "msg": "用户可理解的错误信息", "code": "ERROR_CODE" }
```

已覆盖的错误：缺少环境变量、令牌无效、工作流未发布、无权限、429 限流、超时、空内容、多层解析失败、MiniMax 余额不足、系统繁忙（1033/1024/2064）、内容安全、视频任务失败、文件地址为空、网络异常等。

---

## 安全设计

- Token / API Key 只通过服务端 `process.env` 读取
- 浏览器只访问本站 Route Handlers
- 没有 `NEXT_PUBLIC_*` 密钥
- 不使用 LocalStorage / SessionStorage 保存密钥
- 不向前端返回 Authorization 请求头或完整第三方错误对象
- 静态演示不包含 API 路由，也不读取 `.env.local`
- GitHub Pages 静态导出只包含 `*.demo.tsx` 页面，API Route Handlers 在演示构建中被排除

---

## 测试

```bash
pnpm typecheck
pnpm lint
pnpm test
```

测试文件：[tests/parser.test.ts](tests/parser.test.ts)，共 **25** 项，覆盖：

- 扣子多层包装：`output`、`Output` 字符串、`outputList`、`data.result.output`
- 多卡片、去重、外层 wrapper 误判防护
- 推荐 / 不推荐混合与“不推荐”子串误判防护
- 4 行分镜、乱序分镜、全角符号、无标签镜头
- 分镜脚本为“无”
- 配图建议拆分与每篇 3 张上限
- 短视频合并为一条 10 秒整片、自然转场提示词
- MiniMax 1033 错误映射

---

## 部署

### GitHub Pages（在线演示）

已配置 [.github/workflows/deploy-demo.yml](.github/workflows/deploy-demo.yml)：

1. push 到 `main` 自动触发
2. 以 `NEXT_DEMO_STATIC=1`、`NEXT_DEMO_BASE_PATH=/sankan-desk` 构建
3. 上传 `out/` 到 GitHub Pages

### Cloudflare Workers / OpenNext（完整应用）

项目已包含：

- `open-next.config.ts`
- `wrangler.jsonc`
- `@opennextjs/cloudflare`、`wrangler`

```bash
npx opennextjs-cloudflare build
npx wrangler secret put APP_COZE_API_TOKEN
npx wrangler secret put COZE_WORKFLOW_ID
npx wrangler secret put MINIMAX_API_KEY
npx wrangler secret put MINIMAX_API_BASE
npx wrangler secret put MINIMAX_VIDEO_MODEL
npx wrangler secret put MINIMAX_IMAGE_MODEL
npx wrangler deploy
```

也可以使用：

```bash
pnpm deploy:worker
```

不要把 Secret 写进 `wrangler.jsonc` 的明文 `vars`。站点还包含基础安全响应头（nosniff、frame、referrer、permissions policy）。

> 图片生成是同步请求，Cloudflare 套餐的单请求时长需能覆盖上游耗时；视频是异步任务，不受同样影响。

---

## 已知限制

1. 在线演示为静态 Mock，不执行真实工作流与媒体生成。
2. MiniMax 单段视频最长 10 秒，多分镜整片会被压缩到 10 秒；完整 45 秒成片需要服务端视频拼接。
3. 图片与视频 URL 会过期，本项目没有做对象存储转存。
4. 刷新页面会丢失浏览器内存中的媒体结果；没有数据库持久化。
5. 没有登录、团队权限、频率限制；公网部署完整版前应加访问控制。
6. 工作流输出必须是约定的卡片文本结构；解析器不会猜测非约定格式。
7. 图片失败若返回 1033，属于 MiniMax 系统繁忙，直接单张重试即可。

---

## 演示素材许可

在线演示中的图片与视频为静态示例素材，不是 MiniMax 实时生成结果：

- 配图来自 Unsplash（Unsplash License）
- 示例视频来自 Coverr（Coverr Free License）

具体来源见 [public/demo/CREDITS.md](public/demo/CREDITS.md)。

完整版图片、视频由 MiniMax 生成并受其服务条款约束。

---

## 接口文档参考

- [MiniMax 文生图 API](https://platform.minimax.io/docs/api-reference/image-generation-t2i)
- [MiniMax 文生视频 API](https://platform.minimax.io/docs/api-reference/video-generation-t2v)
- [MiniMax 视频任务查询](https://platform.minimax.io/docs/api-reference/video-generation-query)
- [MiniMax 文件检索](https://platform.minimax.io/docs/api-reference/file-management-retrieve)
- [MiniMax 错误码](https://platform.minimax.io/docs/api-reference/errorcode)
- [扣子：查询工作流基本信息](https://docs.coze.cn/developer_guides_get_workflow_info)
- [扣子：异步执行工作流](https://docs.coze.cn/developer_guides_workflow_run)

---

如果这个项目对你有帮助，欢迎 Star。真实接入说明与限制都写在仓库中，在线演示只用于展示产品结构，不保存或暴露任何 API 密钥。
