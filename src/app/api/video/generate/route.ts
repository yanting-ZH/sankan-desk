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
  isAbortError,
  miniMaxHttpError,
  networkError,
} from "@/lib/upstream-errors";
import { videoDurationForShot } from "@/lib/video-shots";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const MINIMAX_BASE = "https://api.minimaxi.com";
const DEFAULT_VIDEO_MODEL = "MiniMax-Hailuo-2.3";

export async function POST(request: Request) {
  const apiKey = envValue("MINIMAX_API_KEY");
  if (!apiKey) return missingEnvResponse(["MINIMAX_API_KEY"]);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("请求体必须是 JSON。", "INVALID_JSON", 400);
  }

  const prompt = isRecord(body) ? String(body.prompt ?? "").trim() : "";
  const startSeconds = isRecord(body) ? numberFrom(body.startSeconds) : null;
  const endSeconds = isRecord(body) ? numberFrom(body.endSeconds) : null;

  if (!prompt) {
    return jsonError("缺少视频提示词 prompt。", "PROMPT_REQUIRED", 400);
  }
  if (prompt.length > 1900) {
    return jsonError("视频提示词不能超过 1900 个字符。", "PROMPT_TOO_LONG", 400);
  }
  if (
    startSeconds === null ||
    endSeconds === null ||
    startSeconds < 0 ||
    endSeconds <= startSeconds ||
    endSeconds > 600
  ) {
    return jsonError(
      "分镜时间范围不合法，需要提供 startSeconds 与 endSeconds。",
      "INVALID_TIME_RANGE",
      400,
    );
  }

  const targetSeconds = endSeconds - startSeconds;
  const duration = videoDurationForShot(targetSeconds);
  // 官方约束：Hailuo 2.3 的 10 秒任务只支持 768P；6 秒任务同样可用 768P。
  const resolution = "768P" as const;

  const normalizedBase = normalizeBaseUrl(
    envValue("MINIMAX_API_BASE"),
    MINIMAX_BASE,
  );
  if (!normalizedBase.ok) {
    return jsonError("MINIMAX_API_BASE 配置不是合法的 URL。", "ENV_INVALID", 500);
  }

  const model = envValue("MINIMAX_VIDEO_MODEL") || DEFAULT_VIDEO_MODEL;
  const finalPrompt = `${prompt}\n竖版 9:16，一条连续视频，镜头、动作与视线自然衔接，时长 ${duration} 秒。`.slice(
    0,
    2000,
  );

  try {
    const response = await fetch(`${normalizedBase.base}/v1/video_generation`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        prompt: finalPrompt,
        duration,
        resolution,
        prompt_optimizer: true,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(40_000),
    });

    const payload = await readJsonResponse(response);
    const apiCode =
      isRecord(payload) && isRecord(payload.base_resp)
        ? numberFrom(payload.base_resp.status_code)
        : null;

    if (!response.ok || (apiCode !== null && apiCode !== 0)) {
      const friendly = miniMaxHttpError(response.status, apiCode, "video");
      console.error("[minimax/video] upstream rejected", {
        httpStatus: response.status,
        code: apiCode,
      });
      return jsonError(friendly.msg, friendly.code, friendly.status);
    }

    const taskId =
      isRecord(payload) && typeof payload.task_id === "string"
        ? payload.task_id
        : isRecord(payload) && typeof payload.task_id === "number"
          ? String(payload.task_id)
          : "";

    if (!taskId) {
      return jsonError(
        "MiniMax 返回成功，但没有 task_id。请稍后重试当前镜头。",
        "VIDEO_TASK_ID_MISSING",
        502,
      );
    }

    return jsonOk({
      taskId,
      model,
      duration,
      resolution,
      targetSeconds,
      pollIntervalMs: 10_000,
      maxWaitMs: 600_000,
    });
  } catch (error) {
    if (isAbortError(error)) {
      return jsonError(
        "创建 MiniMax 视频任务超时。请先不要重复提交，稍后到 MiniMax 控制台核对任务。",
        "MINIMAX_VIDEO_TIMEOUT",
        504,
      );
    }
    console.error("[minimax/video] network error");
    const friendly = networkError("minimax");
    return jsonError(friendly.msg, friendly.code, friendly.status);
  }
}
