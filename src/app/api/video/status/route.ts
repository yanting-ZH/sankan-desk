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

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const MINIMAX_BASE = "https://api.minimaxi.com";
const TASK_ID_RE = /^[A-Za-z0-9_-]{1,120}$/;

function normalizedStatus(value: string): string {
  return value.trim().toLowerCase();
}

function safeDownloadUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const candidate = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
  const withScheme = /^https?:\/\//i.test(candidate)
    ? candidate
    : `https://${candidate.replace(/^\/+/, "")}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return url.toString();
  } catch {
    return "";
  }
}

export async function GET(request: Request) {
  const apiKey = envValue("MINIMAX_API_KEY");
  if (!apiKey) return missingEnvResponse(["MINIMAX_API_KEY"]);

  const taskId = new URL(request.url).searchParams.get("task_id")?.trim() ?? "";
  if (!TASK_ID_RE.test(taskId)) {
    return jsonError("task_id 缺失或格式不正确。", "INVALID_TASK_ID", 400);
  }

  const normalizedBase = normalizeBaseUrl(
    envValue("MINIMAX_API_BASE"),
    MINIMAX_BASE,
  );
  if (!normalizedBase.ok) {
    return jsonError("MINIMAX_API_BASE 配置不是合法的 URL。", "ENV_INVALID", 500);
  }

  try {
    const response = await fetch(
      `${normalizedBase.base}/v1/query/video_generation?task_id=${encodeURIComponent(taskId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(25_000),
      },
    );

    const payload = await readJsonResponse(response);
    const apiCode =
      isRecord(payload) && isRecord(payload.base_resp)
        ? numberFrom(payload.base_resp.status_code)
        : null;

    if (!response.ok || (apiCode !== null && apiCode !== 0)) {
      const friendly = miniMaxHttpError(response.status, apiCode, "query");
      console.error("[minimax/video-status] query rejected", {
        httpStatus: response.status,
        code: apiCode,
      });
      return jsonError(friendly.msg, friendly.code, friendly.status);
    }

    const rawStatus =
      isRecord(payload) &&
      typeof payload.status === "string"
        ? payload.status.trim()
        : "";
    const status = normalizedStatus(rawStatus);

    if (status === "fail" || status === "failed") {
      return jsonError(
        "MiniMax 视频任务失败。失败原因通常为内容安全策略或素材问题，请调整分镜提示词后重拍。",
        "MINIMAX_VIDEO_FAILED",
        502,
      );
    }

    if (status !== "success") {
      return jsonOk({
        status: "processing",
        rawStatus: rawStatus || "Processing",
        taskId,
      });
    }

    const fileId =
      isRecord(payload) &&
      (typeof payload.file_id === "string" || typeof payload.file_id === "number")
        ? String(payload.file_id)
        : "";
    const width =
      isRecord(payload) && typeof payload.video_width === "number"
        ? payload.video_width
        : null;
    const height =
      isRecord(payload) && typeof payload.video_height === "number"
        ? payload.video_height
        : null;

    if (!fileId) {
      return jsonError(
        "MiniMax 视频任务成功，但返回中没有 file_id。请继续查询，不要重复创建任务。",
        "VIDEO_FILE_ID_MISSING",
        502,
      );
    }

    const fileResponse = await fetch(
      `${normalizedBase.base}/v1/files/retrieve?file_id=${encodeURIComponent(fileId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(25_000),
      },
    );

    const filePayload = await readJsonResponse(fileResponse);
    const fileApiCode =
      isRecord(filePayload) && isRecord(filePayload.base_resp)
        ? numberFrom(filePayload.base_resp.status_code)
        : null;

    if (
      !fileResponse.ok ||
      (fileApiCode !== null && fileApiCode !== 0)
    ) {
      const friendly = miniMaxHttpError(
        fileResponse.status,
        fileApiCode,
        "query",
      );
      console.error("[minimax/video-status] file retrieve rejected", {
        httpStatus: fileResponse.status,
        code: fileApiCode,
      });
      return jsonError(friendly.msg, friendly.code, friendly.status);
    }

    const file =
      isRecord(filePayload) && isRecord(filePayload.file)
        ? filePayload.file
        : {};
    const rawDownloadUrl =
      typeof file.download_url === "string" ? file.download_url : "";
    const downloadUrl = safeDownloadUrl(rawDownloadUrl);

    if (!downloadUrl) {
      return jsonError(
        "MiniMax 文件地址为空或不可用。请稍后重新查询该任务；不要重复创建。",
        "VIDEO_URL_EMPTY",
        502,
      );
    }

    return jsonOk({
      status: "success",
      rawStatus,
      taskId,
      fileId,
      videoUrl: downloadUrl,
      width,
      height,
    });
  } catch (error) {
    if (isAbortError(error)) {
      return jsonError(
        "查询 MiniMax 视频状态超时。任务仍在运行，请继续查询，不要重复创建。",
        "MINIMAX_STATUS_TIMEOUT",
        504,
      );
    }
    console.error("[minimax/video-status] network error");
    const friendly = networkError("minimax");
    return jsonError(friendly.msg, friendly.code, friendly.status);
  }
}
