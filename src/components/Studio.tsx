"use client";

import { useEffect, useRef, useState } from "react";
import type { ContentCard, VideoShot } from "@/lib/workflow-output";
import type { ImageSlot, ShotSlot } from "@/lib/media-types";
import { errorMessage, requestJson } from "@/lib/client-api";
import { Masthead } from "./Masthead";
import { StatusRail, type WorkflowPhase } from "./StatusRail";
import { WeiboPanel } from "./WeiboPanel";
import { XiaohongshuPanel } from "./XiaohongshuPanel";
import { VideoPanel } from "./VideoPanel";

interface RunResponse {
  ok: boolean;
  executeId?: string;
  msg?: string;
  code?: string;
}

interface StatusResponse {
  ok: boolean;
  status?: "running" | "success";
  cards?: ContentCard[];
  warnings?: string[];
  parseOk?: boolean;
  msg?: string;
  code?: string;
  rawStatus?: string;
}

interface MockResponse {
  ok: boolean;
  cards?: ContentCard[];
  warnings?: string[];
  msg?: string;
}

interface VideoCreateResponse {
  ok: boolean;
  taskId?: string;
  duration?: number;
  resolution?: string;
  msg?: string;
}

interface VideoStatusResponse {
  ok: boolean;
  status?: "processing" | "success";
  videoUrl?: string;
  rawStatus?: string;
  width?: number | null;
  height?: number | null;
  msg?: string;
  code?: string;
}

type Selected = {
  weibo: number;
  xiaohongshu: number;
  video: number;
};

const WORKFLOW_POLL_MS = 5_000;
const WORKFLOW_MAX_MS = 600_000;
const VIDEO_POLL_MS = 10_000;
const VIDEO_MAX_MS = 600_000;

const RETRYABLE_CODES = new Set([
  "UPSTREAM_NETWORK",
  "COZE_STATUS_TIMEOUT",
  "COZE_RATE_LIMITED",
  "COZE_UPSTREAM_ERROR",
  "MINIMAX_STATUS_TIMEOUT",
  "MINIMAX_RATE_LIMITED",
  "MINIMAX_UPSTREAM_ERROR",
  "MINIMAX_SYSTEM_BUSY",
]);

const INITIAL_SELECTED: Selected = {
  weibo: 0,
  xiaohongshu: 0,
  video: 0,
};

function nowMs(): number {
  return Date.now();
}

export function Studio() {
  const [keyword, setKeyword] = useState("");
  const [phase, setPhase] = useState<WorkflowPhase>("idle");
  const [message, setMessage] = useState(
    "等待选题。输入关键词后，系统会创建一个扣子异步工作流任务。",
  );
  const [warning, setWarning] = useState<string | undefined>();
  const [cards, setCards] = useState<ContentCard[]>([]);
  const [runMode, setRunMode] = useState<"live" | "demo">("live");
  const [executeId, setExecuteId] = useState<string | undefined>();
  const [runKey, setRunKey] = useState("run-0");
  const [selected, setSelected] = useState<Selected>(INITIAL_SELECTED);
  const [imageSlots, setImageSlots] = useState<
    Record<string, Record<number, ImageSlot>>
  >({});
  const [shotSlots, setShotSlots] = useState<
    Record<string, Record<number, ShotSlot>>
  >({});
  const [loadingDemo, setLoadingDemo] = useState(false);

  const runSeq = useRef(0);
  const activeRunKey = useRef("run-0");
  const workflowTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const workflowController = useRef<AbortController | null>(null);
  const workflowDeadline = useRef(0);
  const parseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultsRef = useRef<HTMLDivElement | null>(null);

  const videoTimers = useRef(
    new Map<string, ReturnType<typeof setTimeout>>(),
  );
  const videoControllers = useRef(new Map<string, AbortController>());
  const videoDeadlines = useRef(new Map<string, number>());
  const inflightShots = useRef(new Set<string>());

  const busy =
    phase === "submitting" || phase === "running" || phase === "parsing";

  function clearWorkflowPolling() {
    if (workflowTimer.current) {
      clearTimeout(workflowTimer.current);
      workflowTimer.current = null;
    }
    if (parseTimer.current) {
      clearTimeout(parseTimer.current);
      parseTimer.current = null;
    }
    workflowController.current?.abort();
    workflowController.current = null;
  }

  function clearVideoJobs() {
    for (const timer of videoTimers.current.values()) clearTimeout(timer);
    videoTimers.current.clear();
    for (const controller of videoControllers.current.values()) {
      controller.abort();
    }
    videoControllers.current.clear();
    videoDeadlines.current.clear();
    inflightShots.current.clear();
  }

  useEffect(() => {
    return () => {
      clearWorkflowPolling();
      clearVideoJobs();
    };
  }, []);

  function nextRunKey(): string {
    runSeq.current += 1;
    const key = `run-${runSeq.current}`;
    activeRunKey.current = key;
    setRunKey(key);
    return key;
  }

  function resetForNewRun(): string {
    clearWorkflowPolling();
    clearVideoJobs();
    const key = nextRunKey();
    setCards([]);
    setSelected(INITIAL_SELECTED);
    setImageSlots({});
    setShotSlots({});
    setExecuteId(undefined);
    setWarning(undefined);
    return key;
  }

  function updateImageSlot(
    cardKey: string,
    index: number,
    patch: Partial<ImageSlot>,
  ) {
    if (!cardKey) return;
    setImageSlots((previous) => {
      const currentCard = previous[cardKey] ?? {};
      const current: ImageSlot = currentCard[index] ?? { status: "idle" };
      return {
        ...previous,
        [cardKey]: {
          ...currentCard,
          [index]: { ...current, ...patch },
        },
      };
    });
  }

  function updateShotSlot(
    cardKey: string,
    shotNum: number,
    patch: Partial<ShotSlot>,
  ) {
    if (!cardKey) return;
    setShotSlots((previous) => {
      const currentCard = previous[cardKey] ?? {};
      const current: ShotSlot = currentCard[shotNum] ?? { status: "idle" };
      return {
        ...previous,
        [cardKey]: {
          ...currentCard,
          [shotNum]: { ...current, ...patch },
        },
      };
    });
  }

  function revealCards(
    nextCards: ContentCard[],
    mode: "live" | "demo",
    key: string,
    warnings?: string[],
  ) {
    if (activeRunKey.current !== key) return;
    const firstRecommended = (
      select: (card: ContentCard) => {
        decision: { status: string };
        hasContent: boolean;
      },
    ) => {
      const index = nextCards.findIndex((card) => {
        const channel = select(card);
        return (
          channel.decision.status === "recommended" && channel.hasContent
        );
      });
      return index >= 0 ? index : 0;
    };

    setCards(nextCards);
    setSelected({
      weibo: firstRecommended((card) => card.weibo),
      xiaohongshu: firstRecommended((card) => card.xiaohongshu),
      video: firstRecommended((card) => card.video),
    });
    setRunMode(mode);
    setPhase("done");
    setMessage(
      `内容解析完成 · ${nextCards.length} 个内容变体 · 微博 / 小红书 / 短视频各 ${nextCards.length} 个版本`,
    );
    setWarning(
      warnings && warnings.length > 0 ? warnings.join(" ") : undefined,
    );
    window.setTimeout(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
  }

  function scheduleWorkflowPoll(
    id: string,
    key: string,
    delay: number,
  ) {
    if (workflowTimer.current) clearTimeout(workflowTimer.current);
    workflowTimer.current = setTimeout(() => {
      workflowTimer.current = null;
      void pollWorkflow(id, key);
    }, Math.max(0, delay));
  }

  async function pollWorkflow(id: string, key: string): Promise<void> {
    if (activeRunKey.current !== key) return;

    if (nowMs() > workflowDeadline.current) {
      setPhase("error");
      setMessage(
        "工作流等待超过 10 分钟。任务可能仍在扣子运行，可重新查询结果；不需要重复创建任务。",
      );
      setWarning(undefined);
      return;
    }

    const controller = new AbortController();
    workflowController.current = controller;

    try {
      const payload = await requestJson<StatusResponse>(
        `/api/workflow/status?execute_id=${encodeURIComponent(id)}`,
        { signal: controller.signal },
      );
      if (activeRunKey.current !== key) return;

      if (payload.ok === false) {
        const code = payload.code ?? "";
        if (RETRYABLE_CODES.has(code)) {
          setPhase("running");
          setWarning(
            `${payload.msg ?? "查询暂时失败"} 5 秒后自动重新查询，不会重复创建任务。`,
          );
          scheduleWorkflowPoll(id, key, WORKFLOW_POLL_MS);
          return;
        }
        setPhase("error");
        setMessage(payload.msg || "工作流运行失败。");
        setWarning(undefined);
        return;
      }

      if (payload.status === "success") {
        setPhase("parsing");
        setMessage("工作流运行完成，正在递归解析多层 JSON 与内容卡片…");
        setWarning(undefined);
        const nextCards = Array.isArray(payload.cards) ? payload.cards : [];
        parseTimer.current = setTimeout(() => {
          parseTimer.current = null;
          if (activeRunKey.current !== key) return;
          if (nextCards.length === 0) {
            setPhase("error");
            setMessage(
              "工作流已成功结束，但没有解析出有效内容卡片。请检查工作流是否输出“===== 多平台内容卡片 =====”结构。",
            );
            setWarning(
              payload.warnings && payload.warnings.length > 0
                ? payload.warnings.join(" ")
                : undefined,
            );
            return;
          }
          revealCards(nextCards, "live", key, payload.warnings);
        }, 250);
        return;
      }

      setPhase("running");
      setWarning(undefined);
      setMessage(
        `工作流运行中 · 服务端每 5 秒查询一次${payload.rawStatus ? ` · ${payload.rawStatus}` : ""}`,
      );
      scheduleWorkflowPoll(id, key, WORKFLOW_POLL_MS);
    } catch (error) {
      if (controller.signal.aborted || activeRunKey.current !== key) return;
      if (nowMs() > workflowDeadline.current) {
        setPhase("error");        setMessage(
          "工作流等待超过 10 分钟。任务可能仍在扣子运行，可重新查询结果，不要重复创建。",
        );
        setWarning(undefined);
        return;
      }
      setPhase("running");
      setWarning(
        `${errorMessage(error)} 5 秒后自动重新查询；不会重复创建扣子任务。`,
      );
      scheduleWorkflowPoll(id, key, WORKFLOW_POLL_MS);
    } finally {
      if (workflowController.current === controller) {
        workflowController.current = null;
      }
    }
  }

  async function runWorkflow() {
    const trimmed = keyword.trim();
    if (!trimmed) {
      setPhase("error");
      setMessage("请先输入一个关键词，例如“咖啡豆”。");
      return;
    }

    const key = resetForNewRun();
    setRunMode("live");
    setPhase("submitting");
    setMessage("正在提交工作流，创建扣子异步任务…");

    try {
      const payload = await requestJson<RunResponse>("/api/workflow/run", {
        method: "POST",
        body: JSON.stringify({ keyword: trimmed }),
      });
      if (activeRunKey.current !== key) return;
      if (!payload.ok || !payload.executeId) {
        throw new Error(payload.msg || "扣子没有返回 execute_id。");
      }

      setExecuteId(payload.executeId);
      workflowDeadline.current = nowMs() + WORKFLOW_MAX_MS;
      setPhase("running");
      setMessage(
        "工作流运行中 · 已创建异步任务，服务端每 5 秒查询一次，最长等待 10 分钟。",
      );
      scheduleWorkflowPoll(payload.executeId, key, WORKFLOW_POLL_MS);
    } catch (error) {
      if (activeRunKey.current !== key) return;
      setPhase("error");
      setMessage(errorMessage(error));
      setWarning(undefined);
    }
  }

  function retryWorkflow() {
    if (!executeId) {
      void runWorkflow();
      return;
    }
    const key = activeRunKey.current;
    workflowDeadline.current = nowMs() + WORKFLOW_MAX_MS;
    setPhase("running");
    setMessage("正在重新查询扣子任务结果（不会重复创建任务）…");
    setWarning(undefined);
    scheduleWorkflowPoll(executeId, key, 500);
  }

  async function loadDemo() {
    if (busy || loadingDemo) return;
    const key = resetForNewRun();
    setRunMode("demo");
    setLoadingDemo(true);
    setPhase("submitting");
    setMessage("正在载入演示内容（不调用扣子工作流）…");
    try {
      const payload = await requestJson<MockResponse>("/api/workflow/mock");
      if (activeRunKey.current !== key) return;
      if (!payload.ok || !Array.isArray(payload.cards) || payload.cards.length === 0) {
        throw new Error(payload.msg || "演示数据解析失败。");
      }
      setExecuteId(undefined);
      setPhase("parsing");
      parseTimer.current = setTimeout(() => {
        parseTimer.current = null;
        revealCards(
          payload.cards ?? [],
          "demo",
          key,
          payload.warnings ?? ["当前为演示数据，不调用扣子工作流。"],
        );
      }, 180);
    } catch (error) {
      if (activeRunKey.current !== key) return;
      setPhase("error");
      setMessage(errorMessage(error));
    } finally {
      setLoadingDemo(false);
    }
  }

  function scheduleVideoPoll(
    cardKey: string,
    shot: VideoShot,
    taskId: string,
    delay: number,
  ) {
    const jobKey = `${cardKey}:${shot.num}`;
    const oldTimer = videoTimers.current.get(jobKey);
    if (oldTimer) clearTimeout(oldTimer);
    const timer = setTimeout(() => {
      videoTimers.current.delete(jobKey);
      void pollVideoStatus(cardKey, shot, taskId);
    }, Math.max(0, delay));
    videoTimers.current.set(jobKey, timer);
  }

  async function pollVideoStatus(
    cardKey: string,
    shot: VideoShot,
    taskId: string,
  ): Promise<void> {
    if (!cardKey.startsWith(`${activeRunKey.current}:`)) return;
    const jobKey = `${cardKey}:${shot.num}`;
    const deadline =
      videoDeadlines.current.get(jobKey) ?? nowMs() + VIDEO_MAX_MS;
    videoDeadlines.current.set(jobKey, deadline);

    if (nowMs() > deadline) {
      updateShotSlot(cardKey, shot.num, {
        status: "timeout",
        error:
          "已等待 10 分钟。任务可能仍在 MiniMax 运行，可继续查询；不要重复创建同一视频任务。",
        warning: undefined,
      });
      videoTimers.current.delete(jobKey);
      return;
    }

    const controller = new AbortController();
    videoControllers.current.set(jobKey, controller);

    try {
      const payload = await requestJson<VideoStatusResponse>(
        `/api/video/status?task_id=${encodeURIComponent(taskId)}`,
        { signal: controller.signal },
      );
      if (!cardKey.startsWith(`${activeRunKey.current}:`)) return;

      if (payload.ok === false) {
        const code = payload.code ?? "";
        if (RETRYABLE_CODES.has(code) && nowMs() < deadline) {
          updateShotSlot(cardKey, shot.num, {
            status: "polling",
            warning: `${payload.msg ?? "查询失败"} 10 秒后自动重新查询。`,
          });
          scheduleVideoPoll(cardKey, shot, taskId, VIDEO_POLL_MS);
          return;
        }
        updateShotSlot(cardKey, shot.num, {
          status: "error",
          error: payload.msg || "MiniMax 视频任务查询失败。",
          warning: undefined,
          taskId,
        });
        return;
      }

      if (payload.status === "success") {
        if (!payload.videoUrl) {
          updateShotSlot(cardKey, shot.num, {
            status: "error",
            error: "MiniMax 任务成功，但没有可用视频地址。可继续查询。",
            warning: undefined,
            taskId,
          });
          return;
        }
        updateShotSlot(cardKey, shot.num, {
          status: "success",
          videoUrl: payload.videoUrl,
          width: payload.width ?? null,
          height: payload.height ?? null,
          warning: undefined,
          error: undefined,
          taskId,
        });
        videoDeadlines.current.delete(jobKey);
        return;
      }

      updateShotSlot(cardKey, shot.num, {
        status: "polling",
        rawStatus: payload.rawStatus ?? "Processing",
        warning: undefined,
        taskId,
      });
      scheduleVideoPoll(cardKey, shot, taskId, VIDEO_POLL_MS);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (!cardKey.startsWith(`${activeRunKey.current}:`)) return;
      if (nowMs() >= deadline) {
        updateShotSlot(cardKey, shot.num, {
          status: "timeout",
          error:
            "已等待 10 分钟。任务可能仍在 MiniMax 运行，可继续查询；不要重复创建。",
          warning: undefined,
          taskId,
        });
        return;
      }
      updateShotSlot(cardKey, shot.num, {
        status: "polling",
        warning: `${errorMessage(error)} 10 秒后自动重新查询。`,
        taskId,
      });
      scheduleVideoPoll(cardKey, shot, taskId, VIDEO_POLL_MS);
    } finally {
      if (videoControllers.current.get(jobKey) === controller) {
        videoControllers.current.delete(jobKey);
      }
    }
  }

  async function startShot(cardKey: string, shot: VideoShot): Promise<void> {
    const jobKey = `${cardKey}:${shot.num}`;
    if (!cardKey || inflightShots.current.has(jobKey)) return;
    if (!cardKey.startsWith(`${activeRunKey.current}:`)) return;

    inflightShots.current.add(jobKey);
    updateShotSlot(cardKey, shot.num, {
      status: "creating",
      taskId: undefined,
      videoUrl: undefined,
      error: undefined,
      warning: undefined,
      rawStatus: "Submitting",
    });

    try {
      const payload = await requestJson<VideoCreateResponse>(
        "/api/video/generate",
        {
          method: "POST",
          body: JSON.stringify({
            prompt: shot.prompt,
            startSeconds: shot.startSeconds,
            endSeconds: shot.endSeconds,
          }),
        },
      );
      if (!cardKey.startsWith(`${activeRunKey.current}:`)) return;
      if (!payload.ok || !payload.taskId) {
        throw new Error(payload.msg || "MiniMax 没有返回 task_id。");
      }

      updateShotSlot(cardKey, shot.num, {
        status: "polling",
        taskId: payload.taskId,
        duration: payload.duration,
        resolution: payload.resolution,
        rawStatus: "Preparing",
        startedAt: nowMs(),
        error: undefined,
        warning: undefined,
      });
      videoDeadlines.current.set(jobKey, nowMs() + VIDEO_MAX_MS);
      scheduleVideoPoll(cardKey, shot, payload.taskId, VIDEO_POLL_MS);
    } catch (error) {
      if (!cardKey.startsWith(`${activeRunKey.current}:`)) return;
      updateShotSlot(cardKey, shot.num, {
        status: "error",
        error: errorMessage(error),
        taskId: undefined,
      });
    } finally {
      inflightShots.current.delete(jobKey);
    }
  }

  function resumeShot(cardKey: string, shot: VideoShot, taskId: string) {
    if (!cardKey.startsWith(`${activeRunKey.current}:`)) return;
    const jobKey = `${cardKey}:${shot.num}`;
    const oldTimer = videoTimers.current.get(jobKey);
    if (oldTimer) clearTimeout(oldTimer);
    videoControllers.current.get(jobKey)?.abort();
    videoControllers.current.delete(jobKey);
    videoDeadlines.current.set(jobKey, nowMs() + VIDEO_MAX_MS);
    updateShotSlot(cardKey, shot.num, {
      status: "polling",
      taskId,
      error: undefined,
      warning: undefined,
      rawStatus: "Querying",
    });
    scheduleVideoPoll(cardKey, shot, taskId, 0);
  }

  const xhsCard = cards[selected.xiaohongshu];
  const videoCard = cards[selected.video];
  const xhsMediaKey = xhsCard ? `${runKey}:${xhsCard.id}` : "";
  const videoMediaKey = videoCard ? `${runKey}:${videoCard.id}` : "";
  const canRun = !busy;

  return (
    <main className="desk-shell">
      <Masthead />

      <section className="assignment" aria-labelledby="assignment-title">
        <div className="assignment-index">
          <span>INPUT</span>
          <strong>01</strong>
        </div>
        <form
          className="min-w-0 flex-1"
          onSubmit={(event) => {
            event.preventDefault();
            void runWorkflow();
          }}
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <label htmlFor="keyword" className="assignment-label" id="assignment-title">
              选题关键词 / ASSIGNMENT
            </label>
            <p className="text-[10px] tracking-[0.14em] text-[var(--muted)]">
              COZE ASYNC WORKFLOW · INPUT PARAM {`{ keyword }`}
            </p>
          </div>

          <div className="assignment-row">
            <input
              id="keyword"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              disabled={busy}
              maxLength={80}
              placeholder="例如：咖啡豆、办公室手冲、咖啡渣回收"
              className="keyword-input"
              autoComplete="off"
            />
            <button
              type="submit"
              className="run-button"
              disabled={!canRun || !keyword.trim()}
            >
              {phase === "submitting" ? "提交中…" : "运行工作流"}
              <span aria-hidden="true">→</span>
            </button>
          </div>

          <div className="assignment-foot">
            <p>
              工作流负责新闻搜索、商品匹配、推荐决策与文案生成。运行可能需要 2–5
              分钟；页面会轮询，不需要保持长连接。
            </p>
            <button
              type="button"
              onClick={() => void loadDemo()}
              disabled={busy || loadingDemo}
              className="demo-button"
            >
              {loadingDemo ? "载入中…" : "载入演示内容（不调用扣子）"}
            </button>
          </div>
        </form>
      </section>

      <StatusRail
        phase={phase}
        message={message}
        executeId={executeId}
        warning={warning}
        onRetry={phase === "error" ? retryWorkflow : undefined}
        retryLabel={executeId ? "重新查询结果" : "重新提交工作流"}
      />

      {cards.length === 0 ? (
        <section className="empty-proofs" aria-label="等待内容">
          <div className="empty-proofs-head">
            <p>PROOFS / 三刊校样</p>
            <span>等待扣子工作流返回内容卡片</span>
          </div>
          <div className="empty-desk-grid">
            {[
              ["01", "微博", "WEIBO", "var(--weibo)"],
              ["02", "小红书", "REDNOTE", "var(--xhs)"],
              ["03", "短视频", "VIDEO", "var(--video)"],
            ].map(([number, title, english, color]) => (
              <div
                key={english}
                className="empty-desk"
                style={{ borderTopColor: color }}
              >
                <span>{number}</span>
                <h2>{title}</h2>
                <p>{english}</p>
                <div className="empty-desk-line" />
                <small>等待生成 · AWAITING COPY</small>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="proofs" ref={resultsRef} aria-labelledby="proofs-title">
          <div className="proofs-heading">
            <div>
              <p className="proofs-kicker">PROOFS / 三刊校样</p>
              <h2 id="proofs-title">本期内容变体</h2>
            </div>
            <div className="proofs-meta">
              <span className={runMode === "demo" ? "meta-demo" : "meta-live"}>
                {runMode === "demo" ? "DEMO DATA" : "LIVE WORKFLOW"}
              </span>
              <span>{String(cards.length).padStart(2, "0")} TOPICS</span>
              <span>3 CHANNELS EACH</span>
            </div>
          </div>

          {runMode === "demo" ? (
            <div className="demo-banner">
              <strong>演示数据</strong>
              仅用于界面与解析验收，不调用扣子工作流。若点击配图或视频生成按钮，仍会调用真实
              MiniMax 接口并可能产生费用。
            </div>
          ) : null}

          <div className="desk-grid">
            <WeiboPanel
              cards={cards}
              index={selected.weibo}
              onIndexChange={(index) =>
                setSelected((previous) => ({ ...previous, weibo: index }))
              }
            />
            <XiaohongshuPanel
              cards={cards}
              index={selected.xiaohongshu}
              onIndexChange={(index) =>
                setSelected((previous) => ({ ...previous, xiaohongshu: index }))
              }
              imageSlots={imageSlots[xhsMediaKey]}
              onUpdateImage={(index, patch) =>
                updateImageSlot(xhsMediaKey, index, patch)
              }
            />
            <VideoPanel
              cards={cards}
              index={selected.video}
              onIndexChange={(index) =>
                setSelected((previous) => ({ ...previous, video: index }))
              }
              shotSlots={shotSlots[videoMediaKey]}
              onGenerateShot={(shot) => startShot(videoMediaKey, shot)}
              onResumeShot={(shot, taskId) =>
                resumeShot(videoMediaKey, shot, taskId)
              }
            />
          </div>
        </section>
      )}
    </main>
  );
}
