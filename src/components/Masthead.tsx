export function Masthead() {
  return (
    <header className="masthead">
      <div className="masthead-meta">
        <span>VOL. 01 / CONTENT OPERATIONS</span>
        <span className="hidden sm:inline">EST. 2026 / CN</span>
        <span>COZE × MINIMAX</span>
      </div>

      <div className="masthead-main">
        <div className="min-w-0">
          <p className="masthead-eyebrow">AI MULTI-CHANNEL CONTENT DESK</p>
          <h1 className="masthead-title">
            三刊<span>分发</span>编辑室
          </h1>
          <div className="masthead-subline">
            <span>SAN KAN DISTRIBUTION DESK</span>
            <span className="hidden md:inline">热点选题 / 三渠道校样 / 视觉生成</span>
          </div>
        </div>

        <aside className="masthead-aside">
          <div>
            <span>DESK 01</span>
            <strong>微博</strong>
            <small>WEIBO / PUBLIC</small>
          </div>
          <div>
            <span>DESK 02</span>
            <strong>小红书</strong>
            <small>REDNOTE / VISUAL</small>
          </div>
          <div>
            <span>DESK 03</span>
            <strong>短视频</strong>
            <small>VIDEO / SHOTLIST</small>
          </div>
        </aside>
      </div>

      <p className="masthead-description">
        输入一个热点关键词，由扣子工作流完成新闻发现、商品匹配、推荐决策与三平台文案；
        编辑部在同一张桌面校样，再按需调用 MiniMax 生成小红书配图与短视频分镜。
      </p>
    </header>
  );
}
