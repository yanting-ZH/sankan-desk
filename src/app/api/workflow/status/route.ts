import {
  envValue,
  isRecord,
  jsonError,
  jsonOk,
  missingEnvResponse,
  normalizeBaseUrl,
  numberFrom,
  readJsonResponse,
} from "@/lib/api-utils";
import { parseWorkflowOutput } from "@/lib/workflow-output";
import {
  cozeHttpError,
  cozeWorkflowFailed,
  isAbortError,
  networkError,
} from "@/lib/upstream-errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const COZE_BASE = "https://api.coze.cn";
const EXECUTE_ID_RE = /^[A-Za-z0-9_-]{1,200}$/;

function valueInsensitive(
  record: Record<string, unknown>,
  keys: string | string[],
): unknown {
  const candidates = Array.isArray(keys) ? keys : [keys];
  const entries = Object.entries(record);
  for (const key of candidates) {
    const hit = entries.find(([candidate]) => candidate.toLowerCase() === key);
    if (hit) return hit[1];
  }
  return undefined;
}

function findHistory(payload: unknown): Record<string, unknown> | null {
  if (Array.isArray(payload)) {
    for (const item of payload) {
      const found = findHistory(item);
      if (found) return found;
    }
    return null;
  }
  if (!isRecord(payload)) return null;

  const status = valueInsensitive(payload, "execute_status");
  if (status !== undefined) return payload;

  for (const key of ["histories", "history", "run_history", "data", "result"]) {
    const child = valueInsensitive(payload, key);
    if (child !== undefined) {
      const found = findHistory(child);
      if (found) return found;
    }
  }
  return null;
}

function normalizeStatus(value: unknown): "running" | "success" | "fail" {
  const status = String(value ?? "").toLowerCase();
  if (["success", "succeeded", "completed", "finish", "finished"].includes(status)) {
    return "success";
  }
  if (["fail", "failed", "error", "canceled", "cancelled"].includes(status)) {
    return "fail";
  }
  return "running";
}

export async function GET(request: Request) {
  const token = envValue("APP_COZE_API_TOKEN");
  const workflowId = envValue("COZE_WORKFLOW_ID");
  if (!token || !workflowId) {
    return missingEnvResponse(
      [
        ...(!token ? ["APP_COZE_API_TOKEN"] : []),
        ...(!workflowId ? ["COZE_WORKFLOW_ID"] : []),
      ],
    );
  }

  const executeId = new URL(request.url).searchParams.get("execute_id")?.trim() ?? "";
  if (!EXECUTE_ID_RE.test(executeId)) {
    return jsonError("execute_id 缺失或格式不正确。", "INVALID_EXECUTE_ID", 400);
  }

  const normalizedBase = normalizeBaseUrl(envValue("COZE_API_BASE"), COZE_BASE);
  if (!normalizedBase.ok) {
    return jsonError("COZE_API_BASE 配置不是合法的 URL。", "ENV_INVALID", 500);
  }

  const historyUrl = `${normalizedBase.base}/v1/workflows/${encodeURIComponent(
    workflowId,
  )}/run_histories/${encodeURIComponent(executeId)}`;

  try {
    const response = await fetch(historyUrl, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });

    const payload = await readJsonResponse(response);
    const code =
      isRecord(payload) ? numberFrom(payload.code) : null;

    if (!response.ok || (code !== null && code !== 0)) {
      const friendly = cozeHttpError(response.status, code);
      console.error("[coze/status] upstream rejected", {
        httpStatus: response.status,
        code,
      });
      return jsonError(friendly.msg, friendly.code, friendly.status);
    }

    const history = findHistory(payload);
    if (!history) {
      return jsonError(
        "扣子返回中没有运行记录，请稍后重新查询；不要重复创建工作流任务。",
        "COZE_HISTORY_MISSING",
        502,
      );
    }

    const rawStatus = valueInsensitive(history, "execute_status") ?? "Running";
    const status = normalizeStatus(rawStatus);

    if (status === "fail") {
      const errorCode = valueInsensitive(history, "error_code");
      const numericErrorCode = numberFrom(errorCode);
      const friendly = cozeWorkflowFailed(numericErrorCode);
      console.error("[coze/status] workflow failed", {
        errorCode: numericErrorCode,
      });
      return jsonError(friendly.msg, friendly.code, friendly.status);
    }

    if (status === "running") {
      return jsonOk({
        status: "running",
        rawStatus: String(rawStatus),
        executeId,
      });
    }

    const rawOutput = valueInsensitive(history, "output");
    const output =
      typeof rawOutput === "string" && !rawOutput.trim()
        ? history
        : (rawOutput ?? history);
    const parsed = parseWorkflowOutput(output);

    if (parsed.cards.length === 0) {
      return jsonOk({
        status: "success",
        rawStatus: String(rawStatus),
        executeId,
        cards: [],
        warnings: parsed.warnings,
        parseOk: false,
      });
    }

    return jsonOk({
      status: "success",
      rawStatus: String(rawStatus),
      executeId,
      cards: parsed.cards,
      warnings: parsed.warnings,
      parseOk: true,
    });
  } catch (error) {
    if (isAbortError(error)) {
      return jsonError(
        "查询扣子运行状态超时。任务仍在服务端运行，请重新查询，不要重复创建。",
        "COZE_STATUS_TIMEOUT",
        504,
      );
    }
    console.error("[coze/status] network error");
    const friendly = networkError("coze");
    return jsonError(friendly.msg, friendly.code, friendly.status);
  }
}
