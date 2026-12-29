"use client";

import { useState } from "react";
import { MAX_XHS_IMAGE_PROMPTS, type ImageSlot, type ShotSlot } from "@/lib/media-types";
import { getMockCards } from "@/lib/mock-content";
import { Masthead } from "./Masthead";
import { SiteFooter } from "./SiteFooter";
import { StatusRail } from "./StatusRail";
import { VideoPanel } from "./VideoPanel";
import { WeiboPanel } from "./WeiboPanel";
import { XiaohongshuPanel } from "./XiaohongshuPanel";

const DEMO_CARDS = getMockCards();
const DEMO_IMAGES = [
  "demo/coffee-01.jpg",
  "demo/coffee-02.jpg",
  "demo/coffee-03.jpg",
];
const DEMO_VIDEO = "demo/coffee-sample.mp4";

const DEMO_IMAGE_SLOTS: Record<string, Record<number, ImageSlot>> = {};
const DEMO_VIDEO_SLOTS: Record<string, Record<number, ShotSlot>> = {};

for (const card of DEMO_CARDS) {
  if (
    card.xiaohongshu.decision.status === "recommended" &&
    card.xiaohongshu.hasContent
  ) {
    const slots: Record<number, ImageSlot> = {};
    const count = Math.min(
      MAX_XHS_IMAGE_PROMPTS,
      card.xiaohongshu.imageSuggestions.length,
    );
    for (let index = 0; index < count; index += 1) {
      slots[index] = {
        status: "success",
        url: DEMO_IMAGES[index % DEMO_IMAGES.length],
        prompt: card.xiaohongshu.imageSuggestions[index],
      };
    }
    DEMO_IMAGE_SLOTS[card.id] = slots;
  }

  if (
    card.video.decision.status === "recommended" &&
    card.video.hasContent &&
    card.video.shots.length > 0
  ) {
    DEMO_VIDEO_SLOTS[card.id] = {
      0: {
        status: "success",
        videoUrl: DEMO_VIDEO,
        duration: 10,
        resolution: "768P",
        width: 640,
        height: 336,
      },
    };
  }
}

interface DemoToolbarProps {
  onExternalLink: () => void;
}

function DemoToolbar({ onExternalLink }: DemoToolbarProps) {
  return (
    <>
      <div className="demo-intro">
        <p className="demo-intro-kicker">INTERACTIVE DEMO / 在线交互演示</p>
        <h2>先看三刊校样，再决定是否接入真实工作流</h2>
        <p>
          这是完全运行在浏览器里的静态演示：内容来自 Mock
          数据，配图与视频为本地示例素材。你可以翻页查看内容变体、复制发布文案、查看审核清单和分镜衔接；
          不会调用扣子工作流或 MiniMax，也不会产生任何费用。
        </p>
        <div className="demo-intro-actions">
          <button type="button" className="action-button action-button-accent" onClick={onExternalLink}>
            查看完整源码与部署说明 ↗
          </button>
          <span>真实版本：Next.js 服务端代理 · 扣子异步工作流 · MiniMax 生图/生视频</span>
        </div>
      </div>

      <div className="demo-mode-strip">
        <span>DEMO / MOCK DATA</span>
        <span>无 API Key</span>
        <span>无网络请求</span>
        <span>零费用</span>
      </div>
    </>
  );
}

export function DemoStudio() {
  const [selected, setSelected] = useState({
    weibo: 0,
    xiaohongshu: 0,
    video: 0,
  });
  const xhsCard = DEMO_CARDS[selected.xiaohongshu];
  const videoCard = DEMO_CARDS[selected.video];

  function openRepo() {
    window.open("https://github.com/yanting-ZH/sankan-desk", "_blank", "noreferrer");
  }

  return (
    <>
      <main className="desk-shell">
        <Masthead />

      <DemoToolbar onExternalLink={openRepo} />

      <section className="assignment" aria-labelledby="demo-assignment-title">
        <div className="assignment-index">
          <span>DEMO</span>
          <strong>01</strong>
        </div>
        <div className="min-w-0 flex-1">
          <label htmlFor="demo-keyword" className="assignment-label">
            选题关键词 / ASSIGNMENT
          </label>
          <div className="assignment-row">
            <input
              id="demo-keyword"
              value="咖啡豆"
              readOnly
              disabled
              className="keyword-input"
            />
            <button type="button" className="run-button" disabled>
              演示模式 <span aria-hidden="true">→</span>
            </button>
          </div>
          <div className="assignment-foot">
            <p>
              真实版本会创建扣子异步任务，轮询 2–5
              分钟后解析三平台内容卡片；在线演示已预载 3 张 Mock 卡片，可继续向下浏览。
            </p>
            <button type="button" className="demo-button" onClick={openRepo}>
              GitHub 源码 / 部署说明 ↗
            </button>
          </div>
        </div>
      </section>

      <StatusRail
        phase="done"
        message="演示内容解析完成 · 3 个内容变体 · 微博 / 小红书 / 短视频各 3 个版本（Mock 数据）"
      />

      <section className="proofs" aria-labelledby="demo-proofs-title">
        <div className="proofs-heading">
          <div>
            <p className="proofs-kicker">PROOFS / 三刊校样</p>
            <h2 id="demo-proofs-title">本期内容变体</h2>
          </div>
          <div className="proofs-meta">
            <span className="meta-demo">DEMO DATA</span>
            <span>03 TOPICS</span>
            <span>3 CHANNELS EACH</span>
          </div>
        </div>

        <div className="demo-banner">
          <strong>在线演示</strong>
          页面中的 3 张配图与整片示例视频均为本地演示素材，不是本次实时生成结果；所有生成按钮在演示模式下禁用。
        </div>

        <div className="desk-grid">
          <WeiboPanel
            cards={DEMO_CARDS}
            index={selected.weibo}
            onIndexChange={(index) =>
              setSelected((previous) => ({ ...previous, weibo: index }))
            }
          />
          <XiaohongshuPanel
            cards={DEMO_CARDS}
            index={selected.xiaohongshu}
            onIndexChange={(index) =>
              setSelected((previous) => ({ ...previous, xiaohongshu: index }))
            }
            imageSlots={xhsCard ? DEMO_IMAGE_SLOTS[xhsCard.id] : undefined}
            onUpdateImage={() => undefined}
            demoMode
          />
          <VideoPanel
            cards={DEMO_CARDS}
            index={selected.video}
            onIndexChange={(index) =>
              setSelected((previous) => ({ ...previous, video: index }))
            }
            shotSlots={videoCard ? DEMO_VIDEO_SLOTS[videoCard.id] : undefined}
            onGenerateShot={() => Promise.resolve()}
            onResumeShot={() => undefined}
            demoMode
          />
        </div>
        </section>
      </main>

      <SiteFooter demoMode />
    </>
  );
}
