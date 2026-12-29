"use client";

import type { ShotSlot } from "@/lib/media-types";
import type { ContentCard, VideoShot } from "@/lib/workflow-output";
import {
  ChannelCopyBar,
  ChannelHeading,
  Checklist,
  FieldRow,
  MissingNotice,
  RawCard,
  SkipNotice,
  VariantNav,
} from "./ChannelChrome";
import { ShotStudio } from "./ShotStudio";

const ACCENT = "#b85c1e";

interface VideoPanelProps {
  cards: ContentCard[];
  index: number;
  onIndexChange: (index: number) => void;
  shotSlots: Record<number, ShotSlot> | undefined;
  onGenerateShot: (shot: VideoShot) => Promise<void>;
  onResumeShot: (shot: VideoShot, taskId: string) => void;
  demoMode?: boolean;
}

export function VideoPanel({
  cards,
  index,
  onIndexChange,
  shotSlots,
  onGenerateShot,
  onResumeShot,
  demoMode = false,
}: VideoPanelProps) {
  const card = cards[Math.min(index, cards.length - 1)];
  if (!card) return null;
  const channel = card.video;
  const skipped = channel.decision.status === "skipped";
  const canGenerate = !skipped && channel.hasContent;
  const copyText = [
    channel.fullScript,
    channel.publishCopy,
    channel.hashtags,
  ]
    .filter(Boolean)
    .join("\n\n");

  return (
    <section className="channel-panel" style={{ borderTopColor: ACCENT }}>
      <ChannelHeading
        ordinal="03"
        english="SHORT VIDEO / 短视频"
        title="短视频"
        accent={ACCENT}
        card={card}
        decision={channel.decision}
        hasContent={channel.hasContent}
        total={cards.length}
      />
      <VariantNav
        cards={cards}
        index={index}
        onChange={onIndexChange}
        accent={ACCENT}
      />

      <div className="channel-body">
        {skipped ? (
          <SkipNotice
            decision={channel.decision}
            action="不显示整片生成按钮、不调用 MiniMax、不产生视频费用。"
          />
        ) : null}

        {!channel.hasContent && !skipped ? (
          <MissingNotice>
            “完整口播稿”和“分镜脚本”都为空，本渠道视为无内容。不会伪造分镜，也不会自动生成视频。
          </MissingNotice>
        ) : null}

        <dl className="field-list">
          <FieldRow label="推荐决策">
            <span
              className={
                skipped
                  ? "decision-skip"
                  : channel.decision.status === "recommended"
                    ? "decision-ok"
                    : "decision-review"
              }
            >
              {skipped
                ? "不推荐"
                : channel.decision.status === "recommended"
                  ? "推荐"
                  : "未明确判断"}
            </span>
            {channel.decision.reason ? (
              <span className="ml-2 text-[var(--muted)]">
                {channel.decision.reason}
              </span>
            ) : null}
          </FieldRow>
          <FieldRow label="推荐商品">
            {channel.product || <span className="text-[var(--muted)]">未提供</span>}
          </FieldRow>
          <FieldRow label="视频定位">
            {channel.positioning || <span className="text-[var(--muted)]">未提供</span>}
          </FieldRow>
          <FieldRow label="建议时长">
            {channel.suggestedDuration || "未提供"}
            <span className="ml-2 text-[10px] tracking-[0.1em] text-[var(--muted)]">
              分镜 {channel.shots.length} 个 · 合并为 1 条视频
            </span>
          </FieldRow>
        </dl>

        <div className="title-stack">
          <p className="copy-label">视频标题 / TITLES</p>
          {channel.titles.length > 0 ? (
            <ol>
              {channel.titles.map((title, titleIndex) => (
                <li key={`${titleIndex}-${title}`}>
                  <span>{String(titleIndex + 1).padStart(2, "0")}</span>
                  {title}
                </li>
              ))}
            </ol>
          ) : (
            <p className="empty-copy">无标题</p>
          )}
        </div>

        {channel.hook ? (
          <div className="cover-copy">
            <span>开场钩子</span>
            <p>{channel.hook}</p>
          </div>
        ) : null}

        {channel.fullScript ? (
          <details className="script-details">
            <summary>完整口播稿 / FULL SCRIPT</summary>
            <p>{channel.fullScript}</p>
          </details>
        ) : null}

        <dl className="field-list">
          {channel.coverCopy ? (
            <FieldRow label="封面文案">{channel.coverCopy}</FieldRow>
          ) : null}
          {channel.publishCopy ? (
            <FieldRow label="发布文案">{channel.publishCopy}</FieldRow>
          ) : null}
          {channel.hashtags ? (
            <FieldRow label="话题标签">
              <span className="tag-text">{channel.hashtags}</span>
            </FieldRow>
          ) : null}
          {channel.music ? (
            <FieldRow label="音乐节奏">{channel.music}</FieldRow>
          ) : null}
          {channel.factBasis ? (
            <FieldRow label="事实依据">{channel.factBasis}</FieldRow>
          ) : null}
        </dl>

        {channel.reviewNote ? (
          <div className="review-note">
            <span>人工审核提醒</span>
            <p>{channel.reviewNote}</p>
          </div>
        ) : null}

        <Checklist items={card.checklist} />

        <ChannelCopyBar text={copyText} />
      </div>

      {canGenerate ? (
        <div className="studio-wrap">
          <ShotStudio
            shots={channel.shots}
            slots={shotSlots}
            onGenerate={onGenerateShot}
            onResume={onResumeShot}
            demoMode={demoMode}
          />
        </div>
      ) : null}

      <RawCard text={card.sections.video} label="短视频发布包原文" />
    </section>
  );
}
