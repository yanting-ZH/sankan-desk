import {
  ArrowRight,
  Check,
  CircleCheck,
  Copy as CopyIcon,
  ImagePlus,
  PenLine,
  Plus,
  Send,
  ShieldCheck,
  Video,
} from 'lucide-react'
import { avatar, dateTime } from '../media'
import { parseContentCard } from '../lib/workflow-output'
import { resolveGoods, missingGoods } from '../lib/bundle'
import { check } from '../lib/quality'
import { Spinner } from '../ui'
import { MAX_XHS_IMAGE_PROMPTS } from '../lib/media-types'
import { buildCombinedFilmShot, videoDurationForShot } from '../lib/video-shots'
import {
  allowMedia,
  busyFilm,
  checks,
  getCopy,
  issues,
  labels,
  revise,
  auditText,
  show,
  sourceCopy,
  percent,
} from './model'
import type { ViewProps } from './Workspace'

function Details({ desk: d }: ViewProps) {
  const { item: e, channel: c } = d,
    card = e.card
  const selected = getCopy(e, c).product
  const changed = selected !== show(card[c].product)
  const goods = e.plan
    ? resolveGoods(e.plan, d.config?.catalog || [])
    : d.config?.catalog.filter((item) => e.provider === 'adp' && item.label === selected) || []
  const p = goods[0]
  const rows =
    c === 'weibo'
      ? [
          ['商品依据', card.weibo.basis],
          ['经营指标', p ? '' : card.weibo.metrics],
        ]
      : c === 'xiaohongshu'
        ? [
            ['封面文案', card.xiaohongshu.coverCopy],
            ['评论区引导', card.xiaohongshu.commentGuide],
            ['事实依据', card.xiaohongshu.factBasis],
          ]
        : [
            ['视频定位', card.video.positioning],
            ['开场钩子', card.video.hook],
            ['封面文案', card.video.coverCopy],
            ['完整口播稿', card.video.fullScript],
            ['音乐与节奏', card.video.music],
            ['事实依据', card.video.factBasis],
          ]
  return (
    <section className="panel flow-card facts">
      <div className="row spread">
        <h2>{changed ? '当前商品' : '工作流资料'}</h2>
        {!changed && (
          <button className="link" onClick={() => d.copy(card.sections[c])}>
            <CopyIcon size={15} />
            复制原始发布包
          </button>
        )}
      </div>
      {goods.map((p, i) => (
        <div key={p.id}>
          <h3>{i ? '搭配品' : '主推品'} · 内部参考</h3>
          <p>
            {p.label} · ¥{p.price} · {p.detail}
          </p>
          <p>
            月销量 {p.recent || '待确认'}　退货率 {percent(p.returns)}　毛利率 {percent(p.margin)}
          </p>
        </div>
      ))}
      {changed && (
        <p className="desk-warning">原始发布包对应其他商品，已隐藏旧标题、文案依据和媒体建议。</p>
      )}
      {!changed && c !== 'weibo' && card[c].titles.length > 0 && (
        <>
          <h3>备选标题</h3>
          {card[c].titles.map((t, i) => (
            <button key={i} className="alt-title" onClick={() => d.copy(t)}>
              {t}
              <CopyIcon size={14} />
            </button>
          ))}
        </>
      )}
      {!changed &&
        rows.map(
          ([label, v]) =>
            show(v) && (
              <div key={label}>
                <h3>{label}</h3>
                <p>{v}</p>
              </div>
            ),
        )}
      {show(card[c].reviewNote) && <p className="desk-warning">{card[c].reviewNote}</p>}
    </section>
  )
}

function Assets({ desk: d, step }: ViewProps) {
  const { item: e, channel: c } = d,
    card = e.card
  if (c === 'weibo' || getCopy(e, c).product !== show(card[c].product)) return null
  const copy = getCopy(e, c)
  const allowed = allowMedia(e, c) && step === 3 && !copy.versions[copy.active].sent
  const notes = e.sample
    ? '下方媒体为本地预览样例，未调用 MiniMax。'
    : !allowMedia(e, c)
      ? '工作流未明确推荐或未提供商品，媒体生成已停用。'
      : '图片和视频链接可能过期，请及时保存。'
  if (c === 'xiaohongshu') {
    const prompts = card.xiaohongshu.imageSuggestions.slice(0, MAX_XHS_IMAGE_PROMPTS)
    const remaining = prompts.flatMap((_, i) => (e.images[i]?.url ? [] : [i]))
    const busy = e.images.some((i) => i?.status === 'loading')
    return (
      <section className="panel flow-card media">
        <div className="row spread">
          <h2>小红书配图</h2>
          {allowed && (
            <button
              className="primary"
              disabled={busy || !remaining.length}
              onClick={() => d.images(remaining)}
            >
              <ImagePlus size={17} />
              生成缺少的配图
            </button>
          )}
        </div>
        <p className="muted">{prompts.length ? notes : '没有可用的配图建议。'}</p>
        <div className="image-slots">
          {prompts.map((text, i) => {
            const slot = e.images[i],
              url = e.sample ? '/demo/coffee-0' + (i + 1) + '.jpg' : slot?.url
            return (
              <div key={i}>
                {url && (
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    <img src={url} alt={'配图 ' + (i + 1)} />
                  </a>
                )}
                <p>{text}</p>
                {slot?.error && <p className="desk-warning">{slot.error}</p>}
                {allowed && (
                  <button className="secondary" disabled={busy} onClick={() => d.images([i])}>
                    {slot?.status === 'loading' ? (
                      <>
                        <Spinner />
                        生成中
                      </>
                    ) : slot?.error ? (
                      '单张重试'
                    ) : url ? (
                      '重新生成'
                    ) : (
                      '生成配图'
                    )}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </section>
    )
  }
  const { shots, suggestedDuration } = card.video,
    film = e.film
  const seconds = videoDurationForShot(buildCombinedFilmShot(shots).targetSeconds)
  const busy = busyFilm(film)
  const url = e.sample && shots.length ? '/demo/coffee-sample.mp4' : film.videoUrl
  return (
    <section className="panel flow-card media">
      <div className="row spread">
        <h2>视频分镜与整片</h2>
        {allowed && shots.length > 0 && (
          <button
            className="primary"
            disabled={busy}
            onClick={() => d.video(film.status === 'timeout' && !!film.taskId)}
          >
            {busy ? <Spinner /> : <Video size={17} />}
            {busy
              ? '制作中…'
              : film.status === 'timeout' && film.taskId
                ? '继续查询原任务'
                : url
                  ? '重新生成整片'
                  : '生成整片'}
          </button>
        )}
      </div>
      <p className="muted">
        {shots.length
          ? shots.length +
            ' 个分镜 · ' +
            (show(suggestedDuration) ? '原建议 ' + suggestedDuration + ' · ' : '') +
            '合成一条 ' +
            seconds +
            ' 秒视频。' +
            notes
          : '没有可生成的分镜。'}
      </p>
      {film.taskId && <p className="muted">视频任务 {film.taskId}</p>}
      {film.error && <p className="desk-warning">{film.error}</p>}
      {url && (
        <div className="video-box">
          <video controls preload="metadata" src={url} />
          <a className="link" href={url} target="_blank" rel="noreferrer">
            打开成片
          </a>
        </div>
      )}
      {shots.map((s, i) => (
        <div className="shot" key={i}>
          <strong>{s.timeRange}</strong>
          <div>
            <b>{s.visual}</b>
            {show(s.voiceover) && <p>口播　{s.voiceover}</p>}
            {show(s.subtitle) && <p>字幕　{s.subtitle}</p>}
            {show(s.material) && <p>素材　{s.material}</p>}
          </div>
        </div>
      ))}
    </section>
  )
}

export function Publishing(props: ViewProps) {
  const { desk: d, step, go, name, inform } = props
  const { item: e, channel: c } = d,
    card = e.card
  const copy = getCopy(e, c),
    version = copy.versions[copy.active],
    text = version.text
  const busy =
    c === 'video'
      ? busyFilm(e.film)
      : c === 'xiaohongshu' && e.images.some((s) => s?.status === 'loading')
  const warnings = issues(e, c, copy),
    checklist = checks(e, c, copy)
  const goods = e.plan ? resolveGoods(e.plan, d.config?.catalog || []) : []
  if (e.plan && goods.length && d.config?.ops) {
    const m = {
      product: goods[0],
      extras: goods.slice(1),
      title: card.newsTitle,
      url: card.newsLink,
      tags: e.plan.tags,
      tone: e.plan.tone,
    }
    if (check(auditText(e, c, copy), m, d.config.ops, c).hard)
      warnings.push('请先修正风险词或未授权金额')
    if (goods.length > 1 && missingGoods(text, m).length)
      warnings.push('组合文案漏写 ' + missingGoods(text, m).join('、'))
  }
  const complete = checklist.every((_, i) => version.checked.includes(i))
  const canApprove = complete && !busy && !warnings.length
  const sent = !!version.sent,
    approved = !!version.approved
  function change(text: string) {
    d.save(revise(copy, { ...version, text, approved: undefined, checked: [] }))
  }
  function duplicate() {
    d.save({
      ...copy,
      active: copy.versions.length,
      versions: [...copy.versions, { text, checked: [], style: version.style, raw: version.raw }],
      updated: Date.now(),
    })
  }
  function select(i: number) {
    if (i === copy.active) return
    const v = copy.versions[i]
    const next = { ...copy, active: i, updated: Date.now() }
    if (e.plan && v.raw) {
      if (busy) return
      const selected = parseContentCard(
        e.card.raw.split('-----')[0] +
          '\n----- ' +
          { weibo: '微博', xiaohongshu: '小红书', video: '短视频' }[c] +
          '发布包 -----\n' +
          v.raw,
      )
      d.edit(e.uid, (old) => ({
        ...old,
        card: { ...old.card, [c]: selected[c], sections: { ...old.card.sections, [c]: v.raw! } },
        edits: {
          ...old.edits,
          [c]: v.sent ? next : revise(next, { ...v, approved: undefined, checked: [] }),
        },
        images: c === 'xiaohongshu' ? [] : old.images,
        film: c === 'video' ? { status: 'idle' } : old.film,
      }))
    } else d.save(v.sent ? next : revise(next, { ...v, approved: undefined, checked: [] }))
  }
  function send() {
    if (!approved || sent || !canApprove) return
    d.save(revise(copy, { ...version, sent: Date.now() }))
    inform(labels[c] + '已模拟发送')
  }
  if (!copy.product)
    return (
      <div className="panel empty">
        <h2>请先绑定商品</h2>
        <button className="primary" onClick={() => go(2)}>
          前往匹配商品
        </button>
      </div>
    )
  const changed = copy.product !== show(card[c].product)
  const mayRewrite =
    !e.plan &&
    e.provider === 'adp' &&
    d.config?.adp &&
    d.config.catalog.some((p) => p.label === copy.product)
  const job = d.job?.rewrite?.uid === e.uid ? d.job : undefined
  return (
    <>
      <div className="desk-results publishing">
        {step === 3 ? (
          <section className="panel flow-card editor">
            <div className="row spread">
              <h2>{labels[c]}文案</h2>
              <button className="secondary" disabled={!text.trim()} onClick={() => d.copy(text)}>
                <CopyIcon size={15} />
                一键复制
              </button>
            </div>
            <div className="row spread copy-product">
              <div>
                已选商品　<b>{copy.product}</b>
              </div>
              <button className="link" onClick={() => go(2)}>
                更换商品
              </button>
            </div>
            {changed && (
              <p className="desk-warning">
                已更换商品。原始资料仅供参考，请{mayRewrite ? '重新生成或编辑' : '重新撰写'}文案。
              </p>
            )}
            {mayRewrite && (
              <div className="rewrite">
                <button
                  className="secondary"
                  disabled={d.busy || busy || d.job?.status === 'paused'}
                  onClick={() => void d.rewrite()}
                >
                  {d.busy && job ? (
                    <>
                      <Spinner />
                      生成中 · {d.elapsed} 秒
                    </>
                  ) : d.config?.split ? (
                    '重新分析此商品'
                  ) : changed ? (
                    '按此商品生成文案'
                  ) : (
                    '重新生成文案'
                  )}
                </button>
                <span className="muted">腾讯 ADP · 另存为新记录</span>
                {job?.id && d.busy && (
                  <button className="link" onClick={d.pause}>
                    暂停查询
                  </button>
                )}
                {job?.status === 'paused' && (
                  <button className="link" onClick={d.resume}>
                    继续查询
                  </button>
                )}
                {job?.note && <span role="status">{job.note}</span>}
              </div>
            )}
            <div className="desk-versions">
              {copy.versions.map((_, i) => (
                <button key={i} aria-pressed={i === copy.active} onClick={() => select(i)}>
                  {copy.versions[i].style || '版本'} {i + 1}
                </button>
              ))}
              <button className="link" onClick={duplicate}>
                <Plus size={15} />
                另存新版本
              </button>
            </div>
            <textarea
              aria-label="渠道正文"
              placeholder="填写当前商品的发布文案"
              readOnly={sent}
              value={text}
              onChange={(event) => change(event.target.value)}
            />
            <div className="row spread muted">
              <span>
                {sent
                  ? '已模拟发送，可另存新版本'
                  : changed
                    ? '手动创作'
                    : e.sample
                      ? '样例初稿 · 可直接编辑'
                      : '工作流已生成初稿 · 可直接编辑'}
              </span>
              {text.length} 字
            </div>
            <div className="row spread desk-end">
              {!changed && (
                <button
                  className="link"
                  onClick={() => {
                    if (window.confirm('用工作流初稿替换本版本内容？')) change(sourceCopy(card, c))
                  }}
                  disabled={sent}
                >
                  恢复初稿
                </button>
              )}
              <button className="primary" disabled={!text.trim()} onClick={() => go(4)}>
                下一步 · 审核并发送 <ArrowRight size={16} />
              </button>
            </div>
          </section>
        ) : (
          <section className="panel flow-card preview">
            <div className="row spread">
              <h2>{labels[c]}发布预览</h2>
              <button className="link" onClick={() => d.copy(text)}>
                <CopyIcon size={15} />
                复制正文
              </button>
            </div>
            <article>
              <div className="row profile">
                <img src={avatar} alt="" />
                <div>
                  <h3>{name}</h3>
                  <span className="muted">
                    {labels[c]} · 版本 {copy.active + 1}
                  </span>
                </div>
              </div>
              <div className="post">
                {text.split(/(#[^#\n]+#)/g).map((s, i) => (i % 2 ? <span key={i}>{s}</span> : s))}
              </div>
              <div className="post-product">
                关联商品　<b>{copy.product}</b>
              </div>
            </article>
          </section>
        )}
        {step === 3 ? (
          <Details {...props} />
        ) : (
          <section className="panel flow-card approval">
            <div className="row spread">
              <h2>合规审核</h2>
              <span className={'state ' + (approved ? 'approved' : '')}>
                {sent ? '已模拟发送' : approved ? '已通过' : '未审核'}
              </span>
            </div>
            <h3 className="row">
              <ShieldCheck size={18} />
              　人工审核提醒
            </h3>
            <p>{show(card[c].reviewNote) || '请人工核对来源、商品信息和发布授权。'}</p>
            {changed && <p className="desk-warning">商品已更换，请核实文案与当前商品一致。</p>}
            {warnings.map((w) => (
              <p className="desk-warning" key={w}>
                {w}
              </p>
            ))}
            {busy && <p className="desk-warning">请等待媒体任务完成后再审核。</p>}
            <div className="checklist">
              {checklist.map((line, i) => (
                <label key={i}>
                  <input
                    type="checkbox"
                    checked={version.checked.includes(i)}
                    disabled={sent || !!busy}
                    onChange={(event) => {
                      const checked = event.target.checked
                        ? [...version.checked, i]
                        : version.checked.filter((j) => j !== i)
                      d.save(revise(copy, { ...version, approved: undefined, text, checked }))
                    }}
                  />
                  {line}
                </label>
              ))}
            </div>
            <div className="approval-actions">
              <button className="secondary next" onClick={() => go(3)}>
                <PenLine size={16} />
                {sent ? '查看稿件' : '返回修改'}
              </button>
              {sent ? (
                <div className="success">
                  <CircleCheck />
                  已模拟发送 · {dateTime(version.sent!)}
                </div>
              ) : (
                <>
                  {!approved && (
                    <button
                      className="primary next"
                      disabled={!canApprove}
                      onClick={() => d.save(revise(copy, { ...version, approved: Date.now() }))}
                    >
                      <Check size={16} />
                      审核通过
                    </button>
                  )}
                  <button className="primary next" disabled={!approved || !canApprove} onClick={send}>
                    <Send size={16} />
                    一键发送
                  </button>
                </>
              )}
              <p className="muted">仅模拟发送，不会向平台发布内容。</p>
            </div>
          </section>
        )}
      </div>
      <Assets {...props} />
    </>
  )
}
