"use client";

import { useState } from "react";
import type { VideoShot } from "@/lib/workflow-output";
import type { ShotSlot } from "@/lib/media-types";
import {
  buildCombinedFilmShot,
  videoDurationForShot,
} from "@/lib/video-shots";

interface ShotStudioProps {
  shots: VideoShot[];
  slots: Record<number, ShotSlot> | undefined;
  onGenerate: (film: VideoShot) => Promise<void>;
  onResume: (film: VideoShot, taskId: string) => void;
  demoMode?: boolean;
}

export function ShotStudio({
  shots,
  slots = {},
  onGenerate,
  onResume,
  demoMode = false,
}: ShotStudioProps) {
  const [starting, setStarting] = useState(false);
  const film = buildCombinedFilmShot(shots);
  const slot = slots[0];
  const targetDuration = videoDurationForShot(film.targetSeconds);
  const duration = slot?.duration ?? targetDuration;
  const resolution = slot?.resolution ?? "768P";
  const isBusy = slot?.status === "creating" || slot?.status === "polling";
  const success = slot?.status === "success" && Boolean(slot.videoUrl);

  async function generateFilm() {
    if (demoMode) return;
    if (isBusy || starting) return;
    const confirmed = window.confirm(
      `将调用 1 次 MiniMax，把 ${shots.length} 个分镜合并成一条 ${targetDuration} 秒连续视频，可能产生对应费用。是否继续？`,
    );
    if (!confirmed) return;

    setStarting(true);
    try {
      await onGenerate(film);
    } finally {
      setStarting(false);
    }
  }

  function primaryAction() {
    if (demoMode) return;
    if (slot?.taskId && (slot.status === "timeout" || slot.status === "error")) {
      onResume(film, slot.taskId);
      return;
    }
    void generateFilm();
  }

  const primaryLabel = demoMode
    ? "演示模式 · 示例素材"
    : isBusy
      ? "生成中…"
      : success
        ? "重新生成整片"
        : slot?.taskId && (slot.status === "timeout" || slot.status === "error")
          ? "继续查询"
          : `生成完整视频 · ${targetDuration} 秒`;

  if (shots.length === 0) {
    return (
      <div className="studio-block">
        <div className="studio-heading">
          <h3>整片工作台</h3>
          <span className="studio-count">0 镜</span>
        </div>
        <p className="empty-copy">
          工作流没有给出可解析的分镜。不会用占位镜头替代，也不会调用 MiniMax。
        </p>
      </div>
    );
  }

  return (
    <div className="studio-block">
      <div className="studio-heading">
        <div>
          <p className="studio-kicker">MINIMAX VIDEO / ONE FILM / 9:16</p>
          <h3>整片工作台</h3>
        </div>
        <span className="studio-count">
          {demoMode ? "DEMO" : success ? "READY" : "1 条"}
        </span>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="studio-note">
          {shots.length} 个分镜合并为 <strong>一条连续视频</strong>
          ，提示词要求动作、视线、运镜和光影自然衔接
          {shots.length > 1 ? `，不再拆成 ${shots.length} 个独立视频` : ""}。
        </p>
        <button
          type="button"
          className="action-button action-button-accent"
          onClick={primaryAction}
          disabled={demoMode || isBusy || starting}
        >
          {primaryLabel}
        </button>
      </div>

      <p className="cost-note">
        {demoMode
          ? "在线演示使用本地示例视频与 Mock 分镜，不会调用 MiniMax，也不会产生任何费用。"
          : `费用提示：整片只调用 1 次 MiniMax 视频生成。MiniMax-Hailuo-2.3 单段最长 10 秒，因此原始分镜会被压缩成一条 ${targetDuration} 秒成片；分镜时间轴仅作为叙事顺序参考。`}
      </p>

      <div className="film-layout">
        <div className="film-column">
          <div className="film-frame">
            {slot?.videoUrl ? (
              <video
                src={slot.videoUrl}
                controls
                playsInline
                preload="metadata"
                className={`h-full w-full ${demoMode ? "object-cover" : "object-contain"}`}
              />
            ) : (
              <div className="shot-placeholder">
                <span className="shot-placeholder-mark">9:16</span>
                <span>
                  {slot?.status === "polling"
                    ? "MiniMax 正在生成完整视频"
                    : slot?.status === "creating"
                      ? "正在提交整片任务"
                      : "单一连续视频待生成"}
                </span>
                {isBusy ? (
                  <span className="shot-status-line">
                    {slot?.rawStatus || "Preparing"} · 每 10 秒查询
                  </span>
                ) : null}
              </div>
            )}
          </div>

          {slot?.status === "error" ? (
            <p className="inline-error" role="alert">
              {slot.error}
            </p>
          ) : null}
          {slot?.status === "timeout" ? (
            <p className="inline-warning" role="status">
              {slot.error || "已等待 10 分钟，任务可能仍在运行。"}
            </p>
          ) : null}
          {slot?.warning ? (
            <p className="inline-warning" role="status">
              {slot.warning}
            </p>
          ) : null}

          <div className="shot-meta">
            <span>原始 {Math.round(film.targetSeconds)}s</span>
            <span>实际请求 {duration}s</span>
            <span>{resolution}</span>
            <span>
              {demoMode
                ? "DEMO SAMPLE"
                : slot?.taskId
                  ? `TASK …${slot.taskId.slice(-6)}`
                  : "未提交"}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            {!demoMode &&
            (slot?.status === "error" || slot?.status === "timeout") &&
            slot.taskId ? (
              <button
                type="button"
                className="action-button"
                onClick={() => void generateFilm()}
              >
                重拍（新任务）
              </button>
            ) : null}
            {slot?.status === "timeout" && slot.taskId ? (
              <span className="text-[10px] leading-5 text-[var(--muted)]">
                可继续查询原任务；重拍会创建新任务并产生费用。
              </span>
            ) : null}
          </div>

          <details className="shot-details">
            <summary>查看合并后的整片提示词</summary>
            <p>{film.prompt}</p>
          </details>
        </div>

        <div className="storyboard-panel">
          <p className="studio-kicker">SHOT ORDER / 分镜衔接</p>
          <h4>按顺序合成一条视频</h4>
          <ol className="storyboard-list">
            {shots.map((shot, index) => (
              <li key={`${shot.num}-${shot.timeRange}`}>
                <span className="storyboard-index">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <p className="storyboard-time">{shot.timeRange}</p>
                  <p className="storyboard-visual">{shot.visual}</p>
                  {shot.voiceover ? (
                    <p className="storyboard-voice">口播：{shot.voiceover}</p>
                  ) : null}
                  {index < shots.length - 1 ? (
                    <p className="storyboard-transition">
                      自然过渡 → 下一镜（动作 / 视线 / 运镜匹配）
                    </p>
                  ) : (
                    <p className="storyboard-transition">收束全片</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
