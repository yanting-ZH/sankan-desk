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
import {
  cozeHttpError,
  isAbortError,
  networkError,
} from "@/lib/upstream-errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const COZE_BASE = "https://api.coze.cn";

export async function POST(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("请求体必须是 JSON。", "INVALID_JSON", 400);
  }

  const keyword = isRecord(body) ? String(body.keyword ?? "").trim() : "";
  if (!keyword) {
    return jsonError("请输入一个关键词，例如“咖啡豆”。", "KEYWORD_REQUIRED", 400);
  }
  if (keyword.length > 80) {
    return jsonError("关键词不能超过 80 个字符。", "KEYWORD_TOO_LONG", 400);
  }

  const normalizedBase = normalizeBaseUrl(envValue("COZE_API_BASE"), COZE_BASE);
  if (!normalizedBase.ok) {
    return jsonError("COZE_API_BASE 配置不是合法的 URL。", "ENV_INVALID", 500);
  }

  // 扣子工作流开始节点的输入参数名由工作流定义决定。
  // 当前工作流使用 `input`；可通过 COZE_INPUT_PARAM 覆盖。
  const inputParam = envValue("COZE_INPUT_PARAM") || "input";

  try {
    const response = await fetch(`${normalizedBase.base}/v1/workflow/run`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        workflow_id: workflowId,
        is_async: true,
        parameters: { [inputParam]: keyword },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });

    const payload = await readJsonResponse(response);
    const code =
      isRecord(payload) ? numberFrom(payload.code) : null;

    if (!response.ok || (code !== null && code !== 0)) {
      const friendly = cozeHttpError(response.status, code);
      console.error("[coze/run] upstream rejected", {
        httpStatus: response.status,
        code,
      });
      return jsonError(friendly.msg, friendly.code, friendly.status);
    }

    const data = isRecord(payload) && isRecord(payload.data) ? payload.data : {};
    const executeId =
      (typeof data.execute_id === "string" && data.execute_id) ||
      (typeof data.executeId === "string" && data.executeId) ||
      (isRecord(payload) &&
        typeof payload.execute_id === "string" &&
        payload.execute_id) ||
      "";

    if (!executeId) {
      return jsonError(
        "扣子已接受请求，但返回中没有 execute_id。请检查工作流是否为异步运行模式。",
        "COZE_EXECUTE_ID_MISSING",
        502,
      );
    }

    return jsonOk({
      executeId,
      keyword,
      submittedAt: new Date().toISOString(),
      pollIntervalMs: 5_000,
      maxWaitMs: 600_000,
    });
  } catch (error) {
    if (isAbortError(error)) {
      return jsonError(
        "提交扣子工作流超时。请先检查扣子运行记录，避免重复创建任务。",
        "COZE_SUBMIT_TIMEOUT",
        504,
      );
    }
    console.error("[coze/run] network error");
    const friendly = networkError("coze");
    return jsonError(friendly.msg, friendly.code, friendly.status);
  }
}
