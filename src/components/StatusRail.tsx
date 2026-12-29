"use client";

export type WorkflowPhase =
  | "idle"
  | "submitting"
  | "running"
  | "parsing"
  | "done"
  | "error";

interface StatusRailProps {
  phase: WorkflowPhase;
  message: string;
  executeId?: string;
  warning?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

const STEPS = [
  { label: "提交工作流", en: "SUBMIT" },
  { label: "工作流运行中", en: "RUN" },
  { label: "正在查询结果", en: "POLL" },
  { label: "内容解析完成", en: "PARSE" },
];

function stepState(
  index: number,
  phase: WorkflowPhase,
  hasExecuteId: boolean,
): "pending" | "active" | "done" | "error" {
  if (phase === "idle") return "pending";
  if (phase === "error") {
    if (hasExecuteId) {
      return index < 3 ? "done" : "error";
    }
    return index === 0 ? "error" : "pending";
  }
  if (phase === "submitting") {
    return index === 0 ? "active" : "pending";
  }
  if (phase === "running") {
    if (index === 0) return "done";
    if (index === 1 || index === 2) return "active";
    return "pending";
  }
  if (phase === "parsing") {
    return index < 3 ? "done" : "active";
  }
  return "done";
}

export function StatusRail({
  phase,
  message,
  executeId,
  warning,
  onRetry,
  retryLabel = "重新查询",
}: StatusRailProps) {
  const isError = phase === "error";
  const isWorking =
    phase === "submitting" || phase === "running" || phase === "parsing";

  return (
    <section
      className={`status-rail ${isError ? "status-rail-error" : ""}`}
      aria-live="polite"
    >
      <div className="status-topline">
        <div className="flex items-center gap-3">
          <span className={`status-light ${isWorking ? "status-light-live" : ""}`} />
          <p className="status-kicker">WORKFLOW STATUS / 工作流状态</p>
        </div>
        <p className="status-message">{message}</p>
      </div>

      <div className="status-steps">
        {STEPS.map((step, index) => {
          const state = stepState(index, phase, Boolean(executeId));
          return (
            <div key={step.en} className={`status-step status-step-${state}`}>
              <span className="status-step-index">
                {state === "done" ? "✓" : String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <p>{step.label}</p>
                <span>{step.en}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="status-foot">
        <div className="min-w-0">
          {executeId ? (
            <p className="status-id">
              EXECUTE_ID / <code>{executeId}</code>
            </p>
          ) : (
            <p className="status-id">
              异步任务模式 · 每 5 秒查询一次 · 最长等待 10 分钟
            </p>
          )}
          {warning ? <p className="status-warning">{warning}</p> : null}
        </div>
        {isError && onRetry ? (
          <button
            type="button"
            className="action-button action-button-accent"
            onClick={onRetry}
          >
            {retryLabel}
          </button>
        ) : null}
      </div>
    </section>
  );
}
