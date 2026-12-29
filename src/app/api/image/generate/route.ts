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
export const maxDuration = 120;

const MINIMAX_BASE = "https://api.minimaxi.com";
const DEFAULT_IMAGE_MODEL = "image-01";
const MAX_PROMPT_LENGTH = 1400;

const STYLE_SUFFIX = [
  "竖版 3:4 构图，编辑杂志感，自然光，高清，色彩克制，留白充足。",
  "不要生成无关文字、乱码、水印、二维码或伪造品牌标识。",
  "如画面需要文字，优先留出干净的后期叠加区域，由前端后期排版。",
].join("");

function buildImagePrompt(suggestion: string): string {
  const room = Math.max(120, MAX_PROMPT_LENGTH - STYLE_SUFFIX.length - 2);
  const subject = suggestion.trim().slice(0, room);
  return `${subject}\n\n${STYLE_SUFFIX}`.slice(0, MAX_PROMPT_LENGTH);
}

function safeImageUrl(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    return url.toString();
  } catch {
    return "";
  }
}

export async function POST(request: Request) {
  const apiKey = envValue("MINIMAX_API_KEY");
  if (!apiKey) return missingEnvResponse(["MINIMAX_API_KEY"]);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("请求体必须是 JSON。", "INVALID_JSON", 400);
  }

  const suggestion = isRecord(body) ? String(body.prompt ?? "").trim() : "";
  if (!suggestion) {
    return jsonError("缺少配图建议 prompt。", "PROMPT_REQUIRED", 400);
  }
  if (suggestion.length > 1200) {
    return jsonError("单条配图建议不能超过 1200 个字符。", "PROMPT_TOO_LONG", 400);
  }

  const normalizedBase = normalizeBaseUrl(
    envValue("MINIMAX_API_BASE"),
    MINIMAX_BASE,
  );
  if (!normalizedBase.ok) {
    return jsonError("MINIMAX_API_BASE 配置不是合法的 URL。", "ENV_INVALID", 500);
  }

  const model = envValue("MINIMAX_IMAGE_MODEL") || DEFAULT_IMAGE_MODEL;
  const prompt = buildImagePrompt(suggestion);

  try {
    const response = await fetch(`${normalizedBase.base}/v1/image_generation`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        prompt,
        aspect_ratio: "3:4",
        response_format: "url",
        n: 1,
        prompt_optimizer: false,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    });

    const payload = await readJsonResponse(response);
    const apiCode =
      isRecord(payload) && isRecord(payload.base_resp)
        ? numberFrom(payload.base_resp.status_code)
        : null;

    if (!response.ok || (apiCode !== null && apiCode !== 0)) {
      const friendly = miniMaxHttpError(response.status, apiCode, "image");
      console.error("[minimax/image] upstream rejected", {
        httpStatus: response.status,
        code: apiCode,
      });
      return jsonError(friendly.msg, friendly.code, friendly.status);
    }

    const data = isRecord(payload) && isRecord(payload.data) ? payload.data : {};
    const urls = Array.isArray(data.image_urls)
      ? data.image_urls.map(safeImageUrl).filter(Boolean)
      : [];
    const url = urls[0] ?? "";

    if (!url) {
      console.error("[minimax/image] empty image url");
      return jsonError(
        "MiniMax 返回成功，但没有可用的图片地址。请调整配图建议后重试单张。",
        "IMAGE_URL_MISSING",
        502,
      );
    }

    return jsonOk({
      url,
      model,
      aspectRatio: "3:4",
      prompt,
    });
  } catch (error) {
    if (isAbortError(error)) {
      return jsonError(
        "MiniMax 生图请求超时。单张失败不影响其他图片，可单独重试。",
        "MINIMAX_IMAGE_TIMEOUT",
        504,
      );
    }
    console.error("[minimax/image] network error");
    const friendly = networkError("minimax");
    return jsonError(friendly.msg, friendly.code, friendly.status);
  }
}
