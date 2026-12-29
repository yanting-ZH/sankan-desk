"use client";

import type { ImageSlot } from "@/lib/media-types";
import { MAX_XHS_IMAGE_PROMPTS } from "@/lib/media-types";
import type { ContentCard } from "@/lib/workflow-output";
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
import { ImageStudio } from "./ImageStudio";

const ACCENT = "#c02c5e";

interface XiaohongshuPanelProps {
  cards: ContentCard[];
  index: number;
  onIndexChange: (index: number) => void;
  imageSlots: Record<number, ImageSlot> | undefined;
  onUpdateImage: (index: number, patch: Partial<ImageSlot>) => void;
  demoMode?: boolean;
}

export function XiaohongshuPanel({
  cards,
  index,
  onIndexChange,
  imageSlots,
  onUpdateImage,
  demoMode = false,
}: XiaohongshuPanelProps) {
  const card = cards[Math.min(index, cards.length - 1)];
  if (!card) return null;
  const channel = card.xiaohongshu;
  const skipped = channel.decision.status === "skipped";
  const canGenerate = !skipped && channel.hasContent;
  const generationSuggestions = channel.imageSuggestions.slice(
    0,
    MAX_XHS_IMAGE_PROMPTS,
  );
  const omittedImageCount = Math.max(
    0,
    channel.imageSuggestions.length - MAX_XHS_IMAGE_PROMPTS,
  );
  const copyText = [
    channel.titles[0] ? `标题：${channel.titles[0]}` : "",
    channel.coverCopy ? `封面：${channel.coverCopy}` : "",
    channel.body,
    channel.hashtags,
    channel.commentGuide ? `评论区引导：${channel.commentGuide}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return (
    <section className="channel-panel" style={{ borderTopColor: ACCENT }}>
      <ChannelHeading
        ordinal="02"
        english="REDNOTE / 小红书"
        title="小红书"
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
            action="不显示生图按钮、不调用 MiniMax、不产生图片费用。"
          />
        ) : null}

        {!channel.hasContent && !skipped ? (
          <MissingNotice>
            封面文案与正文都为空，本渠道视为无内容。系统不会因为只解析到部分字段就误判为“不推荐”。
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
        </dl>

        <div className="title-stack">
          <p className="copy-label">笔记标题 / TITLES</p>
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

        {channel.coverCopy ? (
          <div className="cover-copy">
            <span>封面文案</span>
            <p>{channel.coverCopy}</p>
          </div>
        ) : null}

        {channel.body ? (
          <div className="copy-paper">
            <p className="copy-label">正文 / BODY</p>
            <p className="copy-body">{channel.body}</p>
          </div>
        ) : null}

        <dl className="field-list">
          {channel.hashtags ? (
            <FieldRow label="话题标签">
              <span className="tag-text">{channel.hashtags}</span>
            </FieldRow>
          ) : null}
          {channel.commentGuide ? (
            <FieldRow label="评论区">{channel.commentGuide}</FieldRow>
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

        <ChannelCopyBar text={copyText} secondary={channel.body} />
      </div>

      {canGenerate ? (
        <div className="studio-wrap">
          <ImageStudio
            suggestions={generationSuggestions}
            totalSuggestions={channel.imageSuggestions.length}
            omittedCount={omittedImageCount}
            slots={imageSlots}
            onUpdate={onUpdateImage}
            demoMode={demoMode}
          />
        </div>
      ) : null}

      <RawCard text={card.sections.xiaohongshu} label="小红书发布包原文" />
    </section>
  );
}
