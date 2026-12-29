"use client";

import { useState } from "react";
import { errorMessage, requestJson } from "@/lib/client-api";
import type { ImageSlot } from "@/lib/media-types";

interface ImageStudioProps {
  suggestions: string[];
  totalSuggestions?: number;
  omittedCount?: number;
  slots: Record<number, ImageSlot> | undefined;
  onUpdate: (index: number, patch: Partial<ImageSlot>) => void;
  demoMode?: boolean;
}

interface ImageResponse extends Record<string, unknown> {
  ok: boolean;
  url?: string;
  model?: string;
  prompt?: string;
  msg?: string;
}

export function ImageStudio({
  suggestions,
  totalSuggestions,
  omittedCount = 0,
  slots = {},
  onUpdate,
  demoMode = false,
}: ImageStudioProps) {
  const [generatingAll, setGeneratingAll] = useState(false);

  const successCount = suggestions.filter(
    (_, index) => slots[index]?.status === "success" && slots[index]?.url,
  ).length;
  const pendingIndexes = suggestions
    .map((_, index) => index)
    .filter((index) => slots[index]?.status !== "success");
  const busy = generatingAll;

  async function generateOne(index: number): Promise<boolean> {
    if (demoMode) return false;
    const suggestion = suggestions[index];
    if (!suggestion) return false;
    if (slots[index]?.status === "loading") return false;
    onUpdate(index, {
      status: "loading",
      error: undefined,
      url: undefined,
      prompt: suggestion,
    });

    try {
      const payload = await requestJson<ImageResponse>("/api/image/generate", {
        method: "POST",
        body: JSON.stringify({ prompt: suggestion }),
      });
      if (!payload.ok || !payload.url) {
        throw new Error(payload.msg || "MiniMax 未返回可用图片。");
      }
      onUpdate(index, {
        status: "success",
        url: payload.url,
        model: payload.model,
        prompt: payload.prompt,
        error: undefined,
      });
      return true;
    } catch (error) {
      onUpdate(index, {
        status: "error",
        error: errorMessage(error),
      });
      return false;
    }
  }

  async function generateAll() {
    if (demoMode) return;
    if (pendingIndexes.length === 0 || generatingAll) return;
    const confirmed = window.confirm(
      `将调用 MiniMax 生图接口 ${pendingIndexes.length} 次（每个建议独立一张），可能产生对应费用。是否继续？`,
    );
    if (!confirmed) return;

    setGeneratingAll(true);
    for (const index of pendingIndexes) {
      await generateOne(index);
    }
    setGeneratingAll(false);
  }

  if (suggestions.length === 0) {
    return (
      <div className="studio-block">
        <div className="studio-heading">
          <h3>配图工作台</h3>
          <span className="studio-count">0 张</span>
        </div>
        <p className="empty-copy">
          工作流未提供“配图建议”。本渠道不会自动臆造图片 Prompt。
        </p>
      </div>
    );
  }

  return (
    <div className="studio-block">
      <div className="studio-heading">
        <div>
          <p className="studio-kicker">MINIMAX IMAGE / 3:4</p>
          <h3>配图工作台</h3>
        </div>
        <span className="studio-count">
          {successCount} / {suggestions.length}
        </span>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="studio-note">
          每条建议单独生成一张图；服务端统一补充竖版 3:4、自然光、杂志感与版权约束。
        </p>
        <button
          type="button"
          className="action-button action-button-accent"
          onClick={generateAll}
          disabled={demoMode || busy || pendingIndexes.length === 0}
        >
          {demoMode
            ? "演示模式 · 示例素材"
            : generatingAll
              ? `生成中 ${successCount}/${suggestions.length}`
              : pendingIndexes.length === 0
                ? "全部配图已生成"
                : `一键生成全部配图（${pendingIndexes.length} 次调用）`}
        </button>
      </div>

      <p className="cost-note">
        {demoMode
          ? "在线演示使用本地示例图片，不会调用 MiniMax，也不会产生任何费用。"
          : "生图按次计费，可能产生 MiniMax 费用。单张失败不会清空其他成功图片，可单独重试。返回图片链接有效期为 24 小时。"}
        {omittedCount > 0
          ? ` 工作流共提供 ${totalSuggestions ?? suggestions.length + omittedCount} 条建议，当前按配置只生成前 ${suggestions.length} 张。`
          : ""}
      </p>

      <div className="image-grid">
        {suggestions.map((suggestion, index) => {
          const slot = slots[index];
          const isLoading = slot?.status === "loading";
          return (
            <figure key={`${index}-${suggestion.slice(0, 24)}`} className="image-card">
              <div className="image-frame">
                {slot?.url ? (
                  // Remote MiniMax URLs are dynamic; next/image host allowlisting would block them.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={slot.url}
                    alt={`配图 ${index + 1}：${suggestion}`}
                    className="h-full w-full object-cover"
                    loading={demoMode ? "eager" : "lazy"}
                  />
                ) : (
                  <div
                    className={`image-placeholder ${isLoading ? "image-placeholder-loading" : ""}`}
                  >
                    <span className="image-index">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span>{isLoading ? "GENERATING / 生成中" : "3:4 / PENDING"}</span>
                  </div>
                )}
                {isLoading ? (
                  <div className="image-loading-veil">
                    <span className="loader-line" />
                    <span>MiniMax 正在生成第 {index + 1} 张</span>
                  </div>
                ) : null}
              </div>

              <figcaption>
                <p className="image-prompt">
                  <span>PROMPT {String(index + 1).padStart(2, "0")}</span>
                  {suggestion}
                </p>

                {slot?.status === "error" ? (
                  <p className="inline-error" role="alert">
                    {slot.error}
                  </p>
                ) : null}

                <div className="mt-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    className="action-button"
                    onClick={() => void generateOne(index)}
                    disabled={demoMode || busy || isLoading}
                  >
                    {demoMode
                      ? "演示素材"
                      : isLoading
                        ? "生成中…"
                        : slot?.status === "success"
                          ? "重新生成"
                          : slot?.status === "error"
                            ? "重试此张"
                            : "生成此张"}
                  </button>
                  {slot?.url ? (
                    <a
                      href={slot.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-link"
                    >
                      打开原图 ↗
                    </a>
                  ) : (
                    <span className="text-[10px] tracking-[0.12em] text-[var(--muted)]">
                      1 CALL
                    </span>
                  )}
                </div>
              </figcaption>
            </figure>
          );
        })}
      </div>
    </div>
  );
}
