export interface ApiEnvelope {
  ok: boolean;
  msg?: string;
  code?: string;
}

export async function requestJson<T extends object>(
  url: string,
  init?: RequestInit,
): Promise<T & ApiEnvelope> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    throw new Error("服务端返回了无法解析的响应，请稍后重试。");
  }

  if (typeof payload !== "object" || payload === null) {
    throw new Error("服务端返回了空响应，请稍后重试。");
  }

  const envelope = payload as T & ApiEnvelope;
  if (!response.ok && envelope.ok !== false) {
    throw new Error(`请求失败（HTTP ${response.status}），请稍后重试。`);
  }
  return envelope;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "AbortError") return "请求已取消。";
    if (
      error.message === "Failed to fetch" ||
      error.message.includes("NetworkError") ||
      error.message.includes("Load failed")
    ) {
      return "网络异常，请检查连接后重试。";
    }
    if (error.message) return error.message;
  }
  return "网络异常，请检查连接后重试。";
}
