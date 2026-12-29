"use client";

import type { ReactNode } from "react";
import type { ChannelDecision, ContentCard } from "@/lib/workflow-output";
import { CopyButton } from "./CopyButton";

interface DecisionStampProps {
  decision: ChannelDecision;
  hasContent: boolean;
}

export function DecisionStamp({ decision, hasContent }: DecisionStampProps) {
  if (decision.status === "skipped") {
    return (
      <div className="stamp stamp-skip" title={decision.raw}>
        <span>待重发</span>
        <small>SKIPPED</small>
      </div>
    );
  }
  if (decision.status === "recommended" && !hasContent) {
    return (
      <div className="stamp stamp-missing">
        <span>内容缺失</span>
        <small>MISSING</small>
      </div>
    );
  }
  if (decision.status === "recommended") {
    return (
      <div className="stamp stamp-recommend">
        <span>推荐</span>
        <small>ROUTED</small>
      </div>
    );
  }
  return (
    <div className="stamp stamp-review">
      <span>待判断</span>
      <small>REVIEW</small>
    </div>
  );
}

interface ChannelHeadingProps {
  ordinal: string;
  english: string;
  title: string;
  accent: string;
  card: ContentCard;
  decision: ChannelDecision;
  hasContent: boolean;
  total: number;
}

export function ChannelHeading({
  ordinal,
  english,
  title,
  accent,
  card,
  decision,
  hasContent,
  total,
}: ChannelHeadingProps) {
  return (
    <header className="channel-heading" style={{ borderTopColor: accent }}>
      <div className="flex min-w-0 items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="channel-ordinal"
            style={{ color: accent, borderColor: accent }}
          >
            {ordinal}
          </span>
          <div className="min-w-0">
            <p className="channel-kicker">{english}</p>
            <h2 className="channel-title">{title}</h2>
            <p className="mt-1 text-[10px] tracking-[0.16em] text-[var(--muted)]">
              {total} 个内容变体
            </p>
          </div>
        </div>
        <DecisionStamp decision={decision} hasContent={hasContent} />
      </div>
      <p className="mt-3 border-t border-[var(--rule-soft)] pt-2 text-[11px] leading-5 text-[var(--muted)]">
        <span className="tracking-[0.16em]">TOPIC / </span>
        {card.newsTitle}
      </p>
    </header>
  );
}

interface VariantNavProps {
  cards: ContentCard[];
  index: number;
  onChange: (index: number) => void;
  accent: string;
  noun?: string;
}

export function VariantNav({
  cards,
  index,
  onChange,
  accent,
  noun = "内容变体",
}: VariantNavProps) {
  if (cards.length === 0) return null;
  const safeIndex = Math.min(index, cards.length - 1);

  return (
    <div className="variant-nav">
      <button
        type="button"
        onClick={() => onChange(Math.max(0, safeIndex - 1))}
        disabled={safeIndex === 0}
        className="variant-arrow"
        aria-label={`上一个${noun}`}
      >
        ←
      </button>
      <div className="min-w-0 flex-1 text-center">
        <p className="variant-label">
          {noun} <strong>{String(safeIndex + 1).padStart(2, "0")}</strong>
          <span> / {String(cards.length).padStart(2, "0")}</span>
        </p>
        <div className="variant-dots" role="tablist" aria-label={noun}>
          {cards.map((card, dotIndex) => (
            <button
              key={card.id}
              type="button"
              role="tab"
              aria-selected={dotIndex === safeIndex}
              aria-label={`${noun} ${dotIndex + 1}`}
              onClick={() => onChange(dotIndex)}
              className={`variant-dot ${dotIndex === safeIndex ? "variant-dot-active" : ""}`}
              style={
                dotIndex === safeIndex
                  ? { backgroundColor: accent, borderColor: accent }
                  : undefined
              }
            >
              {String(dotIndex + 1).padStart(2, "0")}
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={() => onChange(Math.min(cards.length - 1, safeIndex + 1))}
        disabled={safeIndex >= cards.length - 1}
        className="variant-arrow"
        aria-label={`下一个${noun}`}
      >
        →
      </button>
    </div>
  );
}

interface SkipNoticeProps {
  decision: ChannelDecision;
  action: string;
}

export function SkipNotice({ decision, action }: SkipNoticeProps) {
  return (
    <div className="skip-notice">
      <p className="skip-kicker">CHANNEL HOLD / 渠道跳过</p>
      <p className="mt-1 text-sm leading-6">
        工作流明确判定本渠道不推荐。<strong className="font-semibold">{action}</strong>
      </p>
      <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
        原因：{decision.reason || decision.raw || "工作流未补充原因"}
      </p>
    </div>
  );
}

export function MissingNotice({ children }: { children: ReactNode }) {
  return (
    <div className="missing-notice">
      <p className="text-xs font-semibold tracking-[0.16em]">CONTENT MISSING</p>
      <p className="mt-1 text-sm leading-6">{children}</p>
    </div>
  );
}

interface RawCardProps {
  text: string;
  label?: string;
}

export function RawCard({ text, label = "工作流原始卡片" }: RawCardProps) {
  const copyText = text.trim();
  return (
    <details className="raw-details">
      <summary>
        <span>{label}</span>
        <span className="raw-summary-en">RAW TEXT</span>
      </summary>
      <div className="raw-body">
        <div className="mb-2 flex justify-end">
          <CopyButton text={copyText} label="复制原文" compact />
        </div>
        <pre>{text || "无原文"}</pre>
      </div>
    </details>
  );
}

export function FieldRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="field-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function Checklist({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <details className="checklist" open>
      <summary>
        统一审核清单 <span>{items.length} 项 / CHECKLIST</span>
      </summary>
      <ol>
        {items.map((item, index) => (
          <li key={`${index}-${item}`}>
            <span>{String(index + 1).padStart(2, "0")}</span>
            {item}
          </li>
        ))}
      </ol>
    </details>
  );
}

export function ChannelCopyBar({
  text,
  secondary,
}: {
  text: string;
  secondary?: string;
}) {
  return (
    <div className="channel-copy-bar">
      <CopyButton text={text} label="复制发布包" />
      {secondary ? (
        <CopyButton text={secondary} label="仅复制正文" compact />
      ) : null}
    </div>
  );
}
