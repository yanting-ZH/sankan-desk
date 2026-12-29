"use client";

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

const ACCENT = "#b42318";

function safeLink(value: string): string {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : "";
  } catch {
    return "";
  }
}

interface WeiboPanelProps {
  cards: ContentCard[];
  index: number;
  onIndexChange: (index: number) => void;
}

export function WeiboPanel({ cards, index, onIndexChange }: WeiboPanelProps) {
  const card = cards[Math.min(index, cards.length - 1)];
  if (!card) return null;
  const channel = card.weibo;
  const skipped = channel.decision.status === "skipped";
  const link = safeLink(card.newsLink);
  const copyText = [
    channel.copy,
    channel.product ? `\n推荐商品：${channel.product}` : "",
    channel.basis ? `商品依据：${channel.basis}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <section className="channel-panel" style={{ borderTopColor: ACCENT }}>
      <ChannelHeading
        ordinal="01"
        english="WEIBO / 微博"
        title="微博"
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
            action="本渠道不生成媒体，也不产生 MiniMax 费用。"
          />
        ) : null}

        {!channel.hasContent && !skipped ? (
          <MissingNotice>
            工作流标记为推荐，但没有解析到“微博文案”。请检查工作流输出，而不是直接判定为不推荐。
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
          <FieldRow label="商品依据">
            {channel.basis || <span className="text-[var(--muted)]">未提供</span>}
          </FieldRow>
          <FieldRow label="经营指标">
            {channel.metrics || <span className="text-[var(--muted)]">未提供</span>}
          </FieldRow>
          {link ? (
            <FieldRow label="新闻链接">
              <a href={link} target="_blank" rel="noreferrer" className="text-link">
                查看原始报道 ↗
              </a>
            </FieldRow>
          ) : null}
        </dl>

        <div className="copy-paper">
          <p className="copy-label">微博文案 / POST</p>
          {channel.copy ? (
            <p className="copy-body">{channel.copy}</p>
          ) : (
            <p className="empty-copy">无微博文案</p>
          )}
        </div>

        {channel.reviewNote ? (
          <div className="review-note">
            <span>人工审核提醒</span>
            <p>{channel.reviewNote}</p>
          </div>
        ) : null}

        <Checklist items={card.checklist} />

        <ChannelCopyBar text={copyText} />
      </div>

      <RawCard text={card.sections.weibo} label="微博发布包原文" />
    </section>
  );
}
