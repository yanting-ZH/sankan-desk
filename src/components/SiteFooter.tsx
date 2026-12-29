interface SiteFooterProps {
  demoMode?: boolean;
}

export function SiteFooter({ demoMode = false }: SiteFooterProps) {
  return (
    <footer className="site-footer">
      <div className="footer-meta">
        <span>SERVICE NOTES / 服务说明</span>
        <span>COZE ASYNC × MINIMAX MEDIA</span>
        <span>SERVER-SIDE PROXY ONLY</span>
      </div>

      <div className="footer-grid">
        <section>
          <h2>内容生产路径</h2>
          <p>
            关键词经服务端提交扣子异步工作流；页面每 5 秒查询运行历史，最长等待 10
            分钟。工作流负责新闻搜索、商品匹配、推荐决策与三平台文案。
          </p>
        </section>
        <section>
          <h2>密钥与代理</h2>
          <p>
            扣子 PAT 与 MiniMax API Key 只存放在服务端环境变量中。浏览器只请求本站
            Route Handlers，不会接触 Authorization 请求头、令牌或密钥。
          </p>
        </section>
        <section>
          <h2>媒体与费用</h2>
          <p>
            小红书每篇最多生成 3 张配图；每个短视频变体只调用 1 次 MiniMax，把多个分镜合并成一条
            10 秒整片。生图、生视频均可能产生官方费用。
          </p>
        </section>
        <section>
          <h2>编辑边界</h2>
          <p>
            “不推荐 / skip / skipped / 跳过”会阻止对应渠道的媒体生成。演示数据入口
            <code> /api/workflow/mock </code>
            只用于界面和故障排查，不替代真实工作流。
          </p>
        </section>
      </div>

      <div className="footer-bottom">
        <span>三刊分发编辑室 / SAN KAN DISTRIBUTION DESK</span>
        <span>
          {demoMode
            ? "在线演示为静态 Mock，不调用真实 API"
            : "图片与视频链接由 MiniMax 托管，可能按官方规则过期"}
        </span>
        <span>© 2026</span>
      </div>
    </footer>
  );
}
